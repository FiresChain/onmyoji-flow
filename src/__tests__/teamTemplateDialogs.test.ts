import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defineComponent, nextTick } from "vue";
import { flushPromises, mount } from "@vue/test-utils";
import ElementPlus from "element-plus";
import TeamTemplateDialogs from "@/components/templates/TeamTemplateDialogs.vue";
import { useTeamTemplates } from "@/components/composables/useTeamTemplates";
import { createBuiltinTeamTemplates } from "@/configs/teamTemplates";
import { TEAM_TEMPLATE_STORAGE_KEY } from "@/utils/teamTemplateStorage";
import { getLogicFlowInstance } from "@/ts/useLogicFlow";

vi.mock("@/ts/useLogicFlow", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/ts/useLogicFlow")>()),
  getLogicFlowInstance: vi.fn(),
}));

describe("template capture dialog", () => {
  beforeEach(() => localStorage.removeItem(TEAM_TEMPLATE_STORAGE_KEY));
  afterEach(() => {
    document.body.innerHTML = "";
    vi.restoreAllMocks();
  });

  it("renders the authoring workspace and supports repeated cancel, reopen and save", async () => {
    const graph = createBuiltinTeamTemplates()[0].graph;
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
        const cancel = [...dialog.querySelectorAll("button")].find(
          (button) => button.textContent?.trim() === "取消",
        )!;
        cancel.click();
        await flushPromises();
        expect(controller.captureVisible.value).toBe(false);
      }
      controller.openCapture();
      await flushPromises();
      controller.saveCapture();
      await flushPromises();
      expect(controller.captureVisible.value).toBe(false);
      expect(controller.managerVisible.value).toBe(true);
      expect(
        controller.templates.value.some((item) => item.name === "我的阵容"),
      ).toBe(true);
      expect(errors).toEqual([]);
    } finally {
      wrapper.unmount();
    }
  }, 30000);
});
