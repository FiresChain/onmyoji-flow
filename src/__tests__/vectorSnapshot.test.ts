import { mount } from "@vue/test-utils";
import { nextTick } from "vue";
import { it, expect, vi } from "vitest";
import { EventType } from "@logicflow/core";
import VectorNode from "@/components/flow/nodes/common/VectorNode.vue";

it("矢量装饰在首帧前可供截图，同 ID 重绘后同步更新图案和尺寸", async () => {
  const events = new Map<string, () => void>();
  const node = (width: number, color: string) => ({
    id: "frame",
    width,
    height: 48,
    properties: {
      vector: {
        kind: "rect",
        fill: color,
        tileWidth: width,
        tileHeight: 48,
        stroke: "none",
      },
    },
  });
  let current = node(220, "#ae4022");
  const graph = {
    getNodeModelById: () => current,
    eventCenter: {
      on: (key: string, fn: () => void) => events.set(key, fn),
      off: (key: string) => events.delete(key),
    },
  };
  // The snapshot can start as soon as Vue has flushed the mounted nodes.
  vi.stubGlobal(
    "requestAnimationFrame",
    vi.fn(() => 1),
  );
  const wrapper = mount(VectorNode, {
    global: { provide: { getNode: () => current, getGraph: () => graph } },
  });
  try {
    await nextTick();
    expect(wrapper.get("pattern rect").attributes("fill")).toBe("#ae4022");
    expect(wrapper.get("svg").attributes("width")).toBe("220");
    current = node(340, "#334455");
    events.get(EventType.GRAPH_RENDERED)?.();
    await nextTick();
    expect(wrapper.get("pattern rect").attributes("fill")).toBe("#334455");
    expect(wrapper.get("svg").attributes("width")).toBe("340");
  } finally {
    wrapper.unmount();
    vi.unstubAllGlobals();
  }
});
