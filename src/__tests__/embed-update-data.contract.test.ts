import { afterEach, describe, expect, it, vi } from "vitest";
import { defineComponent } from "vue";
import { enableAutoUnmount, mount } from "@vue/test-utils";
import YysEditorEmbed, { type GraphData } from "@/YysEditorEmbed.vue";

vi.mock("@/configs/assetCatalog", () => ({
  DEFAULT_ASSET_BASE_URL: "https://assets.example",
  isAssetCatalogLoaded: vi.fn(() => true),
  loadAssetCatalog: vi.fn().mockResolvedValue({}),
  resolveAssetCatalogUrl: vi.fn(
    () => "https://assets.example/assets/catalog.json",
  ),
}));

const Editor = defineComponent({
  name: "FlowEditor",
  props: {
    showPropertyPanel: Boolean,
    configSnapGridEnabled: Boolean,
    configSnaplineEnabled: Boolean,
    configKeyboardEnabled: Boolean,
  },
  emits: ["graph-data-change"],
  setup(_, { expose }) {
    expose({ resizeCanvas: () => {} });
    return () => null;
  },
});

function mountEmbed() {
  const wrapper = mount(YysEditorEmbed, {
    props: {
      mode: "edit",
      showToolbar: false,
      showComponentPanel: false,
    },
    global: {
      stubs: {
        FlowEditor: Editor,
        Toolbar: true,
        ComponentsPanel: true,
        DialogManager: true,
      },
    },
  });
  return { wrapper, editor: wrapper.getComponent(Editor) };
}

enableAutoUnmount(afterEach);
describe("YysEditorEmbed update:data contract", () => {
  it("forwards every graph-data-change emission in edit mode without dropping events", () => {
    const payloads: GraphData[] = [
      {
        nodes: [{ id: "node-drop-path", type: "rect", x: 100, y: 120 }],
        edges: [],
      },
      {
        nodes: [
          {
            id: "text-update-path",
            type: "text",
            x: 120,
            y: 140,
            text: { value: "changed" },
          },
        ],
        edges: [],
      },
      {
        nodes: [{ id: "edge-adjust-path", type: "rect", x: 150, y: 180 }],
        edges: [
          {
            id: "edge-1",
            type: "polyline",
            sourceNodeId: "edge-adjust-path",
            targetNodeId: "edge-adjust-path",
          },
        ],
      },
    ];

    const { wrapper, editor } = mountEmbed();
    for (const payload of payloads) {
      editor.vm.$emit("graph-data-change", payload);
    }
    expect(wrapper.emitted("update:data")).toEqual(
      payloads.map((payload) => [payload]),
    );
  });

  it("updates the property panel, grid, snapline and keyboard when the host changes settings", async () => {
    const { wrapper, editor } = mountEmbed();
    for (const enabled of [false, true]) {
      await wrapper.setProps({
        showPropertyPanel: enabled,
        config: { grid: enabled, snapline: !enabled, keyboard: enabled },
      });
      expect(editor.props()).toMatchObject({
        showPropertyPanel: enabled,
        configSnapGridEnabled: enabled,
        configSnaplineEnabled: !enabled,
        configKeyboardEnabled: enabled,
      });
    }
  });
});
