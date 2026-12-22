<template>
  <div class="editor-layout onmyoji-flow-editor" :style="{ height }">
    <!-- 中间流程图区域 -->
    <div
      ref="flowHostRef"
      class="flow-container"
      :class="{ 'snapline-disabled': !snaplineEnabled }"
    >
      <div class="flow-controls" @keydown.esc="closeArrangePanel">
        <div class="viewport-toolbar">
          <button
            class="canvas-button canvas-icon"
            type="button"
            :title="t('flowEditor.controls.zoomOut')"
            :aria-label="t('flowEditor.controls.zoomOut')"
            @click="lf?.zoom(false)"
          >
            <ZoomOut aria-hidden="true" />
          </button>
          <button
            class="canvas-button zoom-value"
            type="button"
            :title="t('flowEditor.controls.resetZoom')"
            :aria-label="`${t('flowEditor.controls.resetZoom')} (${zoomPercent}%)`"
            @click="lf?.resetZoom()"
          >
            {{ zoomPercent }}%
          </button>
          <button
            class="canvas-button canvas-icon"
            type="button"
            :title="t('flowEditor.controls.zoomIn')"
            :aria-label="t('flowEditor.controls.zoomIn')"
            @click="lf?.zoom(true)"
          >
            <ZoomIn aria-hidden="true" />
          </button>
          <button
            class="canvas-button canvas-icon"
            type="button"
            :title="t('flowEditor.controls.fit')"
            :aria-label="t('flowEditor.controls.fit')"
            @click="lf?.fitView(48, 24)"
          >
            <FullScreen aria-hidden="true" />
          </button>
          <span class="toolbar-divider" aria-hidden="true"></span>
          <button
            class="canvas-button canvas-icon"
            type="button"
            :title="t('flowEditor.controls.undo')"
            :aria-label="t('flowEditor.controls.undo')"
            :disabled="!(historyControls?.canUndo ?? canUndo)"
            @click="historyControls ? historyControls.undo() : lf?.undo()"
          >
            <RefreshLeft aria-hidden="true" />
          </button>
          <button
            class="canvas-button canvas-icon"
            type="button"
            :title="t('flowEditor.controls.redo')"
            :aria-label="t('flowEditor.controls.redo')"
            :disabled="!(historyControls?.canRedo ?? canRedo)"
            @click="historyControls ? historyControls.redo() : lf?.redo()"
          >
            <RefreshRight aria-hidden="true" />
          </button>
          <span class="toolbar-divider" aria-hidden="true"></span>
          <button
            ref="arrangeToggleRef"
            class="canvas-button canvas-icon"
            type="button"
            :title="arrangeLabel"
            :aria-label="arrangeLabel"
            :aria-expanded="arrangePanelOpen"
            @click="arrangePanelOpen = !arrangePanelOpen"
          >
            <Operation aria-hidden="true" />
          </button>
        </div>
        <div
          v-if="arrangePanelOpen"
          class="arrange-panel"
          role="group"
          :aria-label="arrangeLabel"
        >
          <div v-if="!canvasSettingsInToolbar" class="control-row">
            <label class="control-toggle">
              <input type="checkbox" v-model="selectionEnabled" />
              <span>{{ t("flowEditor.controls.selection") }}</span>
            </label>
            <label class="control-toggle">
              <input type="checkbox" v-model="snapGridEnabled" />
              <span>{{ t("flowEditor.controls.snapGrid") }}</span>
            </label>
            <label class="control-toggle">
              <input type="checkbox" v-model="snaplineEnabled" />
              <span>{{ t("flowEditor.controls.snapline") }}</span>
            </label>
          </div>
          <div class="control-row arrange-status">
            <span class="control-hint">{{
              t("flowEditor.controls.selectedCount", { count: selectedCount })
            }}</span>
            <button
              class="canvas-button control-button"
              type="button"
              @click="showAllNodes"
            >
              {{ t("flowEditor.controls.showAll") }}
            </button>
          </div>
          <div class="arrange-section">
            <div class="control-label">
              {{ t("flowEditor.controls.align") }}
            </div>
            <div class="control-buttons">
              <button
                v-for="btn in alignmentButtons"
                :key="btn.key"
                class="canvas-button control-button"
                type="button"
                :disabled="selectedCount < 2"
                @click="() => alignSelected(btn.key)"
              >
                {{ t(btn.labelKey) }}
              </button>
            </div>
          </div>
          <div class="arrange-section">
            <div class="control-label">
              {{ t("flowEditor.controls.distribute") }}
            </div>
            <div class="control-buttons">
              <button
                v-for="btn in distributeButtons"
                :key="btn.key"
                class="canvas-button control-button"
                type="button"
                :disabled="selectedCount < 3"
                @click="() => distributeSelected(btn.key)"
              >
                {{ t(btn.labelKey) }}
              </button>
            </div>
          </div>
        </div>
      </div>
      <div
        class="container"
        ref="containerRef"
        :style="{ height: '100%' }"
        @contextmenu="keepContextMenuInCanvas"
      ></div>
      <div class="problems-dock">
        <div class="problems-dock-bar">
          <button
            class="canvas-button problems-tab"
            type="button"
            :aria-expanded="problemsPanelOpen"
            @click="problemsPanelOpen = !problemsPanelOpen"
          >
            <Warning aria-hidden="true" />
            {{ t("flowEditor.problems.tab") }}
            <span
              class="problems-badge"
              :class="{ 'has-warnings': problemCount > 0 }"
              >{{ problemCount }}</span
            >
          </button>
          <TeamCardActions
            v-if="selectedNode?.properties?.meta?.teamCardId"
            :key="selectedNode.properties.meta.teamCardId"
            :card-id="selectedNode.properties.meta.teamCardId"
            @change="onTeamCardChange"
          />
        </div>
        <div v-if="problemsPanelOpen" class="problems-panel">
          <div class="problems-header">
            <span>{{
              t(
                textOverflows?.length
                  ? "flowEditor.problems.canvas"
                  : "flowEditor.problems.header",
              )
            }}</span>
            <span>{{
              t("flowEditor.problems.count", {
                count: problemCount,
              })
            }}</span>
          </div>
          <div v-if="!problemCount" class="problems-empty">
            {{ t("flowEditor.problems.empty") }}
          </div>
          <div v-else class="problems-list">
            <button
              v-for="issue in textOverflows"
              :key="'overflow-' + issue.id"
              type="button"
              class="problem-item"
              @click="inspectOverflow(issue.id)"
            >
              <span class="problem-severity">{{
                t("flowEditor.problems.text")
              }}</span>
              <span class="problem-content">
                <span class="problem-message">{{
                  t("flowEditor.problems.clipped", {
                    name: issue.name || t("flowEditor.problems.text"),
                  })
                }}</span>
                <span class="problem-meta">{{ issue.excerpt }}</span>
              </span>
            </button>
            <button
              v-for="(warning, index) in groupRuleWarnings"
              :key="warning.id || `${warning.groupId}-${warning.code}-${index}`"
              class="problem-item"
              type="button"
              @click="locateProblemNode(warning)"
            >
              <span class="problem-severity">
                {{ warning.severity.toUpperCase() }}
              </span>
              <span class="problem-content">
                <span class="problem-message">{{ warning.message }}</span>
                <span class="problem-meta">
                  {{ warning.groupName || warning.groupId }} ·
                  {{ warning.ruleId }}
                </span>
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
    <div v-if="showPropertyPanel" class="property-dock">
      <slot name="property-toggle" />
      <!-- 右侧属性面板 -->
      <PropertyPanel
        :height="height"
        :node="selectedNode"
        :preview-team-template="previewTeamTemplate"
        :lf="lf"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import {
  ref,
  shallowRef,
  getCurrentInstance,
  watch,
  onMounted,
  onBeforeUnmount,
  nextTick,
  computed,
} from "vue";
import {
  FullScreen,
  Operation,
  RefreshLeft,
  RefreshRight,
  Warning,
  ZoomIn,
  ZoomOut,
} from "@element-plus/icons-vue";
import type LogicFlow from "@logicflow/core";
import type {
  NodeData,
  BaseNodeModel,
  GraphModel,
  GraphData,
} from "@logicflow/core";
import "@logicflow/core/lib/style/index.css";
import "@logicflow/extension/lib/style/index.css";
import "@logicflow/core/es/index.css";
import "@logicflow/extension/es/index.css";

import PropertyPanel from "./PropertyPanel.vue";
import TeamCardActions from "../templates/TeamCardActions.vue";
import { useFlowArrangeCommands } from "./composables/useFlowArrangeCommands";
import { useFlowCanvasInteraction } from "./composables/useFlowCanvasInteraction";
import { useFlowEditorRuntime } from "./composables/useFlowEditorRuntime";
import { useFlowGroupRuleOrchestrator } from "./composables/useFlowGroupRuleOrchestrator";
import { useFlowLayerCommands } from "./composables/useFlowLayerCommands";
import { useGlobalMessage } from "@/ts/useGlobalMessage";
import { destroyLogicFlowInstance, useLogicFlowScope } from "@/ts/useLogicFlow";
import {
  normalizePropertiesWithStyle,
  normalizeNodeStyle,
  styleEquals,
} from "@/ts/nodeStyle";
import {
  destroyCanvasSettingsScope,
  useCanvasSettings,
} from "@/ts/useCanvasSettings";
import { useSafeI18n } from "@/ts/useSafeI18n";
import type { WorkspaceHistoryControls } from "@/components/composables/useWorkspaceHistory";
import type { LongTextOverflow } from "@/utils/longSectionCanvas";

const MOVE_STEP = 2;
const MOVE_STEP_LARGE = 10;

const props = withDefaults(
  defineProps<{
    height?: string;
    enableLabel?: boolean;
    showPropertyPanel?: boolean;
    previewTeamTemplate?: (id: string) => void;
    configSnapGridEnabled?: boolean;
    configSnaplineEnabled?: boolean;
    configKeyboardEnabled?: boolean;
    canvasSettingsInToolbar?: boolean;
    historyControls?: WorkspaceHistoryControls;
    textOverflows?: LongTextOverflow[];
  }>(),
  {
    enableLabel: false,
    showPropertyPanel: true,
    configSnapGridEnabled: true,
    configSnaplineEnabled: true,
    configKeyboardEnabled: true,
  },
);
const emit = defineEmits<{
  "graph-data-change": [data: GraphData];
  "inspect-overflow": [id: string];
}>();

const flowHostRef = ref<HTMLElement | null>(null);
const containerRef = ref<HTMLElement | null>(null);
// LogicFlow owns its model's reactivity. A deep Vue proxy also proxies each
// node and every SVG binding while importing or switching a long poster.
const lf = shallowRef<LogicFlow | null>(null);
const logicFlowScope = useLogicFlowScope();
const selectedCount = ref(0);
const { selectionEnabled, snapGridEnabled, snaplineEnabled } =
  useCanvasSettings();
const { showMessage } = useGlobalMessage();
const { t } = useSafeI18n();

// 当前选中节点
const selectedNode = ref<any>(null);
const arrangePanelOpen = ref(false);
const arrangeToggleRef = ref<HTMLButtonElement | null>(null);
const problemsPanelOpen = ref(false);
const problemCount = computed(
  () => groupRuleWarnings.value.length + (props.textOverflows?.length ?? 0),
);
function inspectOverflow(id: string) {
  problemsPanelOpen.value = false;
  emit("inspect-overflow", id);
}
const zoomPercent = ref(100);
const canUndo = ref(false);
const canRedo = ref(false);
let disposeFlowEditorRuntime: (() => void) | null = null;
const { mountFlowEditorRuntime } = useFlowEditorRuntime();
const { bringToFront, sendToBack, bringForward, sendBackward } =
  useFlowLayerCommands({
    lf,
    selectedNode,
  });
const {
  groupRuleWarnings,
  scheduleGroupRuleValidation,
  locateProblemNode,
  mountGroupRuleOrchestrator,
  disposeGroupRuleOrchestrator,
} = useFlowGroupRuleOrchestrator({
  lf,
  selectedNode,
  showMessage,
});
const arrangeLabel = computed(
  () =>
    `${t("flowEditor.controls.align")} / ${t("flowEditor.controls.distribute")}`,
);
const { resizeCanvas, mountCanvasInteraction, disposeCanvasInteraction } =
  useFlowCanvasInteraction({
    lf,
    flowHostRef,
    containerRef,
  });

function closeArrangePanel(event: KeyboardEvent) {
  if (!arrangePanelOpen.value) return;
  event.stopPropagation();
  arrangePanelOpen.value = false;
  arrangeToggleRef.value?.focus();
}

function keepContextMenuInCanvas() {
  const container = containerRef.value;
  const menu = container?.querySelector<HTMLElement>(".lf-menu");
  if (!container || !menu || menu.style.display !== "block") return;

  const canvas = container.getBoundingClientRect();
  const bounds = menu.getBoundingClientRect();
  const inset = 4;
  const left = Math.min(
    Math.max(bounds.left, canvas.left + inset),
    canvas.right - bounds.width - inset,
  );
  const top = Math.min(
    Math.max(bounds.top, canvas.top + inset),
    canvas.bottom - bounds.height - inset,
  );
  menu.style.left = `${menu.offsetLeft + left - bounds.left}px`;
  menu.style.top = `${menu.offsetTop + top - bounds.top}px`;
}

function logClipboardDebug(
  stage: string,
  payload: Record<string, unknown> = {},
) {
  if (!import.meta.env.DEV) return;
  const lfInstance = lf.value as any;
  const graphModel = lfInstance?.graphModel;
  const selectNodeIds: string[] =
    graphModel?.selectNodes?.map((node: BaseNodeModel) => node.id) ?? [];
  const selectElementIds: string[] = graphModel?.selectElements
    ? Array.from(graphModel.selectElements.keys())
    : [];
  console.info("[FlowClipboardDebug]", stage, {
    selectedCount: selectedCount.value,
    selectNodeIds,
    selectElementIds,
    ...payload,
  });
}

function isInputLike(event?: KeyboardEvent) {
  const target = event?.target as HTMLElement | null;
  if (!target) return false;
  const tag = target.tagName?.toLowerCase();
  return (
    ["input", "textarea", "select", "option"].includes(tag) ||
    target.isContentEditable
  );
}

function shouldSkipShortcut(event?: KeyboardEvent) {
  const lfInstance = lf.value as any;
  if (!lfInstance) return true;
  if (lfInstance.keyboard?.disabled) return true;
  if (lfInstance.graphModel?.textEditElement) return true;
  if (isInputLike(event)) return true;
  return false;
}

// The standalone workspace saves the live graph itself. Only serialize a
// complete event payload for a host that subscribed to it.
const host = getCurrentInstance();
const emitGraphDataChange = () => {
  const listeners = host?.vnode.props;
  if (
    !listeners?.onGraphDataChange &&
    !listeners?.["onGraph-data-change"] &&
    !listeners?.onGraphDataChangeOnce
  )
    return;
  const lfInstance = lf.value;
  if (!lfInstance) return;
  emit("graph-data-change", lfInstance.getGraphRawData() as GraphData);
};

function onTeamCardChange(removed: boolean) {
  if (removed) selectedNode.value = null;
  updateSelectedCount();
  scheduleGroupRuleValidation();
  emitGraphDataChange();
}

function ensureMeta(meta?: Record<string, any>) {
  const next: Record<string, any> = meta ? { ...meta } : {};
  if (next.visible == null) next.visible = true;
  if (next.locked == null) next.locked = false;
  return next;
}

function applyMetaToModel(
  model: BaseNodeModel,
  metaInput?: Record<string, any>,
) {
  const lfInstance = lf.value;
  const meta = ensureMeta(
    metaInput ??
      (model.getProperties?.() as any)?.meta ??
      (model as any)?.properties?.meta,
  );
  model.visible = meta.visible !== false;
  model.draggable = !meta.locked;
  model.setHittable?.(!meta.locked);
  model.setHitable?.(!meta.locked);
  // 未锁定节点的锚点由 LogicFlow 在悬停或选中时显示。
  if (meta.locked) model.setIsShowAnchor?.(false);
  model.setRotatable?.(!meta.locked);
  model.setResizable?.(!meta.locked);

  if (lfInstance) {
    const connectedEdges = lfInstance.getNodeEdges(model.id);
    connectedEdges.forEach((edgeModel) => {
      edgeModel.visible = meta.visible !== false;
    });
  }
}

function applyStyleToModel(
  model: BaseNodeModel,
  styleInput?: Record<string, any>,
) {
  // 只有当 style 中明确指定了 width/height 时才更新 model
  // 避免用默认值覆盖用户的手动缩放操作
  if (styleInput?.width != null && model.width !== styleInput.width) {
    model.width = styleInput.width;
  }
  if (styleInput?.height != null && model.height !== styleInput.height) {
    model.height = styleInput.height;
  }
}

function normalizeNodeModel(model: BaseNodeModel) {
  const lfInstance = lf.value;
  if (!lfInstance) return;

  const props =
    (model.getProperties?.() as any) ?? (model as any)?.properties ?? {};
  const incomingMeta = ensureMeta(props.meta);

  // 优先使用 model 的实际尺寸（用户可能刚刚手动缩放了节点）
  const normalized = normalizePropertiesWithStyle(
    { ...props, meta: incomingMeta },
    { width: model.width, height: model.height },
  );

  const currentMeta = ensureMeta((model as any)?.properties?.meta);
  const metaChanged =
    currentMeta.visible !== incomingMeta.visible ||
    currentMeta.locked !== incomingMeta.locked ||
    currentMeta.groupId !== incomingMeta.groupId;

  // 只检查 style 的其他属性变化，不检查 width/height
  // 因为 width/height 应该由 LogicFlow 的缩放控制，而不是由 properties 控制
  const styleChanged = !styleEquals(props.style, normalized.style);

  if (metaChanged || styleChanged) {
    // 同步 style 到 properties，但保持 width/height 与 model 一致
    lfInstance.setProperties(model.id, {
      ...normalized,
      width: model.width,
      height: model.height,
    });
  }
  applyMetaToModel(model, normalized.meta);
  // 不再调用 applyStyleToModel，因为 width/height 应该由 LogicFlow 控制
}

function normalizeAllNodes() {
  const lfInstance = lf.value;
  if (!lfInstance) return;
  lfInstance.graphModel?.nodes.forEach((model: BaseNodeModel) =>
    normalizeNodeModel(model),
  );

  // 清除新节点标记
  const allNodes = lfInstance.graphModel?.nodes || [];
  allNodes.forEach((node) => {
    delete (node as any)._isNewNode;
  });
}

function sanitizeLabelInProperties(
  properties: Record<string, any> | undefined,
) {
  if (
    !properties ||
    !Object.prototype.hasOwnProperty.call(properties, "_label")
  ) {
    return properties;
  }
  const currentLabel = properties._label;
  if (!Array.isArray(currentLabel)) {
    return properties;
  }
  const cleaned = currentLabel.filter(
    (item) => item && typeof item === "object",
  );
  if (cleaned.length === currentLabel.length) {
    return properties;
  }
  if (!cleaned.length) {
    const { _label, ...rest } = properties;
    return rest;
  }
  return {
    ...properties,
    _label: cleaned,
  };
}

function sanitizeGraphLabels() {
  const graphModel = lf.value?.graphModel as any;
  if (!graphModel) return;

  const sanitizeModel = (model: any) => {
    const props = model?.getProperties?.() ?? model?.properties;
    if (!props) return;
    const next = sanitizeLabelInProperties(props);
    if (!next || next === props) return;
    if (typeof model.setProperties === "function") {
      model.setProperties(next);
      return;
    }
    model.properties = next;
  };

  (graphModel.nodes ?? []).forEach((model: any) => sanitizeModel(model));
  (graphModel.edges ?? []).forEach((model: any) => sanitizeModel(model));
}

function updateNodeMeta(
  model: BaseNodeModel,
  updater: (meta: Record<string, any>) => Record<string, any>,
) {
  const lfInstance = lf.value;
  if (!lfInstance) return;
  const props =
    (model.getProperties?.() as any) ?? (model as any)?.properties ?? {};
  const nextMeta = updater(ensureMeta(props.meta));
  lfInstance.setProperties(model.id, { ...props, meta: nextMeta });
  applyMetaToModel(model, nextMeta);
}

function getSelectedNodeModelsFiltered(options?: {
  includeHidden?: boolean;
  includeLocked?: boolean;
}) {
  const includeHidden = options?.includeHidden ?? false;
  const includeLocked = options?.includeLocked ?? false;
  const graphModel = lf.value?.graphModel;
  if (!graphModel) return [];
  return graphModel.selectNodes.filter((model: BaseNodeModel) => {
    const meta = ensureMeta(
      (model.getProperties?.() as any)?.meta ??
        (model as any)?.properties?.meta,
    );
    if (!includeHidden && meta.visible === false) return false;
    if (!includeLocked && meta.locked) return false;
    return true;
  });
}

const {
  alignmentButtons,
  distributeButtons,
  alignSelected,
  distributeSelected,
} = useFlowArrangeCommands({
  lf,
  showMessage,
  getSelectedNodeModelsFiltered,
});

function getSelectedNodeModels() {
  const graphModel = lf.value?.graphModel;
  if (!graphModel) return [];
  return [...graphModel.selectNodes];
}

function collectGroupNodeIds(models: BaseNodeModel[]) {
  const graphModel = lf.value?.graphModel;
  if (!graphModel) return [];
  const ids = new Set<string>();
  models.forEach((model) => {
    const meta = ensureMeta(
      (model.getProperties?.() as any)?.meta ??
        (model as any)?.properties?.meta,
    );
    if (meta.locked) return;
    if (meta.groupId) {
      graphModel.nodes.forEach((node) => {
        const peerMeta = ensureMeta(
          (node.getProperties?.() as any)?.meta ??
            (node as any)?.properties?.meta,
        );
        if (peerMeta.groupId === meta.groupId && !peerMeta.locked) {
          ids.add(node.id);
        }
      });
    } else {
      ids.add(model.id);
    }
  });
  return Array.from(ids);
}

function moveSelectedNodes(deltaX: number, deltaY: number) {
  const graphModel = lf.value?.graphModel;
  if (!graphModel) return;
  const targets = collectGroupNodeIds(getSelectedNodeModelsFiltered());
  if (!targets.length) return;
  graphModel.moveNodes(targets, deltaX, deltaY);
}

// ========== 删除操作 ==========
function deleteSelectedElements(event?: KeyboardEvent) {
  if (shouldSkipShortcut(event)) return true;
  const lfInstance = lf.value;
  if (!lfInstance) return true;

  const { edges } = lfInstance.getSelectElements(true);
  const nodes = getSelectedNodeModelsFiltered({
    includeHidden: false,
    includeLocked: true,
  });
  const lockedNodes = nodes.filter(
    (node) => ensureMeta((node as any).properties?.meta).locked,
  );
  edges.forEach((edge) => edge.id && lfInstance.deleteEdge(edge.id));
  nodes
    .filter((node) => {
      const meta = ensureMeta((node as any).properties?.meta);
      return !meta.locked && meta.visible !== false;
    })
    .forEach((node) => node.id && lfInstance.deleteNode(node.id));

  if (lockedNodes.length) {
    showMessage("warning", t("flowEditor.message.lockedNodesSkipped"));
  }
  updateSelectedCount();
  selectedNode.value = null;
  return false;
}

function deleteNode(nodeId: string) {
  const lfInstance = lf.value;
  if (!lfInstance) return;
  const node = lfInstance.getNodeModelById(nodeId);
  if (!node) return;

  const meta = ensureMeta((node as any).properties?.meta);
  if (meta.locked) {
    showMessage("warning", t("flowEditor.message.nodeLockedCannotDelete"));
    return;
  }

  lfInstance.deleteNode(nodeId);
}

function toggleLockSelected(event?: KeyboardEvent) {
  if (shouldSkipShortcut(event)) return true;
  const models = getSelectedNodeModels();
  if (!models.length) {
    showMessage("info", t("flowEditor.message.selectNodeToToggleLock"));
    return true;
  }
  const hasUnlocked = models.some(
    (model) => !ensureMeta((model.getProperties?.() as any)?.meta).locked,
  );
  models.forEach((model) => {
    updateNodeMeta(model, (meta) => ({
      ...meta,
      locked: hasUnlocked ? true : false,
    }));
  });
  return false;
}

function toggleVisibilitySelected(event?: KeyboardEvent) {
  if (shouldSkipShortcut(event)) return true;
  const models = getSelectedNodeModelsFiltered({ includeLocked: true });
  if (!models.length) {
    showMessage("info", t("flowEditor.message.selectNodeToToggleVisibility"));
    return true;
  }
  const hasVisible = models.some(
    (model) =>
      ensureMeta((model.getProperties?.() as any)?.meta).visible !== false,
  );
  models.forEach((model) => {
    updateNodeMeta(model, (meta) => ({
      ...meta,
      visible: !hasVisible ? true : false,
    }));
  });
  if (hasVisible) {
    selectedNode.value = null;
  }
  updateSelectedCount();
  return false;
}

function showAllNodes() {
  const lfInstance = lf.value;
  if (!lfInstance) return;
  let changed = 0;
  lfInstance.graphModel?.nodes.forEach((model: BaseNodeModel) => {
    const props =
      (model.getProperties?.() as any) ?? (model as any)?.properties ?? {};
    const meta = ensureMeta(props.meta);
    if (meta.visible === false) {
      meta.visible = true;
      lfInstance.setProperties(model.id, { ...props, meta });
      applyMetaToModel(model, meta);
      changed += 1;
    }
  });
  if (changed > 0) {
    showMessage(
      "success",
      t("flowEditor.message.showAllSuccess", { count: changed }),
    );
  } else {
    showMessage("info", t("flowEditor.message.noHiddenNodes"));
  }
  updateSelectedCount();
}

function groupSelectedNodes(event?: KeyboardEvent) {
  if (shouldSkipShortcut(event)) return true;
  const models = getSelectedNodeModelsFiltered();
  if (models.length < 2) {
    showMessage("warning", t("flowEditor.message.groupNeedTwo"));
    return true;
  }
  const groupId = `group_${Date.now().toString(36)}`;
  models.forEach((model) => {
    updateNodeMeta(model, (meta) => ({ ...meta, groupId }));
  });
  scheduleGroupRuleValidation();
  return false;
}

function ungroupSelectedNodes(event?: KeyboardEvent) {
  if (shouldSkipShortcut(event)) return true;
  const models = getSelectedNodeModels();
  if (!models.length) {
    showMessage("info", t("flowEditor.message.selectNodeToUngroup"));
    return true;
  }
  models.forEach((model) => {
    updateNodeMeta(model, (meta) => {
      const nextMeta = { ...meta };
      delete nextMeta.groupId;
      return nextMeta;
    });
  });
  scheduleGroupRuleValidation();
  return false;
}

function handleArrowMove(
  direction: "left" | "right" | "up" | "down",
  event?: KeyboardEvent,
) {
  if (shouldSkipShortcut(event)) return true;
  const step =
    (event?.shiftKey ? MOVE_STEP_LARGE : MOVE_STEP) *
    (direction === "left" || direction === "up" ? -1 : 1);
  if (direction === "left" || direction === "right") {
    moveSelectedNodes(step, 0);
  } else {
    moveSelectedNodes(0, step);
  }
  return false;
}

function handleNodeDrag(args: {
  data: NodeData;
  deltaX: number;
  deltaY: number;
}) {
  const { data, deltaX, deltaY } = args;
  if (!deltaX && !deltaY) return;
  const graphModel = lf.value?.graphModel;
  if (!graphModel) return;
  const model = graphModel.getNodeModelById(data.id);
  if (!model) return;
  const targets = collectGroupNodeIds([model]).filter((id) => id !== model.id);
  if (!targets.length) return;
  graphModel.moveNodes(targets, deltaX, deltaY);
}

function updateSelectedCount(model?: GraphModel) {
  const lfInstance = lf.value;
  const graphModel = model ?? lfInstance?.graphModel;
  selectedCount.value = graphModel?.selectNodes.length ?? 0;
}

function applySelectionSelect(enabled: boolean) {
  const lfInstance = lf.value as any;
  if (!lfInstance) return;
  if (enabled) {
    lfInstance.openSelectionSelect?.();
  } else {
    lfInstance.closeSelectionSelect?.();
  }
}

function applySnapGrid(enabled: boolean) {
  const lfInstance = lf.value;
  if (!lfInstance) return;
  lfInstance.updateEditConfig({ snapGrid: enabled });
}

function applyKeyboardEnabled(enabled: boolean) {
  const lfInstance = lf.value as any;
  if (!lfInstance?.keyboard) return;
  if (enabled) {
    lfInstance.keyboard.enable?.(true);
    return;
  }
  lfInstance.keyboard.disable?.();
}

onMounted(() => {
  mountGroupRuleOrchestrator();
  disposeFlowEditorRuntime = mountFlowEditorRuntime({
    lf,
    containerRef,
    logicFlowScope,
    enableLabel: props.enableLabel,
    configSnapGridEnabled: props.configSnapGridEnabled,
    configSnaplineEnabled: props.configSnaplineEnabled,
    configKeyboardEnabled: props.configKeyboardEnabled,
    snaplineEnabled,
    snapGridEnabled,
    selectionEnabled,
    selectedNode,
    bringToFront,
    bringForward,
    sendBackward,
    sendToBack,
    deleteNode,
    deleteSelectedElements,
    groupSelectedNodes,
    ungroupSelectedNodes,
    toggleLockSelected,
    toggleVisibilitySelected,
    handleArrowMove,
    normalizeNodeModel,
    scheduleGroupRuleValidation,
    emitGraphDataChange,
    sanitizeGraphLabels,
    updateSelectedCount,
    normalizeAllNodes,
    logClipboardDebug,
    applyKeyboardEnabled,
    applySelectionSelect,
    updateHistoryAvailability: (undo, redo) => {
      canUndo.value = undo;
      canRedo.value = redo;
    },
    updateZoomPercent: (scale) => {
      zoomPercent.value = Math.round(scale * 100);
    },
  });
  mountCanvasInteraction();
});

watch(selectionEnabled, (enabled) => {
  applySelectionSelect(enabled);
});

watch(snapGridEnabled, (enabled) => {
  applySnapGrid(enabled);
});

watch(snaplineEnabled, (enabled) => {
  const lfInstance = lf.value as any;
  if (!lfInstance) return;
  if (!enabled) {
    lfInstance.snaplineModel?.clearSnapline?.();
  }
});

watch(
  () => props.configSnapGridEnabled,
  (enabled) => {
    snapGridEnabled.value = enabled;
  },
);

watch(
  () => props.configSnaplineEnabled,
  (enabled) => {
    snaplineEnabled.value = enabled;
  },
);

watch(
  () => props.configKeyboardEnabled,
  (enabled) => {
    applyKeyboardEnabled(enabled);
  },
);

watch(
  () => props.height,
  () => {
    nextTick(() => {
      resizeCanvas();
    });
  },
);

// A field located from the sidebar is already selected by LogicFlow.
// Synchronize the inspector without synthesizing a canvas click.
function inspectNode(id: string) {
  selectedNode.value = lf.value?.getNodeModelById(id)?.getData() ?? null;
  updateSelectedCount();
}

defineExpose({
  inspectNode,
  resizeCanvas,
});

// 销毁 LogicFlow
onBeforeUnmount(() => {
  disposeCanvasInteraction();
  disposeFlowEditorRuntime?.();
  disposeFlowEditorRuntime = null;
  disposeGroupRuleOrchestrator();
  destroyLogicFlowInstance(logicFlowScope);
  destroyCanvasSettingsScope(logicFlowScope);
  lf.value = null;
});
</script>

<style scoped>
.property-dock {
  display: contents;
}
.editor-layout {
  display: flex;
  height: 100%;
  width: 100%;
  min-width: 0;
  min-height: 0;
  flex: 1;
  overflow: hidden;
}
.flow-container {
  flex: 1;
  min-width: 0;
  min-height: 0;
  position: relative;
  overflow: hidden;
  --canvas-inset: 8px;
  --canvas-surface: var(--el-bg-color-overlay, #fff);
  --canvas-border: var(--el-border-color-light, #e4e7ed);
  --canvas-text: var(--el-text-color-primary, #303133);
  --canvas-muted: var(--el-text-color-secondary, #73767a);
  --canvas-accent: var(--el-color-primary, #409eff);
  --canvas-hover: var(--el-color-primary-light-9, #ecf5ff);
  --canvas-shadow: var(--el-box-shadow-lighter, 0 2px 8px #182b4614);
  --canvas-radius: var(--flow-radius, 5px);
  --canvas-control: var(--flow-control, 28px);
}
.flow-container--panning :deep(.lf-canvas-overlay) {
  cursor: grabbing;
}
.container {
  width: 100%;
  min-height: 0;
  background: #fff;
  height: 100%;
}
.flow-controls {
  --canvas-surface: var(--el-bg-color-overlay);
  --canvas-border: var(--el-border-color-light);
  --canvas-text: var(--el-text-color-primary);
  --canvas-muted: var(--el-text-color-secondary);
  --canvas-accent: var(--el-color-primary);
  --canvas-hover: var(--el-color-primary-light-9);
  position: absolute;
  inset-block-start: var(--canvas-inset);
  inset-inline-end: var(--canvas-inset);
  z-index: 10;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 4px;
  width: max-content;
  max-width: calc(100% - 2 * var(--canvas-inset));
  max-height: calc(100% - 48px);
  pointer-events: none;
}
.viewport-toolbar,
.arrange-panel,
.flow-container :deep(.lf-menu) {
  box-sizing: border-box;
  background: var(--canvas-surface);
  border: 1px solid var(--canvas-border);
  border-radius: var(--canvas-radius);
  box-shadow: var(--canvas-shadow);
  color: var(--canvas-text);
  font-size: var(--flow-text, 13px);
}
.viewport-toolbar,
.arrange-panel {
  max-width: 100%;
  pointer-events: auto;
}
.viewport-toolbar {
  flex: none;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 4px;
  padding: 4px;
}
.canvas-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  box-sizing: border-box;
  height: var(--canvas-control);
  padding: 0 8px;
  border: 1px solid transparent;
  border-radius: var(--canvas-radius);
  background: transparent;
  color: var(--canvas-text);
  font: inherit;
  font-size: var(--flow-text, 13px);
  line-height: 1;
  cursor: pointer;
}
.canvas-button:hover:enabled,
.canvas-button[aria-expanded="true"] {
  background: var(--canvas-hover);
  color: var(--canvas-accent);
}
.canvas-button:focus-visible,
.problem-item:focus-visible {
  outline: 1px solid var(--canvas-accent);
  outline-offset: -1px;
}
.canvas-button:disabled {
  color: var(--el-text-color-disabled, #a8abb2);
  cursor: not-allowed;
}
.canvas-button svg {
  flex: none;
  width: 16px;
  height: 16px;
}
.canvas-icon {
  width: var(--canvas-control);
  padding: 0;
}
.zoom-value {
  width: 52px;
  font-variant-numeric: tabular-nums;
}
.toolbar-divider {
  width: 1px;
  height: 16px;
  background: var(--canvas-border);
}
.arrange-panel {
  width: 320px;
  min-height: 0;
  overflow: auto;
  display: grid;
  gap: 8px;
  padding: 8px;
}
.control-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 8px;
}
.arrange-status {
  justify-content: space-between;
}
.arrange-section {
  display: grid;
  gap: 4px;
  padding-top: 8px;
  border-top: 1px solid var(--canvas-border);
}
.control-label {
  font-weight: 600;
}
.control-buttons {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
.control-button {
  border-color: var(--canvas-border);
}
.control-toggle {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: var(--canvas-control);
  cursor: pointer;
}
.control-toggle input {
  margin: 0;
  accent-color: var(--canvas-accent);
}
.control-hint {
  color: var(--canvas-muted);
  font-size: var(--flow-small, 12px);
}
.problems-dock {
  position: absolute;
  inset: auto 0 0;
  z-index: 11;
  display: flex;
  flex-direction: column;
  max-height: 65%;
  pointer-events: none;
}
.problems-dock-bar {
  display: flex;
  flex: none;
  align-items: center;
  gap: 4px;
  min-height: calc(var(--canvas-control) + 4px);
  padding: 0 var(--canvas-inset);
  background: var(--canvas-surface);
  border-top: 1px solid var(--canvas-border);
  pointer-events: auto;
}
.problems-dock-bar :deep(.card-action-trigger) {
  min-height: var(--canvas-control);
  margin: 0;
  border-radius: var(--canvas-radius);
  font-size: var(--flow-text, 13px);
}
.problems-badge {
  min-width: 18px;
  padding: 0 4px;
  box-sizing: border-box;
  background: var(--el-fill-color-light, #f5f7fa);
  border-radius: 4px;
  color: var(--canvas-muted);
  font-size: var(--flow-small, 12px);
  line-height: 18px;
  text-align: center;
  font-variant-numeric: tabular-nums;
}
.problems-badge.has-warnings,
.problem-severity {
  background: var(--el-color-warning-light-9, #fdf6ec);
  color: var(--el-color-warning-dark-2, #9a6218);
}
.problems-panel {
  height: 220px;
  min-height: 0;
  background: var(--canvas-surface);
  border-top: 1px solid var(--canvas-border);
  box-shadow: var(--canvas-shadow);
  display: flex;
  flex-direction: column;
  pointer-events: auto;
}
.problems-header {
  display: flex;
  flex: 0 0 32px;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 0 12px;
  border-bottom: 1px solid var(--canvas-border);
  color: var(--canvas-text);
  font-size: var(--flow-text, 13px);
  font-weight: 600;
}
.problems-header span + span,
.problems-empty,
.problem-meta {
  color: var(--canvas-muted);
  font-size: var(--flow-small, 12px);
  font-weight: 400;
}
.problems-empty {
  flex: 1;
  display: grid;
  place-items: center;
}
.problems-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
}
.problem-item {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  width: 100%;
  padding: 8px 12px;
  border: 0;
  border-bottom: 1px solid var(--canvas-border);
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: start;
  cursor: pointer;
}
.problem-item:hover,
.problem-item:focus-visible {
  background: var(--canvas-hover);
}
.problem-severity {
  flex: none;
  border-radius: 4px;
  padding: 0 4px;
  font-size: var(--flow-small, 12px);
  line-height: 20px;
}
.problem-content {
  min-width: 0;
  overflow-wrap: anywhere;
}
.problem-message {
  display: block;
  color: var(--canvas-text);
  font-size: var(--flow-text, 13px);
  line-height: 1.4;
}
.problem-meta {
  display: block;
  margin-top: 4px;
  line-height: 1.3;
}
.flow-container :deep(.lf-menu) {
  width: max-content;
  min-width: min(144px, 100% - 8px);
  max-width: calc(100% - 8px);
  max-height: calc(100% - 8px);
  margin: 0;
  padding: 4px;
  overflow: auto;
}
.flow-container :deep(.lf-menu > .lf-menu-item) {
  box-sizing: border-box;
  min-height: var(--canvas-control);
  padding: 4px 8px;
  border-radius: var(--canvas-radius);
  font-size: var(--flow-text, 13px);
  line-height: 1.3;
}
.flow-container :deep(.lf-menu-item:not(.lf-menu-item__disabled):hover) {
  background: var(--canvas-hover);
  color: var(--canvas-accent);
}
.flow-container :deep(.lf-menu > .flow-menu-divider) {
  min-height: 0;
  height: 1px;
  margin: 4px;
  padding: 0;
  border-radius: 0;
  background: var(--canvas-border);
  cursor: default !important;
}
.flow-container :deep(.lf-menu > .flow-menu-hint) {
  background: transparent;
  color: var(--canvas-muted);
  font-size: var(--flow-small, 12px);
  cursor: default !important;
}

.snapline-disabled .lf-snapline {
  display: none;
}
</style>
