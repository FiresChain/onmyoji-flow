import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useToolbarCanvasRefresh } from "@/components/composables/useToolbarCanvasRefresh";
import { getLogicFlowInstance } from "@/ts/useLogicFlow";

vi.mock("@/ts/useLogicFlow", () => ({
  getLogicFlowInstance: vi.fn(),
}));

describe("useToolbarCanvasRefresh", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("refreshLogicFlowCanvas 渲染后应恢复节点 zIndex 与画布 transform", () => {
    const nodeModelA = { setZIndex: vi.fn() };
    const nodeModelB = { setZIndex: vi.fn() };
    const logicFlowInstance = {
      clearData: vi.fn(),
      render: vi.fn(),
      getNodeModelById: vi.fn((nodeId: string) => {
        if (nodeId === "node-a") return nodeModelA;
        if (nodeId === "node-b") return nodeModelB;
        return null;
      }),
      zoom: vi.fn(),
      getTransform: vi.fn(() => ({ TRANSLATE_X: -7, TRANSLATE_Y: 10 })),
      translate: vi.fn(),
    };

    vi.mocked(getLogicFlowInstance).mockReturnValue(logicFlowInstance as never);

    const filesStore = {
      activeFileId: "file-1",
      getTab: vi.fn(() => ({
        graphRawData: {
          nodes: [
            { id: "node-a", type: "rect", zIndex: 12 },
            { id: "node-b", type: "rect", zIndex: "3" },
          ],
          edges: [],
        },
        transform: {
          SCALE_X: 1.5,
          TRANSLATE_X: 40,
          TRANSLATE_Y: -16,
        },
      })),
    };

    const { refreshLogicFlowCanvas } = useToolbarCanvasRefresh({
      filesStore,
      logicFlowScope: Symbol("scope"),
    });

    refreshLogicFlowCanvas();
    vi.runAllTimers();

    expect(logicFlowInstance.render).toHaveBeenCalledWith(
      expect.objectContaining({
        nodes: expect.arrayContaining([
          { id: "node-a", type: "rect", zIndex: 12 },
        ]),
      }),
    );
    expect(nodeModelA.setZIndex).toHaveBeenCalledWith(12);
    expect(nodeModelB.setZIndex).toHaveBeenCalledWith(3);
    expect(logicFlowInstance.zoom).toHaveBeenCalledWith(1.5);
    expect(logicFlowInstance.translate).toHaveBeenCalledWith(47, -26);
  });

  it("refreshLogicFlowCanvas 在非法 zIndex 与缺失 transform 时应安全跳过", () => {
    const nodeModel = { setZIndex: vi.fn() };
    const logicFlowInstance = {
      clearData: vi.fn(),
      render: vi.fn(),
      getNodeModelById: vi.fn(() => nodeModel),
      zoom: vi.fn(),
      getTransform: vi.fn(() => ({ TRANSLATE_X: -7, TRANSLATE_Y: 10 })),
      translate: vi.fn(),
    };

    vi.mocked(getLogicFlowInstance).mockReturnValue(logicFlowInstance as never);

    const filesStore = {
      activeFileId: "file-2",
      getTab: vi.fn(() => ({
        graphRawData: {
          nodes: [{ id: "node-a", type: "rect", zIndex: "not-number" }],
          edges: [],
        },
      })),
    };

    const { refreshLogicFlowCanvas } = useToolbarCanvasRefresh({
      filesStore,
      logicFlowScope: Symbol("scope"),
    });

    refreshLogicFlowCanvas();
    vi.runAllTimers();

    expect(logicFlowInstance.render).toHaveBeenCalledWith(
      expect.objectContaining({
        nodes: [expect.objectContaining({ id: "node-a" })],
      }),
    );
    expect(nodeModel.setZIndex).not.toHaveBeenCalled();
    expect(logicFlowInstance.zoom).not.toHaveBeenCalled();
  });

  it("never clears a different tab when a scheduled refresh runs late", () => {
    const lf = { clearData: vi.fn(), render: vi.fn() };
    vi.mocked(getLogicFlowInstance).mockReturnValue(lf as never);
    const filesStore = {
      activeFileId: "a",
      getTab: vi.fn(() => ({ graphRawData: { nodes: [], edges: [] } })),
    };
    const { refreshLogicFlowCanvas } = useToolbarCanvasRefresh({
      filesStore,
      logicFlowScope: Symbol(),
    });
    refreshLogicFlowCanvas();
    filesStore.activeFileId = "b";
    vi.runAllTimers();
    expect(lf.clearData).not.toHaveBeenCalled();
    expect(lf.render).not.toHaveBeenCalled();
  });
});
