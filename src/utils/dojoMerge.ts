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
  if (
    node.id === coverImageId &&
    edited.properties.meta?.fixedCover &&
    node.properties.image &&
    edited.properties.image
  )
    node.properties.image = {
      ...node.properties.image,
      url: edited.properties.image.url,
    };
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

// The old text-only canvas used a different title ID. Match its editable
// heading once, so a hand-written title and its styling survive the first reflow.
function rekeyHeading(
  graph: GraphDocument,
  from: string,
  to: string,
): GraphDocument {
  return {
    nodes: graph.nodes.map((node) =>
      node.id === from ? { ...node, id: to } : node,
    ),
    edges: graph.edges.map((edge) => ({
      ...edge,
      sourceNodeId: edge.sourceNodeId === from ? to : edge.sourceNodeId,
      targetNodeId: edge.targetNodeId === from ? to : edge.targetNodeId,
    })),
  };
}

export function mergeDojoGraph(
  previous: GraphDocument,
  live: GraphDocument,
  next: GraphDocument,
  resetText?: ReadonlySet<string>,
): GraphDocument {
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
      previous = rekeyHeading(previous, oldTitle.id, heading.id);
      live = rekeyHeading(live, oldTitle.id, heading.id);
    }
  }
  const before = elementIndex(normalizeGraphRawDataSchema(previous));
  const current = elementIndex(normalizeGraphRawDataSchema(live));
  const proposed = elementIndex(next);
  for (const [id, old] of before.nodes) {
    if (isGuideSoul(old) && current.nodes.get(id)?.type === "imageNode")
      before.nodes.set(id, legacySoulImage(old));
  }
  const offsets = commonOffsets(previous, current.nodes);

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
    } else if (generated) {
      const merged = mergeNode(former, edited, generated);
      if (resetText?.has(node.id))
        merged.properties.text = generated.properties.text;
      nodes.push(merged);
    } else if (
      !sameMovement(movement(former, edited), offsets(former)) ||
      !sameValue(comparableNode(former), comparableNode(edited))
    ) {
      const name = edited.properties.meta?.name || "未命名图层";
      throw new Error(
        `本次排版会移除手动修改过的「${name}」。请先复制保留，再删除原图层。`,
      );
    }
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
    if (!before.nodes.has(node.id) || restoreHidden || restoreNote)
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
