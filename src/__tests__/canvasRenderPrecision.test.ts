import LogicFlow from "@logicflow/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useToolbarCanvasRefresh } from "@/components/composables/useToolbarCanvasRefresh";
import { renderWithLayers } from "@/components/composables/useToolbarImportExportCommands";
import {
  destroyLogicFlowInstance,
  setLogicFlowInstance,
} from "@/ts/useLogicFlow";

const placement = { x: 22.75, y: 48.25 };
const label = { x: 24.25, y: 52.5, value: "Guide" };
const graph = {
  nodes: [
    {
      id: "saved",
      type: "rect",
      ...placement,
      text: label,
      zIndex: 17,
      properties: { style: { width: 100, height: 80 } },
    },
  ],
  edges: [],
};

describe("saved canvas geometry", () => {
  const scope = Symbol("saved-canvas-geometry");
  let container: HTMLElement;
  let lf: LogicFlow;

  beforeEach(() => {
    container = document.body.appendChild(document.createElement("div"));
    lf = new LogicFlow({
      container,
      width: 800,
      height: 600,
      grid: { size: 20 },
      snapGrid: true,
      history: false,
      keyboard: { enabled: false },
      overlapMode: -1,
    });
    setLogicFlowInstance(lf, scope);
  });

  afterEach(() => {
    destroyLogicFlowInstance(scope);
    container.remove();
    vi.useRealTimers();
  });

  it("keeps fractional node and label positions across renders and still snaps new nodes", () => {
    const changed = {
      ...graph,
      nodes: graph.nodes.map((node) => ({ ...node, x: 34.5 })),
    };

    renderWithLayers(lf, changed);
    expect(lf.getNodeDataById("saved")?.x).toBe(34.5);
    renderWithLayers(lf, graph);
    expect(lf.getNodeDataById("saved")).toMatchObject({
      ...placement,
      text: label,
    });
    expect(lf.getNodeModelById("saved")?.zIndex).toBe(17);

    expect(lf.keyboard.disabled).toBe(true);
    expect(lf.addNode({ type: "rect", ...placement })).toMatchObject({
      x: 20,
      y: 40,
    });
  });

  it("restores snapping after a render error and preserves geometry during rollback", () => {
    const invalid = {
      ...graph,
      nodes: graph.nodes.map((node) => ({ ...node, type: "unknown-node" })),
    };
    expect(() => renderWithLayers(lf, invalid)).toThrow();
    expect(lf.getEditConfig().snapGrid).toBe(true);

    renderWithLayers(lf, graph);
    expect(lf.getNodeDataById("saved")).toMatchObject(placement);
  });

  it("preserves geometry and disabled snapping on toolbar refresh", () => {
    vi.useFakeTimers();
    const { refreshLogicFlowCanvas } = useToolbarCanvasRefresh({
      filesStore: {
        activeFileId: "file",
        getTab: () => ({ graphRawData: graph }),
      },
      logicFlowScope: scope,
    });

    lf.updateEditConfig({ snapGrid: false });
    refreshLogicFlowCanvas();
    vi.advanceTimersByTime(100);
    expect(lf.getNodeDataById("saved")).toMatchObject(placement);
    expect(lf.getEditConfig().snapGrid).toBe(false);
  });
});
