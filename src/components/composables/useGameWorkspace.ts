import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
} from "vue";
import { EventType } from "@logicflow/core";
import { useGlobalMessage } from "@/ts/useGlobalMessage";
import { getLogicFlowInstance, type LogicFlowScope } from "@/ts/useLogicFlow";
import { createGameTargets } from "@/utils/gameTargets";
import type { useDojoWorkspace } from "./useDojoWorkspace";
import type { WorkspaceFile } from "./useWorkspaceHistory";

type Workspace = ReturnType<typeof useDojoWorkspace>;

export function useGameWorkspace(
  workspace: Workspace,
  scope: LogicFlowScope,
  inspect: (id: string) => void,
  reveal: () => void,
) {
  const { project, current, layers } = workspace;
  const instance = () => getLogicFlowInstance(scope);
  const { showMessage } = useGlobalMessage();
  const memory = new WeakMap<WorkspaceFile, string>();
  const layer = ref("");
  let disposed = false;
  const targets = computed(() => {
    if (!project.value.entries.length && !project.value.guide) return;
    try {
      return createGameTargets(project.value, layers.value);
    } catch (cause) {
      showMessage(
        "warning",
        cause instanceof Error ? cause.message : "无法定位阵容数据",
      );
    }
  });
  function focusLayer(id: string) {
    const lf = instance();
    if (!lf?.getNodeModelById(id)) return;
    layer.value = id;
    lf.clearSelectElements();
    lf.selectElementById(id, false, false);
    inspect(id);
  }
  function physicalClick({ data }: { data: { id: string } }) {
    layer.value = data.id;
  }
  function clear() {
    layer.value = "";
  }
  watch(
    current,
    (file, previous) => {
      if (previous) memory.set(previous, layer.value);
      layer.value = (file && memory.get(file)) ?? "";
    },
    { flush: "sync" },
  );
  function rendered() {
    const file = current.value;
    const id = layer.value;
    if (!id) return;
    void nextTick(() => {
      if (disposed || file !== current.value || id !== layer.value) return;
      if (instance()?.getNodeModelById(id)) focusLayer(id);
      else clear();
    });
  }
  function componentAdded({ data }: { data: { id: string } }) {
    if (!data?.id) return;
    const file = current.value;
    const node = instance()?.getNodeModelById(data.id);
    // DnD finishes materializing the node (and any name label) synchronously.
    void nextTick(() => {
      if (
        disposed ||
        !node ||
        current.value !== file ||
        instance()?.getNodeModelById(data.id) !== node
      )
        return;
      focusLayer(data.id);
      reveal();
    });
  }
  onMounted(() => {
    const lf = instance();
    lf?.on(EventType.NODE_CLICK, physicalClick);
    lf?.on(EventType.NODE_DND_ADD, componentAdded);
    lf?.on(EventType.BLANK_CLICK, clear);
    lf?.on(EventType.GRAPH_RENDERED, rendered);
  });
  onBeforeUnmount(() => {
    disposed = true;
    const lf = instance();
    lf?.off(EventType.NODE_CLICK, physicalClick);
    lf?.off(EventType.NODE_DND_ADD, componentAdded);
    lf?.off(EventType.BLANK_CLICK, clear);
    lf?.off(EventType.GRAPH_RENDERED, rendered);
  });
  return { layer, targets, focusLayer };
}
