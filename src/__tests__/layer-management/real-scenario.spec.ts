import { afterEach, describe, expect, it, vi } from "vitest";
import { enableAutoUnmount, mount } from "@vue/test-utils";
import { createPinia, disposePinia } from "pinia";
import { ref, shallowRef } from "vue";
import FlowEditor from "@/components/flow/FlowEditor.vue";
import { useFlowLayerCommands } from "@/components/flow/composables/useFlowLayerCommands";
import { getLogicFlowInstance } from "@/ts/useLogicFlow";
import { useFilesStore } from "@/ts/useStore";

enableAutoUnmount(afterEach);

describe("画布图层", () => {
  it("同层新节点可按选择或指定目标调序，工作区保留调整后的层级", async () => {
    const pinia = createPinia();
    const store = useFilesStore(pinia);
    await store.initializeWithPrompt();
    const onChange = vi.fn();
    mount(FlowEditor, {
      attachTo: document.body,
      props: { showPropertyPanel: false, onGraphDataChange: onChange },
      global: { plugins: [pinia] },
    });
    try {
      const lf = getLogicFlowInstance()!;
      const first = lf.addNode({ type: "rect", x: 100, y: 100 });
      const middle = lf.addNode({ type: "ellipse", x: 100, y: 100 });
      const last = lf.addNode({ type: "diamond", x: 100, y: 100 });
      expect(onChange).toHaveBeenLastCalledWith(
        expect.objectContaining({
          nodes: expect.arrayContaining([
            expect.objectContaining({ id: last.id }),
          ]),
        }),
      );
      expect([first.zIndex, middle.zIndex, last.zIndex]).toEqual([
        1000, 1000, 1000,
      ]);

      const commands = useFlowLayerCommands({
        lf: shallowRef(lf),
        selectedNode: ref({ id: first.id }),
      });
      commands.bringToFront();
      expect(first.zIndex).toBeGreaterThan(middle.zIndex);
      commands.sendToBack(last.id);
      expect(last.zIndex).toBeLessThan(middle.zIndex);
      commands.sendToBack(last.id);
      expect(last.zIndex).toBeLessThan(middle.zIndex);

      store.updateTab();
      expect(store.getTab()?.graphRawData).toMatchObject({
        nodes: expect.arrayContaining(
          [first, middle, last].map(({ id, zIndex }) =>
            expect.objectContaining({ id, zIndex }),
          ),
        ),
      });
    } finally {
      disposePinia(pinia);
    }
  });

  it("上移和下移只改变目标节点一个层级", () => {
    mount(FlowEditor, {
      attachTo: document.body,
      props: { showPropertyPanel: false },
    });
    const lf = getLogicFlowInstance()!;
    const target = lf.addNode({ type: "rect", x: 100, y: 100 });
    const other = lf.addNode({ type: "rect", x: 100, y: 100 });
    const original = target.zIndex;
    const commands = useFlowLayerCommands({
      lf: shallowRef(lf),
      selectedNode: ref({ id: target.id }),
    });
    commands.bringForward();
    expect(target.zIndex).toBe(original + 1);
    commands.sendBackward();
    expect(target.zIndex).toBe(original);
    expect(other.zIndex).toBe(original);
  });
});
