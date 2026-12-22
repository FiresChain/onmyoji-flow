import type LogicFlow from "@logicflow/core";
import { getLogicFlowInstance, type LogicFlowScope } from "@/ts/useLogicFlow";
import { renderSavedGraph } from "@/utils/renderSavedGraph";

interface ToolbarCanvasFileLike {
  graphRawData?: unknown;
  transform?: {
    SCALE_X?: number;
    SCALE_Y?: number;
    TRANSLATE_X?: number;
    TRANSLATE_Y?: number;
  };
}

interface ToolbarCanvasStoreLike {
  getTab: (id: string) => ToolbarCanvasFileLike | undefined;
  activeFileId: string;
}

interface UseToolbarCanvasRefreshOptions {
  filesStore: ToolbarCanvasStoreLike;
  logicFlowScope: LogicFlowScope;
}

// LogicFlow zoom's second argument is a pivot, not the saved translation.
export function restoreCanvasTransform(
  lf: LogicFlow,
  transform?: ToolbarCanvasFileLike["transform"],
) {
  if (!transform || typeof lf.zoom !== "function") return;
  const scale = Number(transform.SCALE_X);
  const x = Number(transform.TRANSLATE_X),
    y = Number(transform.TRANSLATE_Y);
  lf.zoom(Number.isFinite(scale) && scale > 0 ? scale : 1);
  if (
    typeof lf.getTransform !== "function" ||
    typeof lf.translate !== "function"
  )
    return;
  const current = lf.getTransform();
  lf.translate(
    (Number.isFinite(x) ? x : 0) - current.TRANSLATE_X,
    (Number.isFinite(y) ? y : 0) - current.TRANSLATE_Y,
  );
}

export function useToolbarCanvasRefresh(
  options: UseToolbarCanvasRefreshOptions,
) {
  const { filesStore, logicFlowScope } = options;

  const normalizeGraphData = (input: unknown) => {
    if (!input || typeof input !== "object") {
      return { nodes: [], edges: [] };
    }
    const source = input as Record<string, unknown>;
    return {
      ...source,
      nodes: Array.isArray(source.nodes) ? source.nodes : [],
      edges: Array.isArray(source.edges) ? source.edges : [],
    };
  };

  const applyNodeZIndex = (logicFlowInstance: any, graphData: any) => {
    const nodes = Array.isArray(graphData?.nodes) ? graphData.nodes : [];
    nodes.forEach((node: any) => {
      const nodeId = typeof node?.id === "string" ? node.id : "";
      if (!nodeId) return;
      const parsedZIndex = Number(node?.zIndex);
      if (!Number.isFinite(parsedZIndex)) return;
      const model = logicFlowInstance.getNodeModelById?.(nodeId);
      model?.setZIndex?.(Math.trunc(parsedZIndex));
    });
  };

  const refreshLogicFlowCanvas = (message?: string) => {
    const target = filesStore.activeFileId;
    setTimeout(() => {
      if (filesStore.activeFileId !== target) return;
      const logicFlowInstance = getLogicFlowInstance(logicFlowScope);
      if (!logicFlowInstance) return;

      const currentFileData = filesStore.getTab(filesStore.activeFileId);
      if (!currentFileData) return;

      logicFlowInstance.clearData();
      const rawData = (currentFileData as any).graphRawData || currentFileData;
      const graphData = normalizeGraphData(rawData);
      renderSavedGraph(logicFlowInstance, graphData);
      applyNodeZIndex(logicFlowInstance, graphData);
      restoreCanvasTransform(logicFlowInstance, currentFileData.transform);
      console.log(message || "LogicFlow 画布已重新渲染");
    }, 100);
  };

  return {
    refreshLogicFlowCanvas,
  };
}
