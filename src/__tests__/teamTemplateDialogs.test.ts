import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defineComponent, nextTick } from "vue";
import { flushPromises, mount } from "@vue/test-utils";
import ElementPlus from "element-plus";
import TeamTemplateDialogs from "@/components/templates/TeamTemplateDialogs.vue";
import TeamTemplatePreview from "@/components/templates/TeamTemplatePreview.vue";
import { useTeamTemplates } from "@/components/composables/useTeamTemplates";
import { TEAM_TEMPLATE_STORAGE_KEY } from "@/utils/teamTemplateStorage";
import { getLogicFlowInstance } from "@/ts/useLogicFlow";
import type { GraphDocument } from "@/ts/schema";
import { fetchTeamCodeImportSource } from "@/utils/teamCodeService";
import { createLegacyTemplates } from "./fixtures/legacyTemplates";

vi.mock("@/utils/templateAuthoring", () => ({
  templateAuthoringEnabled: true,
}));
vi.mock("@/ts/useLogicFlow", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/ts/useLogicFlow")>()),
  getLogicFlowInstance: vi.fn(),
}));
vi.mock("@/utils/teamCodeService", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/utils/teamCodeService")>()),
  fetchTeamCodeImportSource: vi.fn(),
}));

describe("template capture dialog", () => {
  beforeEach(() => {
    localStorage.removeItem(TEAM_TEMPLATE_STORAGE_KEY);
    vi.mocked(fetchTeamCodeImportSource).mockReset();
  });
  afterEach(() => {
    document.body.innerHTML = "";
    vi.restoreAllMocks();
  });

  it("renders the authoring workspace and supports repeated cancel, reopen and save", async () => {
    const graph = createLegacyTemplates()[0].graph;
    vi.mocked(getLogicFlowInstance).mockReturnValue({
      getGraphRawData: () => graph,
      getNodeModelById: () => null,
    } as any);
    const errors: unknown[] = [];
    let controller!: ReturnType<typeof useTeamTemplates>;
    const Host = defineComponent({
      components: { TeamTemplateDialogs },
      setup() {
        controller = useTeamTemplates({
          logicFlowScope: Symbol(),
          filesStore: {
            activeFileId: "f",
            getTab: () => ({ name: "我的阵容" }),
            addGraphTab: vi.fn(),
          },
          showMessage: vi.fn(),
          refreshLogicFlowCanvas: vi.fn(),
          formationValidation: () => false,
        });
        return { controller };
      },
      template:
        '<TeamTemplateDialogs v-if="controller.captureVisible.value || controller.managerVisible.value" :controller="controller" />',
    });
    const wrapper = mount(Host, {
      attachTo: document.body,
      global: {
        plugins: [ElementPlus],
        // Keep the real dialog lifecycle. Select poppers are not involved in
        // this capture regression and are expensive in jsdom.
        stubs: {
          TeamTemplatePreview: true,
          ElSelect: { template: "<div />" },
          ElInputNumber: true,
        },
        config: { errorHandler: (error) => errors.push(error) },
      },
    });
    try {
      for (let count = 0; count < 3; count++) {
        controller.openCapture();
        await flushPromises();
        await nextTick();
        const dialog = document.querySelector('[aria-label="保存为阵容模板"]')!;
        expect(dialog).not.toBeNull();
        expect(dialog.textContent).toContain("模板结构");
        expect(dialog.textContent).toContain("模板预览");
        expect(dialog.textContent).toContain("当前绑定节点");
        expect(dialog.textContent).not.toContain("技能 10");
        expect(dialog.textContent).not.toContain("御魂 10");
        expect(
          dialog.querySelectorAll(".template-tree-field button").length,
        ).toBeGreaterThan(0);
        if (count === 0) {
          const action = (label: string) =>
            [...dialog.querySelectorAll("button")].find(
              (button) => button.textContent?.trim() === label,
            )!;
          action("试套阵容").click();
          await flushPromises();
          expect(dialog.textContent).toContain("试套阵容");
          expect(dialog.textContent).toContain("七槽");
          expect(dialog.textContent).not.toContain("当前绑定节点");
          [...dialog.querySelectorAll<HTMLLabelElement>("label")]
            .find((label) => label.textContent?.trim() === "七槽")!
            .click();
          await flushPromises();
          action("返回编辑").click();
          await flushPromises();
          expect(dialog.textContent).toContain("当前绑定节点");
          expect(controller.captureVisible.value).toBe(true);
          for (const [label, field] of [
            ["阵容标题", "teamName"],
            ["阵容说明", "teamDescription"],
          ]) {
            [
              ...dialog.querySelectorAll<HTMLButtonElement>(
                ".template-tree-field button",
              ),
            ]
              .find((button) => button.textContent?.trim() === label)!
              .click();
            await flushPromises();
            expect(
              controller.selectedDraftNode.value?.properties.templateBinding,
            ).toEqual({ kind: "text", field });
          }
          const speedField = [
            ...dialog.querySelectorAll<HTMLButtonElement>(
              ".template-tree-field button",
            ),
          ].find((button) => button.textContent?.trim() === "配速链")!;
          speedField.click();
          await flushPromises();
          expect(
            dialog.querySelector(".template-inspector-panel h4")?.textContent,
          ).toContain("配速链");
          const mobileField = dialog.querySelector<HTMLSelectElement>(
            ".template-mobile-field select",
          )!;
          mobileField.value = "team-summary";
          mobileField.dispatchEvent(new Event("change", { bubbles: true }));
          await flushPromises();
          expect(
            dialog.querySelector(".template-inspector-panel h4")?.textContent,
          ).toContain("全队要点");
          const note = controller.draftGraph.value.nodes.find((node) => {
            const binding = node.properties.templateBinding;
            return (
              binding?.kind === "text" && binding.field === "teamDescription"
            );
          })!;
          controller.bindTemplateField(
            { kind: "guide", field: "summary" },
            note.id,
          );
          action("试套阵容").click();
          await flushPromises();
          const mode = [
            ...dialog.querySelectorAll<HTMLSelectElement>(
              ".presentation-fields select",
            ),
          ].find((select) =>
            [...select.options].some(({ value }) => value === "original"),
          )!;
          mode.value = "original";
          mode.dispatchEvent(new Event("change", { bubbles: true }));
          await flushPromises();
          expect(controller.draftPresentation.value.mode).toBe("original");
          const previewHeading = () =>
            wrapper
              .getComponent(TeamTemplatePreview)
              .props("graph")
              .nodes.find((node) => {
                const binding = node.properties.templateBinding;
                return binding?.kind === "guide" && binding.field === "summary";
              });
          const oldX = previewHeading()!.x!;
          note.x! += 23;
          await flushPromises();
          expect(previewHeading()?.x).toBe(oldX + 23);
          const options = dialog.querySelector(".presentation-fields");
          [...dialog.querySelectorAll<HTMLLabelElement>("label")]
            .find((label) => label.textContent?.trim() === "真实阵容码")!
            .click();
          await flushPromises();
          const input = dialog.querySelector<HTMLInputElement>(
            'input[aria-label="试套阵容码"]',
          )!;
          input.value = "#TA#try-this";
          input.dispatchEvent(new Event("input", { bubbles: true }));
          await flushPromises();
          expect(fetchTeamCodeImportSource).not.toHaveBeenCalled();
          expect(action("选择二维码图片")).toBeDefined();
          vi.mocked(fetchTeamCodeImportSource).mockRejectedValueOnce(
            new Error("解析服务暂不可用"),
          );
          action("解析并试套").click();
          await flushPromises();
          expect(fetchTeamCodeImportSource).toHaveBeenCalledWith(
            "#TA#try-this",
            undefined,
          );
          expect(dialog.textContent).toContain("解析服务暂不可用");
          expect(dialog.querySelector(".presentation-fields")).toBe(options);
          action("返回编辑").click();
          await flushPromises();
          expect(controller.draftPresentation.value.mode).toBe("original");
        }
        const cancel = [...dialog.querySelectorAll("button")].find(
          (button) => button.textContent?.trim() === "取消",
        )!;
        cancel.click();
        await flushPromises();
        expect(controller.captureVisible.value).toBe(false);
      }
      controller.openTrial();
      await flushPromises();
      const direct = document.querySelector('[aria-label="保存为阵容模板"]')!;
      expect(direct.textContent).toContain("返回编辑");
      expect(direct.textContent).not.toContain("模板结构");
      controller.captureVisible.value = false;
      await flushPromises();
      controller.openCapture();
      await flushPromises();
      expect(controller.draftPresentation.value).toEqual({});
      controller.saveCapture();
      await flushPromises();
      expect(controller.captureVisible.value).toBe(false);
      expect(controller.managerVisible.value).toBe(true);
      const saved = controller.templates.value.find(
        (item) => item.name === "我的阵容",
      );
      expect(saved?.presentation).toEqual({
        mode: "original",
        names: "full",
        suits: "text",
        details: "member",
      });
      expect(errors).toEqual([]);
    } finally {
      wrapper.unmount();
    }
  }, 30000);

  it("preserves existing guide variants when selecting fields in a custom layout", async () => {
    const fields = [
      ["阵容标题", "title"],
      ["阵容说明", "note"],
      ["配速链", "speed"],
    ] as const;
    const graph: GraphDocument = {
      nodes: fields.map(([label, field], index) => ({
        id: field,
        type: "textNode",
        x: 140,
        y: 40 + index * 44,
        properties: {
          style: { width: 240, height: 40 },
          text: { content: label },
          templateBinding: { kind: "guide", variant: "qiling", field },
        },
      })),
      edges: [],
    };
    vi.mocked(getLogicFlowInstance).mockReturnValue({
      getGraphRawData: () => graph,
      getNodeModelById: () => null,
    } as any);
    let controller!: ReturnType<typeof useTeamTemplates>;
    const Host = defineComponent({
      components: { TeamTemplateDialogs },
      setup() {
        controller = useTeamTemplates({
          logicFlowScope: Symbol(),
          filesStore: {
            activeFileId: "f",
            getTab: () => ({ name: "自定义攻略" }),
            addGraphTab: vi.fn(),
          },
          showMessage: vi.fn(),
          refreshLogicFlowCanvas: vi.fn(),
          formationValidation: () => false,
        });
        return { controller };
      },
      template:
        '<TeamTemplateDialogs v-if="controller.captureVisible.value" :controller="controller" />',
    });
    const wrapper = mount(Host, {
      attachTo: document.body,
      global: {
        plugins: [ElementPlus],
        stubs: {
          TeamTemplatePreview: true,
          ElSelect: { template: "<div />" },
          ElInputNumber: true,
        },
      },
    });
    try {
      controller.openCapture();
      await flushPromises();
      const dialog = document.querySelector('[aria-label="保存为阵容模板"]')!;
      for (const [label, field] of fields) {
        [
          ...dialog.querySelectorAll<HTMLButtonElement>(
            ".template-tree-field button",
          ),
        ]
          .find((button) => button.textContent?.trim() === label)!
          .click();
        await flushPromises();
        expect(controller.selectedDraftNodeId.value).toBe(field);
        expect(
          controller.selectedDraftNode.value?.properties.templateBinding,
        ).toMatchObject({ kind: "guide", variant: "qiling", field });
      }
    } finally {
      wrapper.unmount();
    }
  }, 30000);

  it("locates new fields on preview selection and edits only the selected copy", async () => {
    const graph = {
      nodes: ["first", "second"].map((id, index) => ({
        id,
        type: "textNode",
        x: 160,
        y: 60 + index * 28,
        properties: {
          style: { width: 160, height: 22 },
          text: { content: index ? "副本" : "正文" },
          ...(index
            ? {}
            : { templateBinding: { kind: "display", slot: 6, field: "crit" } }),
        },
      })),
      edges: [],
    };
    vi.mocked(getLogicFlowInstance).mockReturnValue({
      getGraphRawData: () => graph,
      getNodeModelById: () => null,
    } as any);
    let controller!: ReturnType<typeof useTeamTemplates>;
    const Host = defineComponent({
      components: { TeamTemplateDialogs },
      setup() {
        controller = useTeamTemplates({
          logicFlowScope: Symbol(),
          filesStore: {
            activeFileId: "f",
            getTab: () => ({ name: "自由设计" }),
            addGraphTab: vi.fn(),
          },
          showMessage: vi.fn(),
          refreshLogicFlowCanvas: vi.fn(),
          formationValidation: () => false,
        });
        return { controller };
      },
      template:
        '<TeamTemplateDialogs v-if="controller.captureVisible.value" :controller="controller" />',
    });
    const wrapper = mount(Host, {
      attachTo: document.body,
      global: {
        plugins: [ElementPlus],
        stubs: { TeamTemplatePreview: true, ElInputNumber: true },
      },
    });
    try {
      controller.openCapture();
      await flushPromises();
      const dialog = document.querySelector('[aria-label="保存为阵容模板"]')!;
      const [first, second] = controller.draftGraph.value.nodes;
      const selectPreview = (id: string) =>
        wrapper.getComponent(TeamTemplatePreview).vm.$emit("select", id);
      selectPreview(first.id);
      await flushPromises();
      expect(
        dialog.querySelector(".template-inspector-panel h4")?.textContent,
      ).toContain("式神 6 / 暴击要求");

      selectPreview(second.id);
      await flushPromises();
      const bindButton = [...dialog.querySelectorAll("button")].find(
        (button) => button.textContent?.trim() === "绑定到当前字段",
      )!;
      bindButton.click();
      await flushPromises();
      expect(second.properties.templateBinding).toEqual(
        first.properties.templateBinding,
      );
      expect(
        dialog.querySelectorAll(".template-bound-nodes button"),
      ).toHaveLength(2);
      const format = dialog.querySelector<HTMLSelectElement>(
        ".template-node-fields select:has(option[value='exact'])",
      )!;
      format.value = "exact";
      format.dispatchEvent(new Event("change", { bubbles: true }));
      await flushPromises();
      expect(second.properties.templateBinding).toMatchObject({
        format: "exact",
      });
      expect(first.properties.templateBinding).not.toHaveProperty("format");
      const binding = dialog.querySelector<HTMLSelectElement>(
        '.template-node-fields select[aria-label="绑定字段"]',
      )!;
      binding.value = "__fixed__";
      binding.dispatchEvent(new Event("change", { bubbles: true }));
      await flushPromises();
      expect(second.properties.templateBinding).toEqual({ kind: "fixed" });
      expect(first.properties.templateBinding).toEqual({
        kind: "display",
        field: "crit",
        slot: 6,
      });
    } finally {
      wrapper.unmount();
    }
  }, 30000);
});
