import type { GraphDocument, GraphNode } from "@/ts/schema";
import { validateRootDocumentV1 } from "@/ts/schema";

import { getDynamicGroupChildIds } from "./graphSchema";
import { matrixTitle } from "./guideContent";
import { qilingTitle } from "./qilingContent";
import {
  cloneTemplateValue,
  graphAsRoot,
  remapTemplateGraph,
  replaceTemplateText,
} from "./teamTemplate";

export interface TeamBatchEntry {
  source: Record<string, unknown>;
  code: string;
  /** Display only. Never change the input used to resolve fields or generate the QR. */
  title?: string;
}

export function setCardTitle(graph: GraphDocument, title: string) {
  const titles = graph.nodes.filter((n) => {
    const b = n.properties.templateBinding;
    return (
      n.type === "textNode" &&
      ((b?.kind === "text" && b.field === "teamName") ||
        (b?.kind === "guide" && b.field === "title"))
    );
  });
  // The untemplated projection writes the title first and has no binding tags.
  if (
    !titles.length &&
    graph.nodes.every((n) => !n.properties.templateBinding)
  ) {
    const label = graph.nodes.find((n) => n.type === "textNode");
    if (label) titles.push(label);
  }
  if (!titles.length)
    throw new Error("当前模板没有动态标题，请保留原名或选择带阵容标题的模板");
  for (const node of titles) {
    const p = node.properties;
    p.meta = { ...p.meta, visible: true };
    if (p.templateBinding?.kind === "guide") {
      const renderTitle =
        p.templateBinding.variant === "qiling" ? qilingTitle : matrixTitle;
      p.text = { rich: true, content: "<p>" + renderTitle(title) + "</p>" };
      continue;
    }
    replaceTemplateText(node, title);
    const style = p.style;
    if (style?.textStyle?.fontSize) {
      const units = Array.from(title).reduce(
        (sum, c) => sum + (/^[ -~]$/.test(c) ? 0.68 : 1),
        0,
      );
      const max = Math.floor((style.width - 20) / Math.max(1, units));
      style.textStyle.fontSize = Math.max(
        1,
        Math.min(style.textStyle.fontSize, max),
      );
    }
  }
}

type Point = { x: number; y: number };
type Box = { left: number; right: number; top: number; bottom: number };
export function bounds(graph: GraphDocument): Box | undefined {
  let left = Infinity,
    right = -Infinity,
    top = Infinity,
    bottom = -Infinity;
  function extend(x: number, y: number, w = 0, h = 0) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    left = Math.min(left, x - w / 2);
    right = Math.max(right, x + w / 2);
    top = Math.min(top, y - h / 2);
    bottom = Math.max(bottom, y + h / 2);
  }
  for (const n of graph.nodes) {
    if (n.properties?.meta?.visible === false) continue;
    const w =
      n.width ??
      (n.properties as { width?: number })?.width ??
      n.properties?.style?.width ??
      100;
    const h =
      n.height ??
      (n.properties as { height?: number })?.height ??
      n.properties?.style?.height ??
      80;
    const angle = (n as GraphNode & { rotate?: number }).rotate || 0;
    const cos = Math.abs(Math.cos(angle)),
      sin = Math.abs(Math.sin(angle));
    extend(n.x!, n.y!, w * cos + h * sin, h * cos + w * sin);
  }
  for (const edge of graph.edges)
    forEachPoint(edge, (pt) => extend(pt.x, pt.y));
  if (!Number.isFinite(left)) return;
  return { left, right, top, bottom };
}

// LogicFlow stores labels and routed edge bends in absolute canvas coordinates.
export function forEachPoint(element: object, fn: (p: Point) => void) {
  const e = element as {
    text?: Point | string;
    startPoint?: Point;
    endPoint?: Point;
    pointsList?: Point[];
  };
  for (const p of [e.startPoint, e.endPoint, e.text, ...(e.pointsList ?? [])]) {
    if (
      p &&
      typeof p === "object" &&
      Number.isFinite(p.x) &&
      Number.isFinite(p.y)
    )
      fn(p);
  }
}

export function stackTeamCards(
  base: GraphDocument,
  incoming: GraphDocument[],
  pageGap = 24,
) {
  if (!incoming.length) throw new Error("请至少选择一套有效阵容");
  const graph = { nodes: [...base.nodes], edges: [...base.edges] };
  const previous = bounds(base);
  const used = new Set([...base.nodes, ...base.edges].map((e) => e.id));
  let left = previous?.left,
    bottom = previous?.bottom;
  const added: GraphDocument = { nodes: [], edges: [] };
  for (const source of incoming) {
    if (
      !Array.isArray(source?.nodes) ||
      !Array.isArray(source?.edges) ||
      !validateRootDocumentV1(graphAsRoot(source)).valid
    )
      throw new Error("阵容卡片数据不完整");
    const nodeIds = new Set(source.nodes.map((n) => n.id));
    if (
      source.nodes.some(
        (n) => !Number.isFinite(n.x) || !Number.isFinite(n.y),
      ) ||
      source.edges.some(
        (e) => !nodeIds.has(e.sourceNodeId) || !nodeIds.has(e.targetNodeId),
      )
    )
      throw new Error("阵容卡片的坐标或连线无效");
    const ids = [...source.nodes, ...source.edges].map((e) => e.id);
    if (new Set(ids).size !== ids.length)
      throw new Error("阵容卡片存在重复节点或连线");
    const card = ids.some((id) => used.has(id))
      ? remapTemplateGraph(source)
      : cloneTemplateValue(source);
    const box = bounds(card);
    if (!box) throw new Error("阵容卡片没有可展示的内容");
    left ??= box.left;
    const dx = left - box.left;
    const dy =
      bottom == null
        ? 0
        : Math.ceil(bottom + (added.nodes.length ? pageGap : 24) - box.top);
    const move = (p: Point) => {
      p.x += dx;
      p.y += dy;
    };
    const teamCardId = crypto.randomUUID();
    for (const n of card.nodes) {
      n.properties.meta = { ...n.properties.meta, teamCardId };
      n.x! += dx;
      n.y! += dy;
      forEachPoint(n, move);
      used.add(n.id);
    }
    for (const edge of card.edges) {
      forEachPoint(edge, move);
      used.add(edge.id);
    }
    bottom = box.bottom + dy;
    added.nodes.push(...card.nodes);
    added.edges.push(...card.edges);
  }
  graph.nodes.push(...added.nodes);
  graph.edges.push(...added.edges);
  return { graph, addedBounds: bounds(added)! };
}

/** Identify the exact imported nodes. Never use a bounding box: an independent
 * note can sit over the card, or a design may already have been rearranged. */
export function importedCard(graph: GraphDocument, cardId: string) {
  const nodes = graph.nodes.filter(
    (n) => n.properties.meta?.teamCardId === cardId,
  );
  if (!nodes.length || !cardId) throw new Error("这张阵容卡已不存在");
  const ids = new Set(nodes.map((n) => n.id));
  const allIds = new Set(graph.nodes.map((n) => n.id));
  // Dynamic groups and asset labels cascade deletions. Do not include a
  // manually grouped note or a node from another card by accident.
  for (const node of graph.nodes) {
    const p = node.properties;
    const links = [
      ...getDynamicGroupChildIds(node),
      p.assetName?.labelNodeId,
      p.meta?.assetNameOwnerId,
      p.meta?.groupId,
    ];
    if (
      links.some(
        (id) => id && allIds.has(id) && ids.has(id) !== ids.has(node.id),
      )
    )
      throw new Error("此卡与外部元素已组合，请先解除跨卡组合");
  }
  if (
    graph.edges.some((e) => ids.has(e.sourceNodeId) !== ids.has(e.targetNodeId))
  )
    throw new Error("此卡与外部元素有连线，请先移除跨卡连线");
  return { nodes, edges: graph.edges.filter((e) => ids.has(e.sourceNodeId)) };
}

/** Select a single design for "save as template" on a multi-card poster. */
export function templateSourceGraph(raw: GraphDocument, selectedIds: string[]) {
  const cardIds = new Set(
    raw.nodes.map((n) => n.properties.meta?.teamCardId).filter(Boolean),
  );
  if (cardIds.size < 2) return raw;
  const ids = new Set(selectedIds);
  const selected = new Set(
    raw.nodes
      .filter((n) => ids.has(n.id))
      .map((n) => n.properties.meta?.teamCardId),
  );
  const cardId = [...selected][0];
  if (!cardId || selected.size !== 1)
    throw new Error("长图中请先点选一张阵容卡内的元素，再保存该卡为模板");
  const card = cloneTemplateValue(importedCard(raw, cardId));
  const box = bounds(card);
  if (box) {
    const translate = (p: Point) => {
      p.x -= box.left;
      p.y -= box.top;
    };
    for (const n of card.nodes) {
      n.x! -= box.left;
      n.y! -= box.top;
      forEachPoint(n, translate);
    }
    card.edges.forEach((e) => forEachPoint(e, translate));
  }
  return card;
}

/** LogicFlow moves a dynamic group recursively. Submitting every child again
 * would move a portrait once per ancestor as well as once by itself. */
export function cardMoveRoots(card: GraphDocument) {
  const children = new Set(
    card.nodes.flatMap((node) =>
      node.type === "dynamic-group" ? getDynamicGroupChildIds(node) : [],
    ),
  );
  return card.nodes.map((node) => node.id).filter((id) => !children.has(id));
}
