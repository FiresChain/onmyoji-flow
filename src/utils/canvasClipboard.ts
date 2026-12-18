import type LogicFlow from "@logicflow/core";
import type { GraphData } from "@logicflow/core";
import { forEachPoint } from "./teamCardLayout";
import { cloneTemplateValue } from "./teamTemplate";
import { getDynamicGroupChildIds } from "./graphSchema";

const selectionType = "application/x-onmyoji-flow-selection";

// LogicFlow looks up children on the source canvas when cloning a group.
// A new tab has no such children, so take a complete snapshot at copy time.
function selectionForTab(lf: LogicFlow, selected: GraphData): GraphData {
  const ids = new Set(selected.nodes.map((node) => node.id));
  const all = lf.getGraphRawData();
  const nodes = new Map(all.nodes.map((node) => [node.id, node]));
  for (const id of ids) {
    const node = nodes.get(id);
    if (!node) continue;
    for (const child of getDynamicGroupChildIds(node)) ids.add(child);
    const label = node.properties?.assetName?.labelNodeId;
    if (label) ids.add(label);
  }
  const graph = cloneTemplateValue({
    nodes: all.nodes.filter((n) => ids.has(n.id)),
    edges: all.edges.filter(
      (e) => ids.has(e.sourceNodeId) && ids.has(e.targetNodeId),
    ),
  });
  for (const node of graph.nodes) {
    const properties = node.properties;
    const meta = properties?.meta;
    if (!meta) continue;
    delete meta.teamCardId;
    delete meta.dojoEntryId;
    delete meta.dojoShared;
    delete meta.compactGuide;
    delete meta.matchupGuide;
    if (!ids.has(meta.groupId)) delete meta.groupId;
    if (meta.assetNameOwnerId && !ids.has(meta.assetNameOwnerId)) {
      delete meta.assetNameOwnerId;
      if (properties?.templateBinding?.kind === "assetName")
        delete properties.templateBinding;
    }
  }
  return graph;
}

// Use the browser's native copy/paste ordering. Keep graph data in this
// editor and put only an opaque reference on the system clipboard.
export function createCanvasClipboard() {
  let saved:
    | { token: string; graph: GraphData; tab: GraphData; offset: number }
    | undefined;
  function copy(lf: LogicFlow, data: DataTransfer) {
    if (lf.keyboard.disabled || lf.graphModel.textEditElement) return false;
    const graph = lf.getSelectElements(false);
    if (!graph.nodes.length && !graph.edges.length) return false;
    if (lf.options.guards?.beforeClone?.(graph) === false) return false;
    const token = crypto.randomUUID();
    data.setData(selectionType, token);
    saved = {
      token,
      graph: cloneTemplateValue(graph),
      tab: selectionForTab(lf, graph),
      offset: 0,
    };
    return true;
  }
  function paste(lf: LogicFlow, data: DataTransfer) {
    if (
      !saved ||
      data.getData(selectionType) !== saved.token ||
      lf.keyboard.disabled ||
      lf.graphModel.textEditElement
    )
      return false;
    const graph = cloneTemplateValue(saved.graph);
    const offset = saved.offset + 40;
    const translate = (p: { x: number; y: number }) => {
      p.x += offset;
      p.y += offset;
    };
    for (const node of graph.nodes) {
      translate(node);
      forEachPoint(node, translate);
      for (const label of node.properties?._label ?? []) translate(label);
    }
    for (const edge of graph.edges) forEachPoint(edge, translate);
    lf.clearSelectElements();
    const added = lf.addElements(graph, offset);
    if (added) {
      for (const item of [...added.nodes, ...added.edges])
        lf.selectElementById(item.id, true, false);
      saved.offset = offset;
    }
    return true;
  }
  function forNewCanvas(data: DataTransfer) {
    if (
      saved &&
      saved.tab.nodes.length &&
      data.getData(selectionType) === saved.token
    )
      return cloneTemplateValue(saved.tab);
  }
  return { copy, paste, forNewCanvas };
}
