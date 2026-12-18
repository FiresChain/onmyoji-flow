import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import LogicFlow from "@logicflow/core";
import { register } from "@logicflow/vue-node-registry";
import ComponentsPanel from "@/components/flow/ComponentsPanel.vue";
import TemplateFieldShelf from "@/components/flow/TemplateFieldShelf.vue";
import TextNodeModel from "@/components/flow/nodes/common/TextNodeModel";
import {
  destroyLogicFlowInstance,
  setLogicFlowInstance,
} from "@/ts/useLogicFlow";

vi.mock("@/configs/assetCatalog", () => ({
  getAssetDataSource: () => [],
}));

vi.mock("@/utils/templateAuthoring", () => ({
  templateAuthoringEnabled: true,
}));

describe("阵容字段组件库", () => {
  let container: HTMLDivElement;
  let lf: LogicFlow;
  let wrapper: VueWrapper;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    lf = new LogicFlow({ container, width: 800, height: 600 });
    vi.spyOn(lf.container, "getBoundingClientRect").mockReturnValue(
      new DOMRect(240, 50, 800, 600),
    );
    const component = { template: "<div />" };
    register({ type: "textNode", component, model: TextNodeModel }, lf);
    register({ type: "imageNode", component }, lf);
    register({ type: "assetSelector", component }, lf);
    lf.render({ nodes: [], edges: [] });
    setLogicFlowInstance(lf);
    wrapper = mount(ComponentsPanel);
  });

  afterEach(() => {
    wrapper?.unmount();
    lf.dnd.stopDrag();
    destroyLogicFlowInstance();
    container.remove();
  });

  function clickButton(label: string) {
    const button = wrapper
      .findAll("button")
      .find((entry) => entry.text() === label);
    expect(button).toBeDefined();
    return button!.trigger("click");
  }

  it("keeps the default components and places a bound field using the actual canvas drop", async () => {
    expect(wrapper.find(".component-item").exists()).toBe(true);
    expect(wrapper.find(".template-field-shelf").exists()).toBe(false);
    await clickButton("阵容字段");
    await clickButton("阴阳师");
    lf.translate(40, 20);
    await wrapper.get('[aria-label="添加技能图标 1"]').trigger("mousedown");
    const onDrop = vi.fn();
    lf.on("node:dnd-add", onDrop);
    lf.dnd.onDrop(new MouseEvent("mouseup", { clientX: 590, clientY: 270 }));
    expect(onDrop).toHaveBeenCalledTimes(1);
    expect(lf.getGraphRawData().nodes).toMatchObject([
      {
        type: "assetSelector",
        x: 310,
        y: 200,
        properties: {
          assetLibrary: "onmyojiSkill",
          templateBinding: { kind: "asset", slot: 0, role: "skill", index: 0 },
          selectedAsset: null,
          style: { width: 48, height: 48, radius: 48 },
        },
      },
    ]);
    await flushPromises();
    expect(wrapper.find('[aria-label="定位技能图标 1"]').exists()).toBe(true);
  });

  it("adds distinct bound member nodes, avoids resource conflicts, and can undo a combination", async () => {
    await clickButton("阵容字段");
    await clickButton("式神 1");
    await clickButton("插入成员组合");
    const nodes = lf.getGraphRawData().nodes;
    expect(nodes.map((node) => node.properties?.templateBinding)).toEqual([
      { kind: "asset", slot: 1, role: "main", index: 0 },
      { kind: "display", slot: 1, field: "name" },
      { kind: "asset", slot: 1, role: "yuhun", index: 0 },
      { kind: "asset", slot: 1, role: "yuhun", index: 1 },
      { kind: "display", slot: 1, field: "sets" },
      { kind: "display", slot: 1, field: "mainStats" },
    ]);
    expect(nodes[2].x).toBeLessThan(nodes[3].x);
    expect(nodes[2].y).toBe(nodes[3].y);
    expect(nodes[0].y).toBeLessThan(nodes[1].y);
    expect(nodes[2].properties?.assetName.visible).toBe(false);
    await clickButton("插入成员组合");
    await wrapper.get('[aria-label="添加头像"]').trigger("click");
    expect(lf.getGraphRawData().nodes).toHaveLength(6);
    await vi.waitFor(() => expect(lf.history.undoAble()).toBe(true));
    await clickButton("式神 2");
    await clickButton("插入成员组合");
    const both = lf.getGraphRawData().nodes;
    expect(both).toHaveLength(12);
    expect(both[6].x).not.toBe(both[0].x);
    await vi.waitFor(() => expect(lf.history.undos).toHaveLength(3));
    lf.undo();
    expect(lf.getGraphRawData().nodes).toHaveLength(6);
  });

  it("adds a QR image binding without sample image data", async () => {
    await clickButton("阵容字段");
    await wrapper.get('[aria-label="添加阵容二维码"]').trigger("click");
    expect(lf.getGraphRawData().nodes).toMatchObject([
      {
        type: "imageNode",
        x: 400,
        y: 300,
        properties: {
          templateBinding: { kind: "teamQr" },
          image: { url: "", fit: "contain" },
          style: { width: 220, height: 220 },
        },
      },
    ]);
  });

  it("locates and cycles through placed copies without inserting another node", async () => {
    await clickButton("阵容字段");
    const button = wrapper.get('[aria-label="添加配速链"]');
    await button.trigger("click");
    await button.trigger("click");
    await flushPromises();
    const nodes = lf.getGraphRawData().nodes;
    expect(nodes).toHaveLength(2);
    const locate = wrapper.get('[aria-label="定位配速链"]');
    expect(locate.attributes("title")).toBe("已放置 2 个");
    const focusOn = vi.spyOn(lf, "focusOn");
    for (const node of [nodes[0], nodes[1], nodes[0]]) {
      await locate.trigger("click");
      expect(focusOn).toHaveBeenLastCalledWith(node.id);
      expect(lf.getSelectElements(true).nodes.map(({ id }) => id)).toEqual([
        node.id,
      ]);
    }
    expect(lf.getGraphRawData().nodes).toHaveLength(2);
    expect(wrapper.getComponent(TemplateFieldShelf).emitted("located")).toEqual(
      [nodes[0], nodes[1], nodes[0], nodes[1], nodes[0]].map(({ id }) => [id]),
    );
  });

  it("tracks rebindings, deletions, history, and replacement graphs", async () => {
    await clickButton("阵容字段");
    await clickButton("式神 1");
    const located = () => wrapper.find('[aria-label="定位个人速度"]').exists();
    await wrapper.get('[aria-label="添加个人速度"]').trigger("click");
    await flushPromises();
    expect(located()).toBe(true);
    const firstGraph = lf.getGraphRawData();
    const id = firstGraph.nodes[0].id!;
    await vi.waitFor(() => expect(lf.history.undos).toHaveLength(2));

    lf.setProperties(id, {
      templateBinding: { kind: "display", field: "speed", slot: 2 },
    });
    await flushPromises();
    expect(located()).toBe(false);
    await clickButton("式神 2");
    expect(located()).toBe(true);
    await vi.waitFor(() => expect(lf.history.undos).toHaveLength(3));

    lf.deleteNode(id);
    await flushPromises();
    expect(located()).toBe(false);
    await vi.waitFor(() => expect(lf.history.undos).toHaveLength(4));
    lf.undo();
    await vi.waitFor(() => expect(located()).toBe(true));
    lf.redo();
    await vi.waitFor(() => expect(located()).toBe(false));

    lf.render(firstGraph);
    await flushPromises();
    expect(located()).toBe(false);
    await clickButton("式神 1");
    expect(located()).toBe(true);
    lf.render({ nodes: [], edges: [] });
    await flushPromises();
    expect(located()).toBe(false);
  });

  it("places several whole-team fields without covering each other or the canvas toolbar", async () => {
    container.classList.add("flow-container");
    const toolbar = document.createElement("div");
    toolbar.classList.add("flow-controls");
    vi.spyOn(toolbar, "getBoundingClientRect").mockReturnValue(
      new DOMRect(250, 60, 210, 92),
    );
    container.appendChild(toolbar);
    await clickButton("阵容字段");
    for (const field of ["阵容名称", "配速链", "全队要点", "阵容说明"]) {
      await wrapper.get(`[aria-label="添加${field}"]`).trigger("click");
    }
    const nodes = lf.graphModel.nodes;
    expect(nodes).toHaveLength(4);
    expect(nodes.map(({ width, height }) => [width, height])).toEqual([
      [320, 60],
      [390, 94],
      [390, 176],
      [390, 120],
    ]);
    const toolbarBounds = { minX: 10, maxX: 220, minY: 10, maxY: 102 };
    for (const [index, node] of nodes.entries()) {
      const bounds = node.getBounds();
      expect(bounds.minX).toBeGreaterThanOrEqual(0);
      expect(bounds.maxX).toBeLessThanOrEqual(800);
      expect(bounds.minY).toBeGreaterThanOrEqual(0);
      expect(bounds.maxY).toBeLessThanOrEqual(600);
      for (const other of [
        toolbarBounds,
        ...nodes.slice(index + 1).map((item) => item.getBounds()),
      ]) {
        expect(
          bounds.maxX <= other.minX ||
            bounds.minX >= other.maxX ||
            bounds.maxY <= other.minY ||
            bounds.minY >= other.maxY,
        ).toBe(true);
      }
    }
  });
});
