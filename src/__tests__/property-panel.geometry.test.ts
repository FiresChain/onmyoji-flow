import LogicFlow, { EventType } from "@logicflow/core";
import { register } from "@logicflow/vue-node-registry";
import { mount } from "@vue/test-utils";
import { nextTick } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ComponentsPanel from "@/components/flow/ComponentsPanel.vue";
import PropertyPanel from "@/components/flow/PropertyPanel.vue";
import TextNodeModel from "@/components/flow/nodes/common/TextNodeModel";
import TextPanel from "@/components/flow/panels/TextPanel.vue";
import { applyLongTextGeometry } from "@/utils/longSectionCanvas";
import { normalizeGraphRawDataSchema } from "@/utils/graphSchema";
import type { GraphNode } from "@/ts/schema";
import {
  destroyLogicFlowInstance,
  setLogicFlowInstance,
} from "@/ts/useLogicFlow";

vi.mock("@/configs/assetCatalog", () => ({ getAssetDataSource: () => [] }));
vi.mock("@/ts/useSafeI18n", () => ({
  useSafeI18n: () => ({ t: (key: string) => key }),
}));

const bound = { kind: "text", field: "teamName" } as const;
const nodes = [
  {
    id: "name",
    type: "textNode",
    x: 150,
    y: 160,
    properties: {
      width: 200,
      height: 50,
      text: { content: "原阵容", rich: false },
      templateBinding: bound,
      style: { width: 200, height: 50, fill: "transparent" },
    },
  },
  {
    id: "oval",
    type: "ellipse",
    x: 420,
    y: 210,
    properties: { rx: 60, ry: 40 },
  },
  {
    id: "picture",
    type: "imageNode",
    x: 260,
    y: 390,
    properties: { width: 180, height: 120 },
  },
  {
    id: "label",
    type: "textNode",
    x: 550,
    y: 410,
    properties: { meta: { assetNameOwnerId: "portrait" } },
  },
];

describe("PropertyPanel node geometry", () => {
  let lf: LogicFlow;
  let container: HTMLDivElement;
  let wrapper: ReturnType<typeof mount>;

  function selectNode(id: string) {
    return lf.getNodeModelById(id)!.getData() as GraphNode;
  }

  function input(label: string) {
    return wrapper.get<HTMLInputElement>(`input[aria-label="${label}"]`);
  }

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    lf = new LogicFlow({ container, width: 800, height: 600 });
    const component = { template: "<div />" };
    register({ type: "textNode", component, model: TextNodeModel }, lf);
    register({ type: "imageNode", component }, lf);
    lf.render({
      nodes: structuredClone(nodes),
      edges: [
        {
          id: "connector",
          type: "line",
          sourceNodeId: "name",
          targetNodeId: "oval",
          sourceAnchorId: "name_1",
          targetAnchorId: "oval_3",
        },
      ],
    });
    setLogicFlowInstance(lf);
    wrapper = mount(PropertyPanel, {
      props: { node: selectNode("name"), previewTeamTemplate: vi.fn() },
      global: {
        stubs: {
          ElTabs: { template: "<div><slot /></div>" },
          ElTabPane: { template: "<div><slot /></div>" },
          ElInput: true,
          ElSelect: true,
          ElOption: true,
          QuillEditor: { template: '<div contenteditable="true" />' },
          ElIcon: { template: "<span><slot /></span>" },
          StylePanel: true,
        },
      },
    });
  });

  afterEach(() => {
    wrapper?.unmount();
    destroyLogicFlowInstance();
    container?.remove();
  });

  it("keeps the regular components and text controls when authoring is off", () => {
    const components = mount(ComponentsPanel, {
      props: { previewTeamTemplate: vi.fn() },
    });
    try {
      expect(components.find("[aria-label][title]").exists()).toBe(true);
      expect(components.text()).not.toContain("阵容字段");
      expect(wrapper.findComponent(TextPanel).exists()).toBe(true);
      expect(wrapper.text()).not.toContain("试套");
    } finally {
      components.unmount();
    }
  });

  it("绑定文字只读，切到其他图层不继承只读状态", async () => {
    await wrapper.setProps({ binding: { id: "name" } });
    expect(wrapper.get('[role="textbox"][aria-readonly="true"]').text()).toBe(
      "原阵容",
    );
    expect(wrapper.find('[contenteditable="true"]').exists()).toBe(false);
    expect(input("中心 X").element.disabled).toBe(false);
    await wrapper.setProps({ node: selectNode("label") });
    expect(wrapper.find('[aria-readonly="true"]').exists()).toBe(false);
    expect(wrapper.find('[contenteditable="true"]').exists()).toBe(true);
  });

  it("正文增高时连线跟随底边锚点，另一端保持不动", () => {
    const model = lf.getNodeModelById("name")!;
    const edge = lf.addEdge({
      id: "to-foot",
      type: "line",
      sourceNodeId: "name",
      sourceAnchorId: "name_2",
      targetNodeId: "picture",
      targetAnchorId: "picture_0",
    });
    const point = () =>
      model.anchors.find((a: { id: string }) => a.id === "name_2");
    const end = { ...edge.endPoint };
    const start = { ...edge.startPoint };
    const live = normalizeGraphRawDataSchema(lf.getGraphRawData());
    const next = structuredClone(live);
    const text = next.nodes.find((n) => n.id === "name")!;
    text.properties.style.height += 100;
    text.y! += 50;
    applyLongTextGeometry(lf, live, next);
    expect(edge.startPoint.y).toBe(point().y);
    expect(edge.startPoint.y).toBe(start.y + 100);
    expect(edge.endPoint).toMatchObject(end);
  });

  it("moves the node center, resizes one axis, and refreshes live coordinates after drag and undo", async () => {
    await input("中心 X").setValue("-12.5");
    expect(selectNode("name")).toMatchObject({ x: -12.5, y: 160 });
    expect(selectNode("oval")).toMatchObject({ x: 420, y: 210 });
    await vi.waitFor(() => expect(lf.history.undoAble()).toBe(true));

    const recorded = vi.fn();
    lf.on(EventType.HISTORY_CHANGE, recorded);
    await input("nodeSize.width").setValue("258");
    expect(selectNode("name")).toMatchObject({
      x: -12.5,
      y: 160,
      properties: {
        width: 258,
        height: 50,
        templateBinding: bound,
        style: { width: 258, height: 50, fill: "transparent" },
      },
    });
    const edge = () => lf.getGraphRawData().edges[0];
    expect(edge().startPoint).toEqual({ x: 116.5, y: 160 });
    await vi.waitFor(() => expect(recorded).toHaveBeenCalled());
    lf.off(EventType.HISTORY_CHANGE, recorded);

    lf.undo();
    await vi.waitFor(() =>
      expect(input("nodeSize.width").element.value).toBe("200"),
    );
    lf.redo();
    await vi.waitFor(() =>
      expect(input("nodeSize.width").element.value).toBe("258"),
    );

    lf.graphModel.moveNodes(["name"], 24, 6);
    lf.emit(EventType.NODE_DRAG, { data: selectNode("name") });
    await nextTick();
    expect(input("中心 X").element.value).toBe("11.5");
    expect(input("中心 Y").element.value).toBe("166");
  });

  it("edits ellipse diameters and respects current selection and lock state", async () => {
    await wrapper.setProps({ node: selectNode("oval") });
    expect(input("nodeSize.width").element.value).toBe("120");
    await input("nodeSize.height").setValue("99");
    expect(selectNode("oval")).toMatchObject({
      x: 420,
      y: 210,
      properties: { rx: 60, ry: 49.5, width: 120, height: 99 },
    });
    expect(selectNode("name").properties).toMatchObject({ width: 200 });
    await input("nodeSize.width").setValue("0");
    expect(input("nodeSize.width").element.value).toBe("120");

    lf.setProperties("oval", { meta: { locked: true } });
    await nextTick();
    expect(input("中心 X").element.disabled).toBe(true);
    expect(input("nodeSize.height").element.disabled).toBe(true);

    await wrapper.setProps({ node: selectNode("label") });
    expect(wrapper.find('input[aria-label="中心 X"]').exists()).toBe(false);
    expect(input("nodeSize.width").element.disabled).toBe(false);

    await wrapper.setProps({ node: selectNode("picture") });
    expect(wrapper.findAll('input[aria-label="nodeSize.width"]')).toHaveLength(
      1,
    );
    expect(input("nodeSize.width").element.value).toBe("180");
  });
});
