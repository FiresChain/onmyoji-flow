import { afterEach, describe, expect, it, vi } from "vitest";
import { mount } from "@vue/test-utils";
import { nextTick } from "vue";
import PropertyPanel from "@/components/flow/PropertyPanel.vue";
import StylePanel from "@/components/flow/panels/StylePanel.vue";
import { getLogicFlowInstance } from "@/ts/useLogicFlow";
import type { GraphNode, NodeProperties } from "@/ts/schema";

vi.mock("@/utils/templateAuthoring", () => ({
  templateAuthoringEnabled: true,
}));

vi.mock("@/ts/useLogicFlow", () => ({
  useLogicFlowScope: vi.fn(() => Symbol("property-panel-scope")),
  getLogicFlowInstance: vi.fn(() => ({
    setProperties: vi.fn(),
  })),
}));

vi.mock("@/ts/useSafeI18n", () => ({
  useSafeI18n: vi.fn(() => ({
    t: (key: string) => key,
  })),
}));

function mountPanel(node: GraphNode | null = null) {
  return mount(PropertyPanel, {
    props: {
      node,
      height: "100%",
    },
    global: {
      stubs: {
        AssetSelectorPanel: true,
        StylePanel: true,
        TextPanel: true,
        ElTabs: {
          template: "<div><slot /></div>",
        },
        ElTabPane: {
          template: "<div><slot /></div>",
        },
        ElSelect: {
          template: "<div><slot /></div>",
        },
        ElOption: {
          template: "<div />",
        },
      },
    },
  });
}

describe("PropertyPanel resize", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.style.cursor = "";
    document.body.style.userSelect = "";
  });

  it("expands width when dragging the left resize handle outward", async () => {
    const wrapper = mountPanel();

    await wrapper.find(".resize-handle").trigger("mousedown", {
      button: 0,
      clientX: 300,
    });
    window.dispatchEvent(
      new MouseEvent("mousemove", {
        bubbles: true,
        clientX: 240,
      }),
    );
    await nextTick();

    expect(wrapper.find(".property-panel").attributes("style")).toContain(
      "width: 340px;",
    );

    window.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
  });

  it("clamps width within the configured bounds", async () => {
    const wrapper = mountPanel();

    await wrapper.find(".resize-handle").trigger("mousedown", {
      button: 0,
      clientX: 300,
    });
    window.dispatchEvent(
      new MouseEvent("mousemove", {
        bubbles: true,
        clientX: 600,
      }),
    );
    await nextTick();

    expect(wrapper.find(".property-panel").attributes("style")).toContain(
      "width: 240px;",
    );

    window.dispatchEvent(
      new MouseEvent("mousemove", {
        bubbles: true,
        clientX: -200,
      }),
    );
    await nextTick();

    expect(wrapper.find(".property-panel").attributes("style")).toContain(
      "width: 460px;",
    );

    window.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
  });
});

function mockCanvas(nodes: GraphNode[]) {
  const models = nodes.map((node) => ({
    ...node,
    getProperties() {
      return this.properties;
    },
  }));
  const getNodeModelById = (id: string) =>
    models.find((node) => node.id === id);
  const setProperties = vi.fn((id: string, next: Partial<NodeProperties>) => {
    Object.assign(getNodeModelById(id)!.properties, next);
  });
  const deleteProperty = vi.fn((id: string, key: keyof NodeProperties) => {
    delete getNodeModelById(id)!.properties[key];
  });
  vi.mocked(getLogicFlowInstance).mockReturnValue({
    graphModel: { nodes: models },
    getNodeModelById,
    setProperties,
    deleteProperty,
  } as unknown as NonNullable<ReturnType<typeof getLogicFlowInstance>>);
  return { setProperties };
}

describe("PropertyPanel team fields", () => {
  const style = { width: 100, height: 28 };

  it("binds a native text node, accepts multiline affixes and preserves its text when fixed", async () => {
    const node: GraphNode = {
      id: "note",
      type: "textNode",
      properties: { style, text: { content: "作者示例", rich: false } },
    };
    mockCanvas([node]);
    const wrapper = mountPanel(node);
    try {
      const editor = wrapper.get("details.team-field-binding");
      expect(editor.element.hasAttribute("open")).toBe(false);
      const selects = () => editor.findAll("select");
      await selects()[0].setValue("6");
      await wrapper.setProps({ node: { ...node } });
      expect(selects()[0].element.value).toBe("6");
      await selects()[1].setValue("speed");
      await wrapper.setProps({
        node: { ...node, properties: { ...node.properties } },
      });
      expect(editor.get("summary").text()).toContain("式神 6 · 个人速度");
      expect(node.properties.templateBinding).toEqual({
        kind: "display",
        field: "speed",
        slot: 6,
      });
      expect(node.properties.templateScope).toEqual({
        kind: "member",
        slot: 6,
      });
      expect(editor.get("style-panel-stub").attributes("controls")).toBe(
        "text",
      );
      expect(
        editor.get("details.field-affix-text").attributes("open"),
      ).toBeUndefined();
      await selects()[2].setValue("exact");
      await wrapper.setProps({
        node: { ...node, properties: { ...node.properties } },
      });
      await editor.get("textarea").setValue("配速\n" + "速".repeat(24));
      expect(node.properties.templateBinding).toEqual({
        kind: "display",
        field: "speed",
        slot: 6,
        format: "exact",
        prefix: "配速\n" + "速".repeat(21),
      });
      const refreshNode = () =>
        wrapper.setProps({
          node: { ...node, properties: { ...node.properties } },
        });
      await refreshNode();
      const emptyField = editor.get("details.field-empty-text");
      expect(emptyField.attributes("open")).toBeUndefined();
      expect(emptyField.get("summary").text()).toBe("缺值时显示");
      const emptyText = "默认\n" + "🌙".repeat(117);
      await emptyField.get("textarea").setValue(emptyText + "超出部分");
      await refreshNode();
      expect(emptyField.get("summary").text()).toContain("已设置");
      expect(node.properties.templateBinding).toMatchObject({ emptyText });
      await selects()[2].setValue("suggested");
      expect(node.properties.templateBinding).toEqual({
        kind: "display",
        field: "speed",
        slot: 6,
        format: "suggested",
        prefix: "配速\n" + "速".repeat(21),
        emptyText,
      });
      await selects()[1].setValue("__fixed__");
      expect(node.properties.templateBinding).toEqual({ kind: "fixed" });
      expect(node.properties.templateScope).toBeUndefined();
      expect(node.properties.text?.content).toBe("作者示例");
    } finally {
      wrapper.unmount();
    }
  });

  it("edits fallback text on a supported team field and keeps a legacy guide binding", async () => {
    const node: GraphNode = {
      id: "note",
      type: "textNode",
      properties: {
        style,
        templateBinding: { kind: "text", field: "teamDescription" },
      },
    };
    const guide: GraphNode = {
      id: "guide",
      type: "textNode",
      properties: {
        style,
        templateBinding: { kind: "guide", field: "summary" },
      },
    };
    mockCanvas([node, guide]);
    const wrapper = mountPanel(node);
    try {
      const fallback = wrapper.get('textarea[aria-label="缺值文案"]');
      const refreshNode = () =>
        wrapper.setProps({
          node: { ...node, properties: { ...node.properties } },
        });
      const emptyText = "暂无说明\n<待补充>";
      await fallback.setValue(emptyText);
      await refreshNode();
      expect(node.properties.templateBinding).toEqual({
        kind: "text",
        field: "teamDescription",
        emptyText,
      });
      await fallback.setValue(" \n ");
      expect(node.properties.templateBinding).toEqual({
        kind: "text",
        field: "teamDescription",
      });
      await wrapper.setProps({ node: guide });
      expect(wrapper.find(".field-empty-text").exists()).toBe(false);
      expect(
        wrapper.find(".team-field-binding style-panel-stub").exists(),
      ).toBe(false);
      expect(guide.properties.templateBinding).toEqual({
        kind: "guide",
        field: "summary",
      });
    } finally {
      wrapper.unmount();
    }
  });

  it("blocks occupied resource slots and keeps the original linked label", async () => {
    const assigned: GraphNode = {
      id: "used",
      type: "assetSelector",
      properties: {
        style,
        assetLibrary: "shikigami",
        templateBinding: { kind: "asset", slot: 1, role: "main", index: 0 },
      },
    };
    const portrait: GraphNode = {
      id: "portrait",
      type: "assetSelector",
      properties: {
        style,
        assetLibrary: "shikigami",
        assetName: { visible: true, labelNodeId: "label" },
      },
    };
    const label: GraphNode = {
      id: "label",
      type: "textNode",
      properties: {
        style,
        text: { content: "天照" },
        meta: { assetNameOwnerId: portrait.id },
      },
    };
    const canvas = mockCanvas([assigned, portrait, label]);
    const wrapper = mountPanel(portrait);
    try {
      const editor = wrapper.get("details.team-field-binding");
      const field = editor.get('select[aria-label="绑定字段"]');
      expect(field.get('option[value="main"]').element).toHaveProperty(
        "disabled",
        true,
      );
      await field.setValue("main");
      expect(canvas.setProperties).not.toHaveBeenCalled();
      await editor.get("select").setValue("2");
      expect(field.get('option[value="main"]').element).toHaveProperty(
        "disabled",
        false,
      );
      await field.setValue("main");
      expect(portrait.properties.templateBinding).toMatchObject({ slot: 2 });
      expect(label.properties.templateBinding).toEqual({
        kind: "assetName",
        ownerId: portrait.id,
      });
      expect(label.properties.text?.content).toBe("天照");

      await wrapper.setProps({ node: label });
      expect(wrapper.get("details.team-field-binding").text()).toContain(
        "关联资产名称",
      );
      expect(wrapper.find('select[aria-label="绑定字段"]').exists()).toBe(
        false,
      );
      expect(wrapper.find(".field-empty-text").exists()).toBe(false);
      expect(portrait.properties.assetName?.labelNodeId).toBe(label.id);
    } finally {
      wrapper.unmount();
    }
  });

  it("applies Chinese affixes at the end of composition before leaving the field", async () => {
    const node: GraphNode = {
      id: "pace",
      type: "textNode",
      properties: {
        style,
        templateBinding: { kind: "display", field: "speed", slot: 1 },
      },
    };
    mockCanvas([node]);
    const wrapper = mountPanel(node);
    try {
      const input = wrapper.get<HTMLTextAreaElement>(
        'textarea[aria-label="前缀"]',
      );
      input.element.value = "peisu";
      input.element.dispatchEvent(
        new InputEvent("input", { isComposing: true }),
      );
      expect(node.properties.templateBinding).not.toHaveProperty("prefix");
      input.element.value = "配速 ";
      await input.trigger("compositionend");
      expect(node.properties.templateBinding).toHaveProperty("prefix", "配速 ");
    } finally {
      wrapper.unmount();
    }
  });
});

it("updates the canvas font size during input using the current node style", async () => {
  const selected: GraphNode = {
    id: "pace",
    type: "textNode",
    properties: {
      style: { width: 100, height: 28, textStyle: { fontSize: 20 } },
    },
  };
  const latest: GraphNode = {
    ...selected,
    properties: {
      style: {
        width: 100,
        height: 28,
        textStyle: { fontSize: 20, color: "#315edb", align: "center" },
      },
      templateBinding: { kind: "display", field: "speed", slot: 1 },
    },
  };
  mockCanvas([latest]);
  const wrapper = mount(StylePanel, {
    props: { node: selected, controls: "text" },
    global: {
      stubs: {
        ElInputNumber: {
          props: ["modelValue"],
          emits: ["input"],
          template:
            '<input type="number" :value="modelValue" @input="$emit(\'input\', Number($event.target.value))" />',
        },
        ElColorPicker: true,
        ElSelect: true,
        ElOption: true,
      },
    },
  });
  try {
    await wrapper
      .get('input[aria-label="flow.style.fontSizeColor"]')
      .setValue("28");
    expect(latest.properties.style.textStyle).toMatchObject({
      fontSize: 28,
      color: "#315edb",
      align: "center",
    });
    expect(latest.properties.templateBinding).toEqual({
      kind: "display",
      field: "speed",
      slot: 1,
    });
  } finally {
    wrapper.unmount();
  }
});
