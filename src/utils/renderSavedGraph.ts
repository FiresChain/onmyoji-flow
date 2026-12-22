import type LogicFlow from "@logicflow/core";

export function renderSavedGraph(
  lf: LogicFlow,
  graph: Parameters<LogicFlow["render"]>[0],
) {
  const config = lf.graphModel?.editConfigModel;
  if (!config?.snapGrid) {
    lf.render(graph);
    return;
  }

  // Temporarily bypass graph loading's snap step while preserving grid and keyboard settings.
  try {
    config.updateEditConfig({ snapGrid: false });
    lf.render(graph);
  } finally {
    config.updateEditConfig({ snapGrid: true });
  }
}
