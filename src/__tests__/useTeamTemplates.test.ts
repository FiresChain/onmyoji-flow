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

const setup = () => {
  const graph = createBuiltinTeamTemplates()[0].graph;
  const scope = Symbol();
  const lf = { getGraphRawData: () => graph, getNodeModelById: () => null };
  const showMessage = vi.fn();
  const options = {
    logicFlowScope: scope,
    filesStore: {
      activeFileId: "f",
      getTab: () => ({ name: "我的阵容" }),
      addGraphTab: vi.fn(),
    },
    showMessage,
    refreshLogicFlowCanvas: vi.fn(),
    formationValidation: () => false,
  };
  return { graph, scope, lf, options, showMessage };
};

describe("template controllers", () => {
  beforeEach(() => {
    localStorage.removeItem(TEAM_TEMPLATE_STORAGE_KEY);
    vi.clearAllMocks();
  });

  it("isolates draft and active selection per editor while merging shared saved templates", () => {
    const first = setup();
    const second = setup();
    vi.mocked(getLogicFlowInstance).mockImplementation(
      (scope) => (scope === first.scope ? first.lf : second.lf) as any,
    );
    const a = useTeamTemplates(first.options);
    const b = useTeamTemplates(second.options);
    a.setDefault("builtin-cards");
    expect(a.selectedId.value).toBe("builtin-cards");
    expect(b.selectedId.value).toBe("builtin-classic");
    const original = cloneTemplateValue(first.graph);
    a.openCapture();
    b.openCapture();
    a.draftGraph.value.nodes[0].x = 555;
    expect(b.draftGraph.value.nodes[0].x).not.toBe(555);
    expect(first.graph).toEqual(original);
    a.draftName.value = "A";
    a.saveCapture();
    b.draftName.value = "B";
    b.saveCapture();
    expect(
      b.templates.value.filter((item) => ["A", "B"].includes(item.name)),
    ).toHaveLength(2);
    expect(first.options.refreshLogicFlowCanvas).not.toHaveBeenCalled();
  });

  it("preserves the existing document when no template is selected", () => {
    const controller = useTeamTemplates(setup().options);
    controller.chooseForImport("");
    const root = { fileList: [{ graphRawData: { nodes: [], edges: [] } }] };

    expect(controller.prepareTeamCodeImport(root, "#TA#CODE")).toEqual({
      rootDocument: root,
      warnings: [],
    });
  });

  it("lets a manually bound resource replace an inferred empty prototype", () => {
    const context = setup();
    const graph = context.graph;
    const original = graph.nodes.find((node) => node.id === "secondary-1-0")!;
    delete original.properties.templateBinding;
    const group = graph.nodes.find((node) => node.id === "member-1")!;
    group.children = [];
    group.properties.children = [];
    graph.nodes = graph.nodes.filter((node) => node.id !== "secondary-1-1");
    vi.mocked(getLogicFlowInstance).mockReturnValue(context.lf as any);
    const controller = useTeamTemplates(context.options);
    controller.openCapture();
    expect(
      controller.draftGraph.value.nodes.find((node) => node.id === original.id)
        ?.properties.templateBinding,
    ).toBeUndefined();
    controller.updateBinding(original.id, {
      kind: "asset",
      slot: 1,
      role: "yuhun",
      index: 0,
    });
    const matching = controller.draftGraph.value.nodes.filter((node) => {
      const b = node.properties.templateBinding;
      return b?.kind === "asset" && b.slot === 1 && b.role === "yuhun";
    });
    expect(matching).toHaveLength(1);
    controller.saveCapture();
    expect(context.showMessage).toHaveBeenLastCalledWith(
      "success",
      "阵容模板已保存",
    );
  });

  it("starts capture on the onmyoji field instead of a preceding fixed decoration", () => {
    const context = setup();
    const decoration = cloneTemplateValue(context.graph.nodes[0]);
    decoration.id = "fixed-decoration";
    decoration.properties.templateBinding = { kind: "fixed" };
    context.graph.nodes.unshift(decoration);
    vi.mocked(getLogicFlowInstance).mockReturnValue(context.lf as any);
    const controller = useTeamTemplates(context.options);

    controller.openCapture();

    expect(controller.selectedDraftNodeId.value).toBe("main-0");
  });

  it("captures a selected shikigami member group as a repeatable layout", () => {
    const context = setup();
    vi.mocked(getLogicFlowInstance).mockReturnValue(context.lf as any);
    const controller = useTeamTemplates(context.options);
    controller.openCapture();
    controller.setMemberLayoutMode("repeat");
    expect(controller.draftMemberLayout.value.mode).toBe("repeat");
    controller.saveCapture();
    const saved = controller.templates.value.find(
      (template) => template.name === "我的阵容",
    )!;
    expect(saved.memberLayout).toMatchObject({
      mode: "repeat",
      direction: "horizontal",
      gap: 12,
    });
    expect(
      saved.graph.nodes.filter(
        (node) => node.properties.templateBinding?.kind === "member",
      ),
    ).toHaveLength(2);
  });
});
