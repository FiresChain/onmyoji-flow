import type LogicFlow from "@logicflow/core";
import type { BaseEdgeModel, BaseNodeModel } from "@logicflow/core";
import type { GraphDocument } from "@/ts/schema";

export function updateConnectedAnchors(
  model: BaseNodeModel,
  edges: BaseEdgeModel[],
) {
  const anchors: { id: string; x: number; y: number }[] = model.anchors;
  for (const edge of edges) {
    if (edge.sourceNodeId === model.id) {
      const anchor = anchors.find(({ id }) => id === edge.sourceAnchorId);
      if (anchor) edge.updateStartPoint({ x: anchor.x, y: anchor.y });
    }
    if (edge.targetNodeId === model.id) {
      const anchor = anchors.find(({ id }) => id === edge.targetAnchorId);
      if (anchor) edge.updateEndPoint({ x: anchor.x, y: anchor.y });
    }
  }
}

// LogicFlow moves the endpoints by the centre delta. A resized box also
// changes its local anchor offsets. Refresh only edges on resized nodes.
export function refreshResizedAnchors(
  lf: LogicFlow,
  live: GraphDocument,
  next: GraphDocument,
) {
  if (!next.edges.length) return;
  const attached = new Set(
    next.edges.flatMap((e) => [e.sourceNodeId, e.targetNodeId]),
  );
  const before = new Map(live.nodes.map((n) => [n.id, n.properties.style]));
  for (const node of next.nodes) {
    if (!attached.has(node.id)) continue;
    const old = before.get(node.id),
      style = node.properties.style;
    if (
      !old ||
      !style ||
      (old.height === style.height && old.width === style.width)
    )
      continue;
    const model = lf.getNodeModelById(node.id);
    if (model) updateConnectedAnchors(model, lf.getNodeEdges(node.id));
  }
}
