import { mount } from "@vue/test-utils";
import { defineComponent, h } from "vue";
import { afterEach, expect, it, onTestFinished, vi } from "vitest";
import Toolbar from "@/components/Toolbar.vue";
import EditorSettings from "@/components/flow/EditorSettings.vue";
import { getLogicFlowInstance } from "@/ts/useLogicFlow";
import {
  cloneNodeCreateSizeConfig,
  DEFAULT_NODE_CREATE_SIZE_CONFIG,
} from "@/utils/nodeCreateSizeConfig";
import zh from "@/locales/zh.json";

const store = vi.hoisted(() => ({
  bindLogicFlowScope: vi.fn(),
  getTab: vi.fn(),
  updateTab: vi.fn(),
  fileList: [],
  activeFileId: "file-1",
}));

vi.mock("@/ts/useStore", () => ({
  useFilesStore: () => store,
}));

vi.mock("@/ts/useLogicFlow", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/ts/useLogicFlow")>()),
  getLogicFlowInstance: vi.fn(),
}));

vi.mock("@/ts/useSafeI18n", () => ({
  useSafeI18n: (messages?: Record<string, string>) => ({
    t: (key: keyof typeof zh) => messages?.[key] || zh[key] || key,
  }),
}));

const DialogStub = defineComponent({
  props: { modelValue: Boolean, title: String },
  setup(props, { slots }) {
    return () =>
      props.modelValue
        ? h("section", { role: "dialog", "aria-label": props.title }, [
            slots.header?.({ titleId: "dialog-title" }),
            slots.default?.(),
            slots.footer?.(),
          ])
        : null;
  },
});

function mountToolbar(isEmbed = false) {
  const wrapper = mount(Toolbar, {
    props: { isEmbed },
    global: {
      stubs: {
        ElButton: { template: "<button type='button'><slot /></button>" },
        ElDropdown: { template: '<div><slot /><slot name="dropdown" /></div>' },
        ElDropdownMenu: { template: "<div><slot /></div>" },
        ElDropdownItem: { template: "<button type='button'><slot /></button>" },
        ElDialog: DialogStub,
        ElForm: { template: "<div><slot /></div>" },
        ElFormItem: { template: "<div><slot /></div>" },
        ElInput: true,
        ElRadioGroup: true,
        ElRadioButton: true,
        ElSwitch: true,
        EditorSettings: true,
        TeamTemplatePreview: true,
      },
    },
  });
  onTestFinished(() => wrapper.unmount());
  return wrapper;
}

function button(
  wrapper: Pick<ReturnType<typeof mountToolbar>, "findAll">,
  label: string | RegExp,
) {
  const match = wrapper
    .findAll("button")
    .find((item) =>
      typeof label === "string"
        ? item.text() === label
        : label.test(item.text()),
    );
  if (!match) throw new Error(`Toolbar button "${label}" was not available`);
  return match;
}

function captureFilePickers() {
  const acceptedTypes: string[] = [];
  vi.spyOn(HTMLInputElement.prototype, "click").mockImplementation(function (
    this: HTMLInputElement,
  ) {
    acceptedTypes.push(this.accept);
  });
  return acceptedTypes;
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  vi.mocked(getLogicFlowInstance).mockReset();
  store.getTab.mockReset();
  store.updateTab.mockReset();
});

it("opens the JSON file picker directly from the standalone file menu", async () => {
  const toolbar = mountToolbar();
  const acceptedTypes = captureFilePickers();

  await button(toolbar, "导入工作区 JSON").trigger("click");

  expect(acceptedTypes).toEqual([".json"]);
  expect(toolbar.find('[role="dialog"][aria-label="导入数据"]').exists()).toBe(
    false,
  );
});

it("opens the matching import mode from each embedded entry point", async () => {
  const toolbar = mountToolbar(true);
  const acceptedTypes = captureFilePickers();
  const importDialog = '[role="dialog"][aria-label="导入数据"]';

  await button(toolbar, "阵容码出图").trigger("click");
  expect(toolbar.get(importDialog).text()).toContain("阵容码出图");
  await button(toolbar, "选择二维码图片").trigger("click");
  await button(toolbar, "取消").trigger("click");
  expect(toolbar.find(importDialog).exists()).toBe(false);

  await button(toolbar, "导入").trigger("click");
  expect(toolbar.get(importDialog).text()).toContain("导入数据");
  await button(toolbar, "选择 JSON 文件").trigger("click");

  expect(acceptedTypes).toEqual(["image/*", ".json"]);
});

it("passes the chosen template from the manager to the standalone editor", async () => {
  const toolbar = mountToolbar();
  await button(toolbar, "阵容模板").trigger("click");

  const manager = toolbar.get('[role="dialog"][aria-label="阵容模板"]');
  await button(manager, /^花见春笺/).trigger("click");
  await button(manager, "用此模板出图").trigger("click");

  expect(toolbar.emitted("use-template")).toEqual([
    [expect.objectContaining({ id: "builtin-sakura", name: "花见春笺" })],
  ]);
  expect(toolbar.find('[role="dialog"][aria-label="导入数据"]').exists()).toBe(
    false,
  );
});

it("applies the chosen theme to the current canvas and restores the updated graph", async () => {
  vi.useFakeTimers();
  const asset = {
    id: "asset-1",
    type: "assetSelector",
    x: 120,
    y: 80,
    width: 180,
    height: 180,
    properties: {
      assetLibrary: "shikigami",
      selectedAsset: { name: "茨木童子", library: "shikigami" },
    },
  };
  const render = vi.fn();
  vi.mocked(getLogicFlowInstance).mockReturnValue({
    graphModel: { nodes: [asset] },
    getNodeModelById: () => asset,
    setProperties: (_id: string, properties: typeof asset.properties) => {
      asset.properties = properties;
    },
    clearData: vi.fn(),
    render,
  } as never);

  const current = {
    graphRawData: { nodes: [structuredClone(asset)], edges: [] },
  };
  store.getTab.mockImplementation((id: string) =>
    id === store.activeFileId ? current : undefined,
  );
  store.updateTab.mockImplementation((id: string) => {
    if (id === store.activeFileId) {
      current.graphRawData.nodes = [structuredClone(asset)];
    }
  });

  const toolbar = mountToolbar();
  await button(toolbar, "设置").trigger("click");
  const theme = cloneNodeCreateSizeConfig(DEFAULT_NODE_CREATE_SIZE_CONFIG);
  theme.assetThemeByLibrary.shikigami.name.show = false;
  theme.assetSelectorByLibrary.shikigami.width = 240;

  toolbar.getComponent(EditorSettings).vm.$emit("apply", theme);
  vi.runAllTimers();

  expect(current.graphRawData.nodes[0].width).toBe(240);
  expect(render).toHaveBeenCalledWith(current.graphRawData);
});
