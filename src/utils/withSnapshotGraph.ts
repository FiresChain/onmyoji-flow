import LogicFlow from "@logicflow/core";
import { nextTick } from "vue";
import PropertySelectNode from "@/components/flow/nodes/yys/PropertySelectNode.vue";
import {
  getDefaultFlowNodes,
  registerFlowNodes,
  resolveFlowPlugins,
} from "@/flowRuntime";
import { normalizePropertiesWithStyle } from "@/ts/nodeStyle";
import type { GraphDocument, NodeProperties } from "@/ts/schema";
import { migrateGraphData } from "./nodeMigration";

export async function withSnapshotGraph<T>(
  graph: GraphDocument,
  capture: (lf: LogicFlow) => Promise<T>,
): Promise<T> {
  const container = document.createElement("div");
  container.className = "onmyoji-flow-snapshot-graph";
  container.setAttribute("aria-hidden", "true");
  container.style.cssText =
    "position:fixed;left:-10000px;top:0;width:1024px;height:768px;pointer-events:none;opacity:0;";
  document.body.append(container);

  let lf: LogicFlow | undefined;
  try {
    lf = new LogicFlow({
      container,
      grid: false,
      snapline: false,
      history: false,
      isSilentMode: true,
      keyboard: { enabled: false },
      partial: false,
      stopScrollGraph: true,
      stopMoveGraph: true,
      stopZoomGraph: true,
      overlapMode: -1,
      style: {
        text: {
          color: "#333333",
          fontSize: 14,
          background: {
            fill: "#ffffff",
            stroke: "#dcdfe6",
            strokeWidth: 1,
            radius: 4,
          },
        },
        nodeText: { color: "#333333", fontSize: 14 },
      },
      plugins: resolveFlowPlugins("render-only"),
    });
    registerFlowNodes(lf, [
      ...getDefaultFlowNodes(),
      { type: "propertySelect", component: PropertySelectNode },
    ]);

    const { graphData } = migrateGraphData({
      nodes: graph.nodes.map((node) => {
        const properties: Partial<NodeProperties> & {
          width?: number;
          height?: number;
        } = node.properties ?? {};
        const normalized = normalizePropertiesWithStyle(properties, {
          width: properties.width ?? node.width,
          height: properties.height ?? node.height,
        });
        return {
          ...node,
          x: node.x ?? 0,
          y: node.y ?? 0,
          properties: {
            ...normalized,
            width: properties.width ?? normalized.width,
            height: properties.height ?? normalized.height,
          },
        };
      }),
      edges: graph.edges,
    });
    lf.render(graphData);
    for (const node of graphData.nodes) {
      const model = node.id && lf.getNodeModelById(node.id);
      if (!model) continue;
      if (node.zIndex != null) model.setZIndex(node.zIndex);
      if (node.properties?.meta?.visible === false) model.visible = false;
    }
    for (const edge of lf.graphModel.edges) {
      if (
        lf.getNodeModelById(edge.sourceNodeId)?.visible === false ||
        lf.getNodeModelById(edge.targetNodeId)?.visible === false
      ) {
        edge.visible = false;
      }
    }

    // Apply pending LogicFlow updates and mount the Vue node views before capture.
    await Promise.resolve();
    await nextTick();
    return await capture(lf);
  } finally {
    try {
      lf?.destroy();
    } finally {
      container.remove();
    }
  }
}
