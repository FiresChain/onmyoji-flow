import { sameBuiltinArt } from "./portableArt";
import { resolveAssetUrl } from "./assetUrl";
import { normalizeNodeStyle } from "@/ts/nodeStyle";
import type { GraphDocument, GraphEdge, GraphNode } from "@/ts/schema";
import {
  getDynamicGroupChildIds,
  normalizeGraphRawDataSchema,
} from "./graphSchema";
import { cloneTemplateValue } from "./teamTemplate";
import {
  coverImageId,
  isDojoCover,
  authorAvatarId,
  optionalTextDetail,
  emptyLongText,
  prefaceId,
  footerId,
} from "./longSectionCanvas";

type Point = { x: number; y: number };
type Fields = Record<string, unknown>;
type Dimensions = { width?: number; height?: number };
type RoutedEdge = GraphEdge & {
  sourceAnchorId?: string;
  targetAnchorId?: string;
  startPoint?: Point;
  endPoint?: Point;
  pointsList?: Point[];
  text?: Point | string;
};

const stationary: Point = { x: 0, y: 0 };
const isRecord = (value: unknown): value is Fields =>
  !!value && typeof value === "object" && !Array.isArray(value);

export function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a === "string" && typeof b === "string")
    return sameBuiltinArt(a, b);
  if (Array.isArray(a) && Array.isArray(b)) {
    return (
      a.length === b.length && a.every((entry, i) => sameValue(entry, b[i]))
    );
  }
  return (
    isRecord(a) &&
    isRecord(b) &&
    Object.keys({ ...a, ...b }).every((key) => sameValue(a[key], b[key]))
  );
}

// Update each untouched field from the generated layout. A single changed style
// field should not stop the rest of the generated node from updating.
function mergeFields(previous: unknown, live: unknown, next: unknown): unknown {
  if (sameValue(previous, live)) return next;
  if (
    !isRecord(live) ||
    !isRecord(next) ||
    (previous != null && !isRecord(previous))
  ) {
    return live;
  }
  const before = isRecord(previous) ? previous : {};
  return Object.fromEntries(
    Object.keys({ ...before, ...live, ...next }).map((key) => [
      key,
      mergeFields(before[key], live[key], next[key]),
    ]),
  );
}

function comparableNode(node: GraphNode) {
  const { x, y, width, height, ...rest } = node;
  const properties: GraphNode["properties"] & Dimensions = node.properties;
  const { assetName } = properties;
  // Ownership is generated, and is absent on drawings made before section controls.
  const meta = { visible: true, locked: false, ...properties.meta };
  delete meta.longSection;
  delete meta.longBodyText;
  delete meta.hiddenBeforeSection;
  delete meta.createdAt;
  delete meta.updatedAt;
  const style = normalizeNodeStyle(properties.style, {
    width: properties.width ?? width,
    height: properties.height ?? height,
  });
  return {
    ...rest,
    zIndex: rest.zIndex ?? 1,
    properties: {
      // LogicFlow materializes the initial expanded state on first render.
      ...(node.type === "dynamic-group" ? { isCollapsed: false } : {}),
      ...properties,
      width: properties.width ?? width ?? style.width,
      height: properties.height ?? height ?? style.height,
      style,
      meta,
      // A hidden asset name with no label acquires editor theme defaults on render.
      assetName:
        assetName?.visible === false && !assetName.labelNodeId
          ? { visible: false }
          : assetName,
    },
  };
}

function elementIndex(graph: GraphDocument) {
  const nodes = new Map(graph.nodes.map((node) => [node.id, node]));
  const edges = new Map(graph.edges.map((edge) => [edge.id, edge]));
  const ids = new Set([...nodes.keys(), ...edges.keys()]);
  if (ids.size !== graph.nodes.length + graph.edges.length) {
    throw new Error("画布存在重复的图层或连线，无法安全重新排版。");
  }
  return { nodes, edges, ids };
}

function movement(before?: GraphNode, after?: GraphNode): Point {
  return {
    x:
      Number.isFinite(before?.x) && Number.isFinite(after?.x)
        ? after.x - before.x
        : 0,
    y:
      Number.isFinite(before?.y) && Number.isFinite(after?.y)
        ? after.y - before.y
        : 0,
  };
}

const sameMovement = (a: Point, b: Point) =>
  Math.abs(a.x - b.x) < 0.0001 && Math.abs(a.y - b.y) < 0.0001;

function offsetNode(node: GraphNode, offset: Point): GraphNode {
  return {
    ...node,
    x: node.x == null ? node.x : node.x + offset.x,
    y: node.y == null ? node.y : node.y + offset.y,
  };
}

function generatedScope(node: GraphNode) {
  const meta = node.properties.meta;
  if (meta?.dojoShared) return `shared:${meta.dojoEntryId ?? ""}`;
  const id = meta?.dojoEntryId ?? meta?.teamCardId;
  if (id) return `entry:${id}`;
}

// Only call this on generated nodes. A pasted copy can carry the same name,
// appearance and metadata as a stamp, but does not belong to the old layout.
function themeDecoration(node: GraphNode) {
  if (node.type === "vectorNode") return !node.id.startsWith("linkedPaper_");
  if (node.type !== "imageNode") return false;
  // Early long sheets used these stamp keys before pvpOrnament was recorded.
  return (
    !!node.properties.meta?.pvpOrnament ||
    /_(?:titleMark|titleEmblem|battleMark|operationMark)$/.test(node.id)
  );
}

export type ThemeEdit = "decoration" | "color";

// Compare only the visual fields that replacing a generated decoration resets.
// Rendering may add metadata, dimensions, or an empty label to an untouched node.
function decorationChanged(
  original: GraphNode,
  live: GraphNode,
  offset: Point,
) {
  if (!sameMovement(movement(original, live), offset)) return true;
  const before = comparableNode(original);
  const after = comparableNode(live);
  const a = before.properties;
  const b = after.properties;
  return (
    before.zIndex !== after.zIndex ||
    a.meta.visible !== b.meta.visible ||
    a.meta.locked !== b.meta.locked ||
    a.width !== b.width ||
    a.height !== b.height ||
    !sameValue(a.style, b.style) ||
    !sameValue(a.image, b.image) ||
    !sameValue(a.vector, b.vector)
  );
}

function inlineColors(content: string) {
  const template = document.createElement("template");
  template.innerHTML = content;
  const colors = new Set<string>();
  for (const el of template.content.querySelectorAll<HTMLElement>(
    "[style],font[color]",
  )) {
    const color = el.style.color || el.getAttribute("color");
    if (!color) continue;
    colors.add(color);
    el.style.removeProperty("color");
    if (!el.style.length) el.removeAttribute("style");
    if (el.tagName === "FONT") el.removeAttribute("color");
  }
  return { colors, content: template.innerHTML };
}

function applyThemeColors(
  merged: GraphNode,
  generated: GraphNode,
  previous: GraphNode,
  edits?: Set<ThemeEdit>,
) {
  if (merged.properties === generated.properties) return;
  const next = generated.properties.style;
  const style = merged.properties.style;
  const text = merged.properties.text;
  // Preserve authored typography, geometry and content. Do not mutate the
  // previous drawing (history) or the generated reference used by the merge.
  if (style.textStyle && next.textStyle) {
    const color = style.textStyle.color;
    if (
      color !== previous.properties.style.textStyle?.color &&
      color !== next.textStyle.color
    )
      edits?.add("color");
    merged.properties.style = {
      ...style,
      textStyle: { ...style.textStyle, color: next.textStyle.color },
    };
    if (
      text?.rich &&
      text.content !== generated.properties.text?.content &&
      /color/i.test(text.content)
    ) {
      const stripped = inlineColors(text.content);
      if (stripped.colors.size) {
        const old = previous.properties.text;
        const defaults = old?.rich
          ? inlineColors(old.content).colors
          : new Set<string>();
        if ([...stripped.colors].some((value) => !defaults.has(value)))
          edits?.add("color");
        merged.properties.text = { ...text, content: stripped.content };
      }
    }
  }
  if (merged.id.startsWith("linkedPaper_") || merged.type === "assetSelector") {
    for (const field of ["fill", "stroke"] as const) {
      if (
        style[field] !== previous.properties.style[field] &&
        style[field] !== next[field]
      )
        edits?.add("color");
    }
    merged.properties.style = {
      ...merged.properties.style,
      fill: next.fill,
      stroke: next.stroke,
    };
  }
}

function commonOffsets(previous: GraphDocument, live: Map<string, GraphNode>) {
  const scopes = new Map<string, Point | null>();
  for (const node of previous.nodes) {
    const scope = generatedScope(node);
    const edited = live.get(node.id);
    if (!scope || !edited) continue;
    const delta = movement(node, edited);
    const common = scopes.get(scope);
    if (common === undefined) scopes.set(scope, delta);
    else if (common && !sameMovement(common, delta)) scopes.set(scope, null);
  }
  return (node: GraphNode) => scopes.get(generatedScope(node)) ?? stationary;
}

// Before the built-in picker, these generated icons held only an image URL.
// Recreate that baseline so an edited image stays a user image, while an
// untouched one can become a selector without losing its position or style.
function legacySoulImage(node: GraphNode): GraphNode {
  const properties = { ...node.properties };
  const url = String(resolveAssetUrl(properties.selectedAsset?.avatar));
  delete properties.assetLibrary;
  delete properties.selectedAsset;
  delete properties.assetFit;
  delete properties.assetName;
  properties.image = { url, fit: "contain", effect: "still" };
  return { ...node, type: "imageNode", properties };
}

function isGuideSoul(node: GraphNode) {
  return (
    node.type === "assetSelector" &&
    node.properties.assetLibrary === "yuhun" &&
    !!node.properties.meta?.dojoEntryId &&
    /_(?:(?:sets|twoPiece)_icon_\d+|buildBadgeIcon)$/.test(node.id)
  );
}

function mergeNode(previous: GraphNode, live: GraphNode, next: GraphNode) {
  const upgrade =
    previous.type === "imageNode" &&
    live.type === "imageNode" &&
    isGuideSoul(next);
  if (upgrade && !sameValue(previous.properties.image, live.properties.image)) {
    // An author's replacement or image effect cannot be represented by a library item.
    next = legacySoulImage(next);
  }
  if (
    !upgrade &&
    (previous.type !== live.type || previous.type !== next.type)
  ) {
    throw new Error("图层类型已改变，无法安全重新排版。");
  }
  const before = comparableNode(previous);
  const edited = comparableNode(live);
  const node = offsetNode(
    mergeFields(before, edited, next) as GraphNode,
    movement(previous, live),
  );
  if (isPageCover(node) && node.properties.image && next.properties.image) {
    // An imported illustration can differ from the original built-in artwork.
    // Keep it through unrelated reflows. Only a deliberate replacement pins it.
    const fixed = edited.properties.meta?.fixedCover;
    // Revised studio art may replace the asset for an existing theme id.
    const changed =
      !sameValue(previous.properties.image?.url, next.properties.image.url) ||
      (previous.properties.meta?.longSection === "cover" &&
        next.properties.meta?.longSection === "cover" &&
        previous.properties.meta?.pvpArtLayout !==
          next.properties.meta?.pvpArtLayout);
    if (fixed || changed) {
      node.properties.image = {
        ...node.properties.image,
        url:
          fixed && edited.properties.image
            ? edited.properties.image.url
            : next.properties.image.url,
      };
    }
  }
  const section = next.properties.meta?.longSection;
  if (section) {
    const meta = { ...node.properties.meta, longSection: section };
    if (next.properties.meta.longBodyText)
      meta.longBodyText = next.properties.meta.longBodyText;
    const collapsed = previous.properties.meta?.visible === false;
    const alreadyHidden = collapsed
      ? live.properties.meta?.hiddenBeforeSection
      : live.properties.meta?.visible === false;
    if (next.properties.meta.visible === false) {
      meta.visible = false;
      if (alreadyHidden) meta.hiddenBeforeSection = true;
    } else if (collapsed) {
      meta.visible = !alreadyHidden;
      if (optionalTextDetail(node.id) && emptyLongText(edited.properties.text))
        node.properties.text = next.properties.text;
    }
    node.properties = { ...node.properties, meta };
  }
  for (const key of ["width", "height"] as const) {
    const actualSizeChanged = edited.properties[key] !== before.properties[key];
    const styledSizeChanged =
      edited.properties.style[key] !== before.properties.style[key];
    if (!actualSizeChanged && !styledSizeChanged) continue;
    const resized = actualSizeChanged
      ? edited.properties[key]
      : edited.properties.style[key];
    node[key] = resized;
    node.properties = {
      ...node.properties,
      [key]: resized,
      style: { ...node.properties.style, [key]: resized },
    };
  }
  return node;
}

function nodeReferences(node: GraphNode) {
  const { assetName, meta } = node.properties;
  return [
    ...getDynamicGroupChildIds(node),
    meta?.groupId,
    meta?.assetNameOwnerId,
    assetName?.labelNodeId,
  ].filter(Boolean);
}

function moveEdge(edge: RoutedEdge, source: Point, target: Point): GraphEdge {
  if (sameMovement(source, stationary) && sameMovement(target, stationary))
    return edge;
  const translate = <T extends Point>(point: T, delta: Point): T => ({
    ...point,
    x: point.x + delta.x,
    y: point.y + delta.y,
  });
  const together = sameMovement(source, target);
  return {
    ...edge,
    startPoint: edge.startPoint && translate(edge.startPoint, source),
    endPoint: edge.endPoint && translate(edge.endPoint, target),
    pointsList: edge.pointsList?.map((point, index, points) =>
      together || index === 0
        ? translate(point, source)
        : index === points.length - 1
          ? translate(point, target)
          : point,
    ),
    text:
      together && isRecord(edge.text)
        ? translate(edge.text as Point, source)
        : edge.text,
  } as GraphEdge;
}

function edgeRoute({ startPoint, endPoint, pointsList, text }: RoutedEdge) {
  return { startPoint, endPoint, pointsList, text };
}

function isPageCover(node: GraphNode) {
  return (
    node.type === "imageNode" && isDojoCover(node.id, node.properties.meta)
  );
}

// Long sheets have a global header. The first paged header belongs to its
// leading team, which can change even on a reorder. Match only this pair.
function headerKeys(previous: GraphDocument, next: GraphDocument) {
  const keys = new Map<string, string>();
  const oldCover = previous.nodes.find(isPageCover);
  const newCover = next.nodes.find(isPageCover);
  if (!oldCover || !newCover || oldCover.id === newCover.id) return keys;
  const pageChange =
    oldCover.id === coverImageId || newCover.id === coverImageId;
  for (const suffix of ["illustration", "heading"]) {
    const from = oldCover.id.replace(/illustration$/, suffix);
    const to = newCover.id.replace(/illustration$/, suffix);
    const source = previous.nodes.find((n) => n.id === from);
    const target = next.nodes.find((n) => n.id === to);
    if (!source || !target) continue;
    // Do not move one configuration's own title onto a different team.
    if (
      !pageChange &&
      suffix === "heading" &&
      source.properties.text?.content !== target.properties.text?.content
    )
      continue;
    keys.set(from, to);
    // If the new first page already existed, preserve its independently edited
    // cover as well. The normal removal protection handles a missing destination.
    if (previous.nodes.some((n) => n.id === to)) keys.set(to, from);
  }
  return keys;
}

export function rekeyGraph(
  graph: GraphDocument,
  keys: ReadonlyMap<string, string>,
): GraphDocument {
  if (!keys.size) return graph;
  const remap = (id: string) => keys.get(id) ?? id;
  const anchor = (value: string | undefined, from: string, to: string) =>
    value?.startsWith(from) ? to + value.slice(from.length) : value;
  return {
    nodes: graph.nodes.map((node) => {
      const properties = { ...node.properties };
      const { meta, assetName, templateBinding } = properties;
      const updated = { ...node, id: remap(node.id), properties };
      if (node.children?.some((id) => keys.has(id)))
        updated.children = node.children.map(remap);
      if (properties.children?.some((id) => keys.has(id)))
        properties.children = properties.children.map(remap);
      if (meta?.groupId && keys.has(meta.groupId))
        properties.meta = { ...meta, groupId: remap(meta.groupId) };
      if (meta?.assetNameOwnerId && keys.has(meta.assetNameOwnerId))
        properties.meta = {
          ...properties.meta,
          assetNameOwnerId: remap(meta.assetNameOwnerId),
        };
      if (assetName?.labelNodeId && keys.has(assetName.labelNodeId))
        properties.assetName = {
          ...assetName,
          labelNodeId: remap(assetName.labelNodeId),
        };
      if (
        templateBinding?.kind === "assetName" &&
        keys.has(templateBinding.ownerId)
      )
        properties.templateBinding = {
          ...templateBinding,
          ownerId: remap(templateBinding.ownerId),
        };
      return updated;
    }),
    edges: graph.edges.map((edge: RoutedEdge) => {
      const sourceNodeId = remap(edge.sourceNodeId);
      const targetNodeId = remap(edge.targetNodeId);
      if (
        sourceNodeId === edge.sourceNodeId &&
        targetNodeId === edge.targetNodeId
      )
        return edge;
      return {
        ...edge,
        sourceNodeId,
        targetNodeId,
        ...(edge.sourceAnchorId && {
          sourceAnchorId: anchor(
            edge.sourceAnchorId,
            edge.sourceNodeId,
            sourceNodeId,
          ),
        }),
        ...(edge.targetAnchorId && {
          targetAnchorId: anchor(
            edge.targetAnchorId,
            edge.targetNodeId,
            targetNodeId,
          ),
        }),
      };
    }),
  };
}

export function mergeDojoGraph(
  previous: GraphDocument,
  live: GraphDocument,
  next: GraphDocument,
  resetText?: ReadonlySet<string>,
  {
    resetThemeArt = false,
    switchingLayout = false,
    themeEdits,
    removedLayers,
  }: {
    resetThemeArt?: boolean;
    switchingLayout?: boolean;
    themeEdits?: Set<ThemeEdit>;
    removedLayers?: string[];
  } = {},
): GraphDocument {
  const keys = headerKeys(previous, next);
  const oldTitle = previous.nodes.find(
    (node) =>
      node.id.startsWith("guide_") && node.properties.meta?.name === "攻略标题",
  );
  if (oldTitle) {
    const heading = next.nodes.find(
      (node) =>
        node.type === oldTitle.type &&
        (node.properties.meta?.name === "攻略标题" ||
          node.properties.meta?.name === "画页标题"),
    );
    if (
      heading &&
      heading.id !== oldTitle.id &&
      !previous.nodes.some((node) => node.id === heading.id)
    ) {
      keys.set(oldTitle.id, heading.id);
    }
  }
  if (keys.size) {
    previous = rekeyGraph(previous, keys);
    live = rekeyGraph(live, keys);
  }
  const before = elementIndex(normalizeGraphRawDataSchema(previous));
  const current = elementIndex(normalizeGraphRawDataSchema(live));
  const proposed = elementIndex(next);
  for (const [id, old] of before.nodes) {
    if (isGuideSoul(old) && current.nodes.get(id)?.type === "imageNode")
      before.nodes.set(id, legacySoulImage(old));
  }
  const offsets = commonOffsets(
    resetThemeArt
      ? {
          ...previous,
          nodes: previous.nodes.filter((node) => !themeDecoration(node)),
        }
      : previous,
    current.nodes,
  );

  for (const id of proposed.ids) {
    if (current.ids.has(id) && !before.ids.has(id)) {
      throw new Error("新排版与画布上的现有图层重名，无法安全重新排版。");
    }
    if (
      (before.nodes.has(id) &&
        (proposed.edges.has(id) || current.edges.has(id))) ||
      (before.edges.has(id) &&
        (proposed.nodes.has(id) || current.nodes.has(id)))
    ) {
      throw new Error("图层与连线标识冲突，无法安全重新排版。");
    }
  }

  const nodes: GraphNode[] = [];
  const conflicts: string[] = [];
  for (const node of live.nodes) {
    const former = before.nodes.get(node.id);
    const generated = proposed.nodes.get(node.id);
    const edited = current.nodes.get(node.id);
    if (!former) {
      // Only follow an explicit section attachment. An ordinary pasted layer
      // must not move just because it overlaps the generated artwork.
      const section = node.properties.meta?.longSection;
      const anchor =
        section && !node.properties.meta?.dojoEntryId
          ? "dojo_long_page_" + section
          : undefined;
      const prior = anchor && before.nodes.get(anchor);
      const nextAnchor = anchor && proposed.nodes.get(anchor);
      if (prior && nextAnchor) {
        const shifted = offsetNode(node, movement(prior, nextAnchor));
        if (
          prior.properties.meta?.visible !== nextAnchor.properties.meta?.visible
        ) {
          const meta = { ...node.properties.meta };
          if (nextAnchor.properties.meta?.visible === false) {
            if (meta.visible === false) meta.hiddenBeforeSection = true;
            meta.visible = false;
          } else {
            meta.visible = !meta.hiddenBeforeSection;
            delete meta.hiddenBeforeSection;
          }
          shifted.properties = { ...node.properties, meta };
        }
        nodes.push(shifted);
      } else nodes.push(node);
    } else if (
      (resetThemeArt || (switchingLayout && themeEdits && !generated)) &&
      themeDecoration(former) &&
      former.type === edited.type &&
      (!generated || themeDecoration(generated))
    ) {
      if (
        themeEdits &&
        !themeEdits.has("decoration") &&
        decorationChanged(former, edited, offsets(former))
      )
        themeEdits.add("decoration");
      // A theme switch discards local art edits, not a whole-page move.
      // Keep any user-created group membership when the same layer survives.
      if (generated) {
        const replacement = offsetNode(generated, offsets(generated));
        const groupId = edited.properties.meta?.groupId;
        if (groupId)
          replacement.properties = {
            ...replacement.properties,
            meta: { ...replacement.properties.meta, groupId },
          };
        nodes.push(replacement);
      }
    } else if (generated) {
      const merged = mergeNode(former, edited, generated);
      if (resetText?.has(node.id))
        merged.properties.text = generated.properties.text;
      if (resetThemeArt)
        applyThemeColors(merged, generated, former, themeEdits);
      // A detached layer keeps its content even if it matched the previous source.
      if (edited.properties.meta?.independentContent === true) {
        const props = merged.properties;
        const own = edited.properties;
        if (edited.type === "textNode") props.text = own.text;
        if (edited.type === "assetSelector") {
          props.assetLibrary = own.assetLibrary;
          props.selectedAsset = own.selectedAsset;
        }
        if (edited.type === "imageNode") props.image = own.image;
      }
      nodes.push(merged);
    } else if (
      !sameMovement(movement(former, edited), offsets(former)) ||
      !sameValue(comparableNode(former), comparableNode(edited))
    ) {
      const name = edited.properties.meta?.name || "未命名图层";
      conflicts.push(
        former.id === coverImageId
          ? "长图题图 · " + name
          : isPageCover(former)
            ? "分页题图 · " + name
            : name,
      );
    }
  }
  if (removedLayers) removedLayers.push(...conflicts);
  else if (conflicts.length) {
    const names = [...new Set(conflicts)]
      .slice(0, 3)
      .map((name) => "「" + name + "」")
      .join("、");
    const count =
      conflicts.length > 1 ? "等 " + conflicts.length + " 个图层" : "";
    throw new Error(
      `本次排版会移除手动修改过的${names}${count}。新排版没有对应位置，已保留原画布。请先备份这些修改，再还原或移除原图层。`,
    );
  }
  for (const node of next.nodes) {
    // Earlier versions omitted hidden lineup names and speed rows entirely.
    // Re-enabling these fields (or a deleted preface) must recreate them.
    const restoreHidden =
      (node.id === prefaceId ||
        node.id === footerId ||
        node.id === coverImageId ||
        node.id === authorAvatarId ||
        !!optionalTextDetail(node.id) ||
        (node.properties.meta?.longSection === "lineups" &&
          /_(?:name|speed(?:Paper|_label|_bar)?)$/.test(node.id))) &&
      !current.nodes.has(node.id) &&
      before.nodes.get(node.id)?.properties.meta?.visible === false &&
      node.properties.meta?.visible !== false;
    const restoreNote = !current.nodes.has(node.id) && resetText?.has(node.id);
    const restoreArt =
      resetThemeArt && !current.nodes.has(node.id) && themeDecoration(node);
    if (restoreArt && before.nodes.has(node.id)) themeEdits?.add("decoration");
    if (
      !before.nodes.has(node.id) ||
      restoreHidden ||
      restoreNote ||
      restoreArt
    )
      nodes.push(offsetNode(node, offsets(node)));
  }

  const mergedNodes = new Map(nodes.map((node) => [node.id, node]));
  for (const node of nodes) {
    const oldRefs = current.nodes.has(node.id)
      ? nodeReferences(current.nodes.get(node.id))
      : [];
    if (
      nodeReferences(node).some(
        (id) =>
          !mergedNodes.has(id) &&
          (current.nodes.has(id) || !oldRefs.includes(id)),
      )
    ) {
      throw new Error(
        "本次排版会移除分组或名称标签使用的图层。请先解除关联，再重排。",
      );
    }
  }

  const edges: GraphEdge[] = [];
  function appendEdge(edge: GraphEdge, origin: Map<string, GraphNode>) {
    const { sourceNodeId, targetNodeId } = edge;
    if (!mergedNodes.has(sourceNodeId) || !mergedNodes.has(targetNodeId)) {
      throw new Error("本次排版会移除连线使用的图层。请先解除连线，再重排。");
    }
    edges.push(
      moveEdge(
        edge,
        movement(origin.get(sourceNodeId), mergedNodes.get(sourceNodeId)),
        movement(origin.get(targetNodeId), mergedNodes.get(targetNodeId)),
      ),
    );
  }
  for (const edge of live.edges) {
    const former = before.edges.get(edge.id);
    const generated = proposed.edges.get(edge.id);
    if (!former) appendEdge(edge, current.nodes);
    else if (generated) {
      const edited = !sameValue(edgeRoute(former), edgeRoute(edge));
      const origin = edited ? edge : generated;
      const merged = mergeFields(former, edge, generated) as GraphEdge;
      if (
        merged.sourceNodeId !== origin.sourceNodeId ||
        merged.targetNodeId !== origin.targetNodeId
      ) {
        throw new Error("连线端点与走线同时改变，无法安全重新排版。");
      }
      appendEdge(
        { ...merged, ...edgeRoute(origin) },
        edited ? current.nodes : proposed.nodes,
      );
    } else if (!sameValue(former, edge)) {
      if (removedLayers) {
        removedLayers.push("连线");
        continue;
      }
      throw new Error(
        "本次排版会移除手动修改过的连线。请先复制保留，再删除原连线。",
      );
    }
  }
  for (const edge of next.edges) {
    if (!before.edges.has(edge.id)) appendEdge(edge, proposed.nodes);
  }
  return cloneTemplateValue({ nodes, edges });
}
