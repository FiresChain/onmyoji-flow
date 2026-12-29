import type { GraphDocument, GraphNode, NodeStyle } from "@/ts/schema";
import { IMAGE_EFFECTS } from "@/ts/schema";
import { normalizeNodeStyle } from "@/ts/nodeStyle";
import {
  guideHeightLimit,
  longTextKeys,
  type DojoProject,
  type LongPageEdit,
  type LongPageEditKey,
} from "@/types/dojo";
import { sameValue } from "./dojoMerge";
import { getDynamicGroupChildIds } from "./graphSchema";

const keys: readonly LongPageEditKey[] = [
  "authorAvatar",
  "prefaceHeading",
  "prefaceText",
  ...longTextKeys.filter((key) => key !== "heading"),
];
const layerId = (key: LongPageEditKey) => "dojo_long_page_" + key;
const layerType = (key: LongPageEditKey) =>
  key === "authorAvatar" ? "imageNode" : "textNode";
const fieldNames: Record<LongPageEditKey, string> = {
  authorAvatar: "作者头像",
  authorName: "作者名字",
  authorBio: "作者简介",
  prefaceHeading: "前言标题",
  prefaceText: "前言",
  counts: "数量说明",
  lineups: "翻牌阵容",
  builds: "御魂配置",
  skills: "阴阳师技能",
  codes: "阵容码",
  unresolved: "待核实",
  footer: "页尾",
};

function record(input: unknown): Record<string, unknown> {
  return input && typeof input === "object" && !Array.isArray(input)
    ? (input as Record<string, unknown>)
    : {};
}
const limited = (value: unknown, n: number): value is string =>
  typeof value === "string" && value.length <= n;
const finite = (value: unknown, max = guideHeightLimit): value is number =>
  typeof value === "number" && Number.isFinite(value) && Math.abs(value) <= max;
const positive = (value: unknown) => finite(value) && value > 0;
const shortText = (value: unknown) => limited(value, 512);
const quad = (value: unknown) =>
  Array.isArray(value) && value.length === 4 && value.every((n) => finite(n));
type Validator = (value: unknown) => boolean;

function pick(input: unknown, fields: Record<string, Validator>) {
  const data = record(input);
  return Object.fromEntries(
    Object.entries(fields).flatMap(([key, valid]) =>
      valid(data[key]) ? [[key, data[key]]] : [],
    ),
  );
}

function readStyle(input: unknown): Partial<NodeStyle> | undefined {
  const data = record(input);
  const style: Partial<NodeStyle> = pick(data, {
    width: positive,
    height: positive,
    rotate: finite,
    fill: shortText,
    stroke: shortText,
    strokeWidth: finite,
    radius: (value) => finite(value) || quad(value),
    opacity: (value) => finite(value, 1) && value >= 0,
  });
  const textStyle = pick(data.textStyle, {
    color: shortText,
    fontFamily: shortText,
    fontSize: positive,
    fontWeight: (value) => finite(value, 1000) || shortText(value),
    fontStyle: (value) => value === "normal" || value === "italic",
    lineHeight: positive,
    align: (value) =>
      value === "left" || value === "center" || value === "right",
    verticalAlign: (value) =>
      value === "top" || value === "middle" || value === "bottom",
    letterSpacing: finite,
    padding: quad,
    background: shortText,
  });
  const shadow = pick(data.shadow, {
    color: shortText,
    blur: finite,
    offsetX: finite,
    offsetY: finite,
  });
  if (Object.keys(textStyle).length) style.textStyle = textStyle;
  if (Object.keys(shadow).length) style.shadow = shadow;
  return Object.keys(style).length ? style : undefined;
}

function readEdit(input: unknown, key: LongPageEditKey): LongPageEdit {
  const data = record(input);
  const boolean = (value: unknown) => typeof value === "boolean";
  const edit: LongPageEdit = pick(data, {
    dx: (value) => finite(value, 100_000),
    dy: (value) => finite(value, 100_000),
    zIndex: (value) => finite(value, 1_000_000),
    name: shortText,
    locked: boolean,
    visible: boolean,
    hiddenBeforeSection: boolean,
    longMinHeight: (value) => finite(value) && value >= 0,
  });
  const style = readStyle(data.style);
  if (style) edit.style = style;
  if (key === "authorAvatar") {
    const img = pick(data.image, {
      url: (value) =>
        limited(value, 8 * 1024 * 1024) &&
        (/^(?:data:image\/|https?:\/\/|\/|\.\.?\/)/i.test(value) ||
          !/^[\w+.-]+:/.test(value)),
      fit: (value) =>
        value === "contain" || value === "cover" || value === "fill",
      effect: (value) =>
        typeof value === "string" &&
        IMAGE_EFFECTS.some((effect) => effect === value),
      plain: (value) => value === true,
    });
    if (Object.keys(img).length) edit.image = img;
  } else {
    const { content, rich } = record(data.text);
    if (limited(content, 128 * 1024) && (rich === undefined || boolean(rich)))
      edit.text = { content, ...(typeof rich === "boolean" && { rich }) };
  }
  return edit;
}

/** Rebuild only known fields when loading a workspace. */
export function readLongPageEdits(
  input: unknown,
): DojoProject["longPageEdits"] {
  const data = record(input);
  const entries = keys.flatMap((key) => {
    const edit = readEdit(data[key], key);
    return Object.keys(edit).length ? [[key, edit] as const] : [];
  });
  return entries.length ? Object.fromEntries(entries) : undefined;
}

function changedFields(before: object, after: object) {
  const former = record(before);
  return Object.fromEntries(
    Object.entries(after).filter(
      ([key, value]) => !sameValue(former[key], value),
    ),
  );
}

function changedStyle(previous: GraphNode, live: GraphNode) {
  const styleOf = (node: GraphNode) =>
    normalizeNodeStyle(node.properties.style, node);
  const { textStyle: prevText, shadow: prevShadow, ...old } = styleOf(previous);
  const { textStyle, shadow, ...current } = styleOf(live);
  const style: Partial<NodeStyle> = changedFields(old, current);
  for (const size of ["width", "height"] as const) {
    // A runtime renderer may update the node dimension before its style object.
    if (
      typeof live[size] === "number" &&
      live[size] !== (previous[size] ?? old[size])
    )
      style[size] = live[size];
  }
  const text = changedFields(prevText ?? {}, textStyle ?? {});
  const shade = changedFields(prevShadow ?? {}, shadow ?? {});
  if (Object.keys(text).length) style.textStyle = text;
  if (Object.keys(shade).length) style.shadow = shade;
  return Object.keys(style).length ? style : undefined;
}

function nodeEdit(previous: GraphNode, live: GraphNode): LongPageEdit {
  const edit: LongPageEdit = {};
  const dx = (live.x ?? 0) - (previous.x ?? 0);
  const dy = (live.y ?? 0) - (previous.y ?? 0);
  if (Math.abs(dx) > 0.0001) edit.dx = dx;
  if (Math.abs(dy) > 0.0001) edit.dy = dy;
  if ((live.zIndex ?? 1) !== (previous.zIndex ?? 1))
    edit.zIndex = live.zIndex ?? 1;
  const style = changedStyle(previous, live);
  if (style) edit.style = style;
  const a = previous.properties;
  const b = live.properties;
  if (!sameValue(a.text, b.text) && b.text) edit.text = b.text;
  if (b.image) {
    const image = changedFields(a.image ?? {}, b.image);
    if (!b.image.effect && a.image?.effect) image.plain = true;
    if (Object.keys(image).length) edit.image = image;
  }
  if (b.meta?.name !== undefined && a.meta?.name !== b.meta.name)
    edit.name = b.meta.name;
  if ((a.meta?.visible !== false) !== (b.meta?.visible !== false))
    edit.visible = b.meta?.visible !== false;
  if (!!a.meta?.locked !== !!b.meta?.locked) edit.locked = !!b.meta?.locked;
  if (!!a.meta?.hiddenBeforeSection !== !!b.meta?.hiddenBeforeSection)
    edit.hiddenBeforeSection = !!b.meta?.hiddenBeforeSection;
  if ((a.meta?.longMinHeight ?? 0) !== (b.meta?.longMinHeight ?? 0))
    edit.longMinHeight = b.meta?.longMinHeight ?? 0;
  return edit;
}

function attachedLayers(graph: GraphDocument) {
  const ids = new Set(
    graph.edges.flatMap((edge) => [edge.sourceNodeId, edge.targetNodeId]),
  );
  for (const node of graph.nodes) {
    for (const id of getDynamicGroupChildIds(node)) ids.add(id);
    const { meta, assetName } = node.properties;
    if (meta?.groupId || assetName?.labelNodeId || meta?.assetNameOwnerId)
      ids.add(node.id);
    if (meta?.groupId) ids.add(meta.groupId);
    if (assetName?.labelNodeId) ids.add(assetName.labelNodeId);
    if (meta?.assetNameOwnerId) ids.add(meta.assetNameOwnerId);
  }
  return ids;
}

/** Keep authored differences without moving unrelated layers into project metadata. */
export function collectLongPageEdits(
  previous: GraphDocument,
  live: GraphDocument,
) {
  const source = new Map(previous.nodes.map((node) => [node.id, node]));
  const current = new Map(live.nodes.map((node) => [node.id, node]));
  // Keep conflicting IDs visible to the merge's normal validation.
  const ids = new Set([...current.keys(), ...live.edges.map(({ id }) => id)]);
  if (ids.size !== live.nodes.length + live.edges.length)
    return { edits: undefined, live };
  const attached = attachedLayers(live);
  const edits: NonNullable<DojoProject["longPageEdits"]> = {};
  const collected = new Set<string>();
  for (const key of keys) {
    const id = layerId(key);
    const former = source.get(id);
    const node = current.get(id);
    const type = layerType(key);
    if (
      !former ||
      former.type !== type ||
      !node ||
      node.type !== type ||
      node.properties.templateBinding ||
      attached.has(id)
    )
      continue;
    const edit = nodeEdit(former, node);
    if (!Object.keys(edit).length) continue;
    const saved = readEdit(edit, key);
    if (!sameValue(saved, edit))
      throw new Error(
        `「${node.properties.meta?.name ?? fieldNames[key]}」有无法随分页保存的修改，画布未改变。`,
      );
    edits[key] = saved;
    collected.add(id);
  }
  return {
    edits: collected.size ? edits : undefined,
    live: collected.size
      ? { ...live, nodes: live.nodes.filter(({ id }) => !collected.has(id)) }
      : live,
  };
}

/** Apply offsets relative to the new layout, without keeping a second graph. */
export function restoreLongPageEdits(
  graph: GraphDocument,
  edits: DojoProject["longPageEdits"],
) {
  if (!edits) return;
  const layers = new Map(graph.nodes.map((node) => [node.id, node]));
  const targets = keys.flatMap((key) => {
    const edit = edits[key];
    if (!edit) return [];
    const node = layers.get(layerId(key));
    if (
      !node ||
      node.type !== layerType(key) ||
      (edit.image && !node.properties.image)
    )
      throw new Error(
        `当前长图缺少「${edit.name ?? fieldNames[key]}」图层，无法恢复分页前的修改。画布未改变。`,
      );
    return [{ node, edit }];
  });
  for (const { node, edit } of targets) {
    const { style, meta, image } = node.properties;
    const updated = edit.style
      ? {
          ...style,
          ...edit.style,
          ...(edit.style.textStyle && {
            textStyle: { ...style.textStyle, ...edit.style.textStyle },
          }),
          ...(edit.style.shadow && {
            shadow: { ...style.shadow, ...edit.style.shadow },
          }),
        }
      : style;
    if (edit.dx !== undefined && node.x !== undefined) node.x += edit.dx;
    if (edit.dy !== undefined && node.y !== undefined) node.y += edit.dy;
    if (edit.zIndex !== undefined) node.zIndex = edit.zIndex;
    if (edit.style?.width !== undefined) node.width = updated.width;
    if (edit.style?.height !== undefined) node.height = updated.height;
    node.properties = {
      ...node.properties,
      style: updated,
      ...(edit.text && { text: { ...edit.text } }),
      ...(edit.style?.width !== undefined && { width: updated.width }),
      ...(edit.style?.height !== undefined && { height: updated.height }),
      meta: {
        ...meta,
        ...(edit.name !== undefined && { name: edit.name }),
        ...(edit.locked !== undefined && { locked: edit.locked }),
        ...(edit.visible !== undefined && { visible: edit.visible }),
        ...(edit.hiddenBeforeSection !== undefined && {
          hiddenBeforeSection: edit.hiddenBeforeSection || undefined,
        }),
        ...(edit.longMinHeight !== undefined && {
          longMinHeight: edit.longMinHeight || undefined,
        }),
      },
    };
    if (edit.image && image) {
      const { plain, ...patch } = edit.image;
      node.properties.image = { ...image, ...patch };
      if (plain) delete node.properties.image.effect;
    }
  }
}
