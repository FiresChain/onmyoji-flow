import { afterEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import TeamTemplatePreview from "@/components/templates/TeamTemplatePreview.vue";
import type { GraphDocument } from "@/ts/schema";

type Preview = {
  render: ReturnType<typeof vi.fn<(graph: GraphDocument) => void>>;
  on: ReturnType<typeof vi.fn<(event: string, callback: Function) => void>>;
  fitView: ReturnType<typeof vi.fn>;
  resize: ReturnType<typeof vi.fn>;
  zoom: ReturnType<typeof vi.fn>;
  destroy: ReturnType<typeof vi.fn>;
};
const { previews } = vi.hoisted(() => ({ previews: [] as Preview[] }));

vi.mock("@logicflow/core", () => ({
  EventType: { NODE_CLICK: "node:click" },
  default: class {
    render = vi.fn<(graph: GraphDocument) => void>();
    on = vi.fn<(event: string, callback: Function) => void>();
    fitView = vi.fn();
    resize = vi.fn();
    zoom = vi.fn();
    focusOn = vi.fn();
    selectElementById = vi.fn();
    getNodeModelById = vi.fn();
    destroy = vi.fn();
    constructor() {
      previews.push(this);
    }
  },
}));

vi.mock("@/flowRuntime", () => ({
  registerFlowNodes: vi.fn(),
  resolveFlowPlugins: () => [],
}));

describe("team template detail preview", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    previews.length = 0;
  });

  it("opens a separate width-fitted view, zooms a scrollable live graph and closes independently", async () => {
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(
      function (this: HTMLElement) {
        return parseInt(this.style.width) || 320;
      },
    );
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockImplementation(
      function (this: HTMLElement) {
        return parseInt(this.style.height) || 480;
      },
    );
    const content = { content: "原始模板文字", rich: false };
    const graph: GraphDocument = {
      nodes: [
        {
          id: "card",
          type: "textNode",
          x: 240,
          y: 630,
          properties: {
            style: { width: 200, height: 1200, strokeWidth: 0 },
            text: content,
          },
        },
        {
          id: "hidden",
          type: "vectorNode",
          x: 10_000,
          y: 10_000,
          properties: {
            style: { width: 200, height: 200, strokeWidth: 0 },
            meta: { visible: false },
          },
        },
      ],
      edges: [],
    };
    const wrapper = mount(TeamTemplatePreview, {
      props: { graph, selectedNodeId: "card" },
      attachTo: document.body,
      global: { stubs: { ElAlert: true } },
    });
    const documentEsc = vi.fn();
    document.addEventListener("keydown", documentEsc);
    try {
      await flushPromises();
      expect(previews).toHaveLength(1);
      const [overview] = previews;
      expect(overview.fitView).toHaveBeenCalledWith(28, 28);
      overview.on.mock.calls[0][1]({ data: { id: "card" } });
      expect(wrapper.emitted("select")).toEqual([["card"]]);

      const trigger = wrapper.get(".preview-actions button");
      const dialog = wrapper.get("dialog");
      if (!dialog.element.showModal) {
        dialog.element.showModal = () => {
          dialog.element.open = true;
        };
        dialog.element.close = () => {
          dialog.element.open = false;
        };
      }
      await trigger.trigger("click");
      await flushPromises();
      expect(dialog.element.open).toBe(true);
      expect(previews).toHaveLength(2);
      const detail = previews[1];
      const rendered = detail.render.mock.calls[0][0];
      expect(rendered.nodes[0].properties.text).toEqual(content);
      expect(rendered.nodes[0].properties.text).not.toBe(content);
      expect(detail.on).not.toHaveBeenCalled();
      expect(detail.zoom).toHaveBeenLastCalledWith(1.46);
      expect(detail.resize).toHaveBeenLastCalledWith(320, 1780);

      const [fit, width] = dialog.findAll(".detail-controls button");
      await fit.trigger("click");
      expect(fit.attributes("aria-pressed")).toBe("true");
      expect(detail.resize).toHaveBeenLastCalledWith(320, 480);
      await width.trigger("click");
      const viewport = dialog.get(".detail-viewport").element;
      viewport.scrollTop = 650;
      await dialog.get('button[aria-label="放大"]').trigger("click");
      expect(detail.zoom).toHaveBeenLastCalledWith(1.825);
      expect(detail.resize).toHaveBeenLastCalledWith(393, 2218);
      expect(viewport.scrollTop).toBeGreaterThan(650);
      expect(overview.zoom).not.toHaveBeenCalled();

      const updated: GraphDocument = {
        ...graph,
        nodes: graph.nodes.map((node) =>
          node.id === "card"
            ? {
                ...node,
                properties: {
                  ...node.properties,
                  text: { content: "调整后的试套", rich: false },
                },
              }
            : node,
        ),
      };
      await wrapper.setProps({ graph: updated });
      await flushPromises();
      expect(
        detail.render.mock.lastCall?.[0].nodes[0].properties.text?.content,
      ).toBe("调整后的试套");
      expect(detail.zoom).toHaveBeenLastCalledWith(1.825);

      await dialog.get('button[aria-label="放大"]').trigger("keydown", {
        key: "Escape",
        code: "Escape",
      });
      expect(documentEsc).not.toHaveBeenCalled();
      expect(dialog.element.open).toBe(false);
      expect(document.activeElement).toBe(trigger.element);
      expect(detail.destroy).toHaveBeenCalledTimes(1);
      expect(overview.destroy).not.toHaveBeenCalled();
      expect(wrapper.emitted("select")).toEqual([["card"]]);
      expect(graph.nodes[0].properties.text).toBe(content);
    } finally {
      document.removeEventListener("keydown", documentEsc);
      wrapper.unmount();
    }
  });
});
