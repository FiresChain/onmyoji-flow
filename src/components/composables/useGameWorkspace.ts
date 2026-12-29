import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  shallowRef,
  watch,
} from "vue";
import { EventType } from "@logicflow/core";
import { useGlobalMessage } from "@/ts/useGlobalMessage";
import { getLogicFlowInstance, type LogicFlowScope } from "@/ts/useLogicFlow";
import type { GraphNode } from "@/ts/schema";
import { confirmFlowAction } from "@/utils/flowConfirm";
import { cloneTemplateValue } from "@/utils/teamTemplate";
import { getGameConfigRows } from "@/utils/gameConfigs";
import { contentTextSource } from "@/utils/guideContentText";
import { getGameLineup } from "@/utils/gameEdits";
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
  const { project, current, layers, busy } = workspace;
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
  const target = computed(() => targets.value?.sectionTarget(layer.value));
  const selectedNode = shallowRef<GraphNode>();
  function readSelection() {
    selectedNode.value = layer.value
      ? (instance()?.getNodeModelById(layer.value)?.getData() as
          | GraphNode
          | undefined)
      : undefined;
  }
  function edited({ id }: { id: string }) {
    if (id === layer.value) readSelection();
  }
  const available = computed(
    () => !!(project.value.entries.length || project.value.guide),
  );
  const view = computed(
    () => target.value && getGameLineup(project.value, target.value),
  );
  const sectionKind = computed(() => {
    const item = target.value;
    if (!item) return;
    return targets.value?.sectionKind(item, layer.value);
  });
  const inConfiguration = computed(() => {
    const item = target.value;
    if (!item || project.value.layout !== "dojo") return false;
    const kind = sectionKind.value;
    if (kind === "config" || kind === "skill") return true;
    if (kind === "lineup") return false;
    return !!(
      project.value.guide?.keys.builds.includes(item.entryId) ||
      project.value.guide?.keys.onmyoji.includes(item.entryId) ||
      project.value.entries.some(
        (row) => row.id === item.entryId && row.role === "config",
      )
    );
  });
  // The binding path and the configuration browser share one ordered list.
  const configRows = computed(() =>
    getGameConfigRows(project.value, targets.value?.skillSources),
  );
  const activeConfig = computed(() => {
    const selected = target.value;
    if (!inConfiguration.value || !selected) return;
    const { entryId, slot, candidate } = selected;
    return configRows.value.find(
      (row) =>
        row.target.entryId === entryId &&
        (slot === undefined || row.target.slot === slot) &&
        (candidate === undefined || row.target.candidate === candidate),
    );
  });
  // Only an authored source field can be entered as text. A projected
  // caption (name, set, metric, etc.) has no independent text setter.
  const fieldNode = computed(() => {
    const node = selectedNode.value;
    return node && contentTextSource(project.value, node) ? node : undefined;
  });
  const directContent = computed(() => !!fieldNode.value);
  const hasContentEditor = computed(
    () => !!(target.value && view.value) || directContent.value,
  );
  let confirmingDetach = false;
  async function detachContent(id: string, label: string) {
    const file = current.value,
      previous = project.value;
    const model = instance()?.getNodeModelById(id);
    if (
      confirmingDetach ||
      disposed ||
      busy.value ||
      !file ||
      !model ||
      id !== layer.value ||
      model.properties.meta?.independentContent === true ||
      !hasContentEditor.value
    )
      return false;
    const original = cloneTemplateValue(model.getData()) as GraphNode;
    confirmingDetach = true;
    try {
      try {
        await confirmFlowAction({
          title: "解除绑定？",
          message:
            "「" + label + "」将保留当前内容，之后可独立编辑，不再随来源更新。",
          action: "解除绑定",
          cancel: "取消",
        });
      } catch {
        return false;
      }
      if (
        disposed ||
        busy.value ||
        current.value !== file ||
        previous !== project.value ||
        id !== layer.value ||
        instance()?.getNodeModelById(id) !== model ||
        !workspace.detachLayer(original)
      ) {
        if (!disposed) showMessage("info", "画布已变化，未解除绑定。");
        return false;
      }
      readSelection();
      inspect(id);
      return true;
    } finally {
      confirmingDetach = false;
    }
  }
  function focusLayer(id: string) {
    const lf = instance();
    if (!lf?.getNodeModelById(id)) return;
    layer.value = id;
    readSelection();
    lf.clearSelectElements();
    lf.selectElementById(id, false, false);
    inspect(id);
  }
  function physicalClick({ data }: { data: { id: string } }) {
    layer.value = data.id;
    readSelection();
  }
  function clear() {
    layer.value = "";
    selectedNode.value = undefined;
  }
  watch(
    current,
    (file, previous) => {
      if (previous) memory.set(previous, layer.value);
      layer.value = (file && memory.get(file)) ?? "";
      selectedNode.value = undefined;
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
    lf?.on(EventType.NODE_PROPERTIES_CHANGE, edited);
    lf?.on(EventType.BLANK_CLICK, clear);
    lf?.on(EventType.GRAPH_RENDERED, rendered);
  });
  onBeforeUnmount(() => {
    disposed = true;
    const lf = instance();
    lf?.off(EventType.NODE_CLICK, physicalClick);
    lf?.off(EventType.NODE_DND_ADD, componentAdded);
    lf?.off(EventType.NODE_PROPERTIES_CHANGE, edited);
    lf?.off(EventType.BLANK_CLICK, clear);
    lf?.off(EventType.GRAPH_RENDERED, rendered);
  });
  return {
    layer,
    targets,
    focusLayer,
    selectedNode,
    view,
    available,
    activeConfig,
    detachContent,
  };
}
