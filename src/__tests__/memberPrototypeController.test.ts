import { beforeEach, describe, expect, it, vi } from "vitest";
import { useTeamTemplates } from "@/components/composables/useTeamTemplates";
import { createBuiltinTeamTemplates } from "@/configs/teamTemplates";
import { cloneTemplateValue } from "@/utils/teamTemplate";
import { TEAM_TEMPLATE_STORAGE_KEY } from "@/utils/teamTemplateStorage";
import { getLogicFlowInstance } from "@/ts/useLogicFlow";

vi.mock("@/ts/useLogicFlow", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/ts/useLogicFlow")>()),
  getLogicFlowInstance: vi.fn(),
}));

const setup = (count: 1 | 2) => {
  const template = createBuiltinTeamTemplates().find(
    ({ id }) => id === "builtin-moon",
  )!;
  const original = template.graph.nodes.find(
    (node) =>
      node.properties.templateBinding?.kind === "asset" &&
      node.properties.templateBinding.slot === 1 &&
      node.properties.templateBinding.role === "main",
  )!;
  const graph = {
    nodes: Array.from({ length: count }, (_, index) => {
      const node = cloneTemplateValue(original);
      node.id = `solo-${index + 1}`;
      node.x! += index * 220;
      node.properties.templateBinding = {
        kind: "asset" as const,
        slot: index + 1,
        role: "main" as const,
        index: 0,
      };
      node.properties.meta = { visible: true };
      node.properties.assetName = {
        ...node.properties.assetName,
        labelNodeId: null,
      };
      return node;
    }),
    edges: [],
  };
  const showMessage = vi.fn();
  vi.mocked(getLogicFlowInstance).mockReturnValue({
    getGraphRawData: () => graph,
    getNodeModelById: () => null,
  } as any);
  const controller = useTeamTemplates({
    logicFlowScope: Symbol(),
    filesStore: {
      activeFileId: "solo",
      getTab: () => ({ name: "单个式神" }),
      addGraphTab: vi.fn(),
    },
    showMessage,
    refreshLogicFlowCanvas: vi.fn(),
    formationValidation: () => false,
  });
  controller.openCapture();
  return { controller, showMessage };
};

describe("single-member repeat authoring", () => {
  beforeEach(() => {
    localStorage.removeItem(TEAM_TEMPLATE_STORAGE_KEY);
    vi.clearAllMocks();
  });

  it("creates one prototype group and previews five or six shikigami", () => {
    const { controller, showMessage } = setup(1);
    controller.setMemberLayoutMode("repeat");
    expect(controller.draftMemberLayout.value.mode).toBe("repeat");
    const groups = controller.draftGraph.value.nodes.filter(
      (node) => node.properties.templateBinding?.kind === "member",
    );
    expect(groups).toHaveLength(1);
    expect(groups[0].children).toContain("solo-1");
    for (const [slots, count] of [
      [6, 5],
      [7, 6],
    ] as const) {
      const preview = controller.previewCapture(slots);
      expect(preview.error).toBe("");
      expect(
        preview.graph!.nodes.filter((node) => {
          const binding = node.properties.templateBinding;
          return binding?.kind === "asset" && binding.role === "main";
        }),
      ).toHaveLength(count);
    }
    expect(showMessage).not.toHaveBeenCalledWith("error", expect.anything());
  });

  it("explains ambiguous multiple portraits and stays expanded", () => {
    const { controller, showMessage } = setup(2);
    const before = cloneTemplateValue(controller.draftGraph.value);
    controller.setMemberLayoutMode("repeat");
    expect(controller.draftMemberLayout.value).toEqual({ mode: "expanded" });
    expect(controller.draftGraph.value).toEqual(before);
    expect(showMessage).toHaveBeenCalledWith(
      "error",
      expect.stringContaining("已有多个式神"),
    );
  });
});
