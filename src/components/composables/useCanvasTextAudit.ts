import type LogicFlow from "@logicflow/core";
import { EventType } from "@logicflow/core";
import { shallowRef } from "vue";
import {
  collectTextOverflows,
  type LongTextOverflow,
} from "@/utils/longSectionCanvas";

// Both the standalone workspace and embedded editors use the rendered nodes.
// Only the standalone workspace has a layout gesture that can suspend checks.
export function useCanvasTextAudit(
  instance: () => LogicFlow | null,
  paused?: () => boolean,
) {
  const overflows = shallowRef<LongTextOverflow[]>([]);
  let frame: number | undefined;
  function clear() {
    if (frame != null) cancelAnimationFrame(frame);
    frame = undefined;
    if (overflows.value.length) overflows.value = [];
  }
  function check() {
    if (frame != null || typeof requestAnimationFrame === "undefined") return;
    const lf = instance();
    if (!lf?.graphModel?.eventCenter) return;
    frame = requestAnimationFrame(() => {
      frame = undefined;
      if (lf !== instance() || paused?.()) return;
      const issues = collectTextOverflows(lf);
      if (issues.length || overflows.value.length) overflows.value = issues;
    });
  }
  function connect(onRender = clear) {
    const lf = instance();
    const rendered = () => {
      onRender();
      check();
    };
    lf?.on(EventType.GRAPH_RENDERED, rendered);
    // LogicFlow debounces history changes while typing.
    lf?.on(EventType.HISTORY_CHANGE, check);
    document.fonts?.addEventListener("loadingdone", check);
    check();
    return () => {
      clear();
      lf?.off(EventType.GRAPH_RENDERED, rendered);
      lf?.off(EventType.HISTORY_CHANGE, check);
      document.fonts?.removeEventListener("loadingdone", check);
    };
  }
  return { overflows, clear, check, connect };
}
