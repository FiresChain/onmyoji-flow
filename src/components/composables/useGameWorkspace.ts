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
import { applyGameEdit, getGameBuilds, getGameLineup } from "@/utils/gameEdits";
import type { GameEdit, GameTarget } from "@/types/gameWorkspace";
import type { DojoProject } from "@/types/dojo";
import {
  createTeamEntryDraft,
  entryConfigEnabled,
  entryTarget,
} from "@/utils/teamEntryEdit";
import { boundSuitPicker, type BoundSuitPicker } from "@/utils/boundEquipment";
import type { DisplayAssetRecord } from "@/configs/assetCatalog";
import { createGameTargets } from "@/utils/gameTargets";
import type { useDojoWorkspace } from "./useDojoWorkspace";
import type { WorkspaceFile } from "./useWorkspaceHistory";

type Workspace = ReturnType<typeof useDojoWorkspace>;

export type GameWorkspace = ReturnType<typeof useGameWorkspace>;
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
  const builds = computed(() => getGameBuilds(project.value));
  const picker = shallowRef<{
    previous: DojoProject;
    origin: GameTarget;
  }>();
  watch(
    current,
    () => {
      picker.value = undefined;
    },
    { flush: "sync" },
  );
  function openPicker(origin = target.value) {
    if (!origin || origin.slot === undefined) return;
    picker.value = { previous: project.value, origin };
  }
  const replaceMember = computed(() => {
    const node = layer.value;
    const active = targets.value?.byNode.get(node);
    if (
      !active ||
      selectedNode.value?.properties.meta?.independentContent === true ||
      active.field !== "portrait" ||
      active.slot === undefined ||
      !view.value ||
      (view.value.kind === "text" && !view.value.canEditAlternatives)
    )
      return;
    return {
      id: node,
      label: active.slot ? "更换式神" : "更换阴阳师",
      pick: () => openPicker(active),
    };
  });
  async function request(
    action: GameEdit,
    origin: GameTarget,
    previous: DojoProject,
  ) {
    const file = current.value;
    const id = layer.value;
    const model = instance()?.getNodeModelById(id);
    if (!file || !model || previous !== project.value || busy.value)
      return false;
    const entry = previous.entries.find(
      (e) => e.id === (origin.lineupId ?? origin.entryId),
    );
    const slot = origin.slot;
    if (slot === undefined) return false;
    const oldName = view.value?.hands[slot]?.[origin.candidate ?? 0]?.name;
    const source =
      entry && !origin.candidate
        ? createTeamEntryDraft(entry).source
        : undefined;
    const member = source?.formation.members[slot];
    const owns = !!(
      source &&
      member &&
      (slot
        ? entryConfigEnabled(source, slot) ||
          entryTarget(source, slot) ||
          member.yuhunSetGroups?.length ||
          member.twoPieceEffectIds?.length
        : member.skills?.length)
    );
    try {
      const result = applyGameEdit(previous, origin, action);
      if (result.project === previous) return true;
      if (owns) {
        try {
          await confirmFlowAction({
            title: slot ? "更改该手首选？" : "更换阴阳师？",
            message: slot
              ? "原式神的码内御魂目标将被移除。可通过撤销恢复。"
              : "原阴阳师的技能配置将被移除。可通过撤销恢复。",
            action: "继续修改",
            cancel: "取消",
            destructive: true,
          });
        } catch {
          return false;
        }
      }
      if (
        disposed ||
        current.value !== file ||
        layer.value !== id ||
        instance()?.getNodeModelById(id) !== model ||
        model.properties.meta?.independentContent
      )
        throw Error("画布或阵容已变更，请重新选择。");
      workspace.saveGame(previous, result.project, {
        target: origin,
        edit: action,
      });
      const selected = targets.value?.sectionTarget(id);
      const nextId = selected ? id : targets.value?.find(result.target);
      if (nextId) focusLayer(nextId);
      if (
        oldName &&
        view.value?.operations.includes(oldName) &&
        !view.value.hands.flat().some((pick) => pick.name === oldName)
      )
        showMessage("warning", `操作说明仍提到${oldName}`, {
          entryId: origin.entryId,
          nodeId: targets.value?.find({
            entryId: origin.entryId,
            field: "operations",
          }),
          hint: "请核对换人后的操作说明。",
        });
      return true;
    } catch (cause) {
      showMessage(
        "error",
        cause instanceof Error ? cause.message : "未能修改这套阵容。",
        { nodeId: id, entryId: origin.entryId },
      );
      return false;
    }
  }
  const suitPicker = shallowRef<{
    options: BoundSuitPicker;
    current?: { name: string };
    apply: (choice: DisplayAssetRecord) => void;
  }>();
  watch(
    [current, project, layer],
    () => {
      suitPicker.value = undefined;
    },
    { flush: "sync" },
  );
  function chooseSuit() {
    const file = current.value,
      previous = project.value,
      id = layer.value,
      line = view.value;
    const model = instance()?.getNodeModelById(id);
    const origin = targets.value?.sectionTarget(id);
    if (
      !model ||
      !file ||
      !origin ||
      !line ||
      busy.value ||
      model.properties.meta?.independentContent === true
    )
      return;
    try {
      const generated = workspace.generatedLayer(id);
      const options =
        generated && boundSuitPicker(previous, origin, line, generated);
      if (!options) return false;
      const live = model.properties.selectedAsset;
      suitPicker.value = {
        options,
        current: live?.name ? { name: live.name } : undefined,
        apply(item) {
          if (
            disposed ||
            suitPicker.value?.options !== options ||
            busy.value ||
            file !== current.value ||
            previous !== project.value ||
            id !== layer.value ||
            instance()?.getNodeModelById(id) !== model ||
            item.library !== "yuhun"
          )
            return;
          try {
            let next = options.change(item);
            // Selecting the source value on an older, visually overridden
            // layer still needs a merge, even if the formation is unchanged.
            if (
              next === previous &&
              live?.assetId !== generated.properties.selectedAsset?.assetId
            )
              next = { ...previous };
            workspace.saveGame(previous, next, {
              target: origin,
              edit: { type: "equipment", assetNodeId: id },
            });
          } catch (cause) {
            showMessage(
              "error",
              cause instanceof Error
                ? cause.message
                : "御魂修改失败，已保留原稿。",
              { nodeId: id },
            );
          }
        },
      };
      return true;
    } catch (cause) {
      showMessage(
        "error",
        cause instanceof Error ? cause.message : "无法读取御魂配置。",
        { nodeId: id },
      );
      return;
    }
  }
  function edit(
    action: Extract<GameEdit, { type: "text" }>,
    origin: GameTarget,
  ) {
    const previous = project.value;
    try {
      const result = applyGameEdit(previous, origin, action);
      workspace.saveGame(previous, result.project, {
        target: origin,
        edit: action,
      });
      return true;
    } catch (cause) {
      showMessage(
        "error",
        cause instanceof Error ? cause.message : "未能修改这套阵容。",
        { nodeId: layer.value, entryId: origin.entryId },
      );
      return false;
    }
  }
  // A member may appear in both the lineup and the configuration table.
  // Navigate by the actual config key and slot, never by the display name.
  function locateConfig(item: GameTarget) {
    const index = targets.value;
    const lf = instance();
    if (!index || !lf) return false;
    const route: GameTarget = {
      ...item,
      field: item.slot === 0 ? "skill" : "gear",
    };
    const expected = item.slot === 0 ? "skill" : "config";
    const visible = index.section(route).filter((id) => {
      const target = index.sectionTarget(id);
      const model = lf.getNodeModelById(id);
      return (
        target &&
        index.sectionKind(target, id) === expected &&
        model &&
        model.visible !== false &&
        model.properties.meta?.visible !== false
      );
    });
    const id =
      visible.find((id) => index.sectionTarget(id)?.field === "portrait") ??
      visible[0];
    if (!id) {
      showMessage("info", "当前画布未显示这份配置。");
      return false;
    }
    focusLayer(id);
    const model = lf.getNodeModelById(id)!;
    const tr = lf.getTransform();
    const x = model.x * tr.SCALE_X + tr.TRANSLATE_X,
      y = model.y * tr.SCALE_Y + tr.TRANSLATE_Y;
    // Only shift the axis that is off screen. A vertical jump to the table
    // should not push its right-hand columns outside the viewport.
    const { width, height } = lf.graphModel;
    const dx =
      x - (model.width * tr.SCALE_X) / 2 < 0 ||
      x + (model.width * tr.SCALE_X) / 2 > width
        ? width / 2 - x
        : 0;
    const dy =
      y - (model.height * tr.SCALE_Y) / 2 < 48 ||
      y + (model.height * tr.SCALE_Y) / 2 > height
        ? (height + 48) / 2 - y
        : 0;
    if (dx || dy) lf.translate(dx, dy);
    return true;
  }
  function save(previous: DojoProject, next: DojoProject, local?: GameTarget) {
    if (disposed || previous !== project.value || busy.value)
      throw Error("画布或阵容已变更，请重新选择。");
    workspace.saveGame(
      previous,
      next,
      local ? { target: local, edit: { type: "equipment" } } : undefined,
    );
    return true;
  }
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
  function updateText(node: GraphNode, value: string) {
    try {
      if (!current.value || node.id !== fieldNode.value?.id)
        throw Error("当前内容已切换，请重新选择。");
      workspace.saveContentText(node, value);
      readSelection();
      return true;
    } catch (cause) {
      const message =
        cause instanceof Error ? cause.message : "文字保存失败，已保留原稿。";
      showMessage("error", message, {
        nodeId: layer.value || undefined,
        entryId: target.value?.entryId,
      });
      return false;
    }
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
    configRows,
    locateConfig,
    inConfiguration,
    project,
    save,
    fieldNode,
    directContent,
    hasContentEditor,
    updateText,
    edit,
    target,
    suitPicker,
    chooseSuit,
    detachContent,
    replaceMember,
    picker,
    openPicker,
    builds,
    request,
  };
}
