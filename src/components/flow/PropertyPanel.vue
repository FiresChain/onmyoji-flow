<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import PropertyRulePanel from "./panels/PropertyRulePanel.vue";
import ImagePanel from "./panels/ImagePanel.vue";
import TextPanel from "./panels/TextPanel.vue";
import StylePanel from "./panels/StylePanel.vue";
import AssetSelectorPanel from "./panels/AssetSelectorPanel.vue";
import VectorPanel from "./panels/VectorPanel.vue";
import DynamicGroupPanel from "./panels/DynamicGroupPanel.vue";
import TeamFieldBindingEditor from "@/components/templates/TeamFieldBindingEditor.vue";
import type { GraphNode, NodeProperties } from "@/ts/schema";
import { ASSET_LIBRARIES } from "@/types/nodeTypes";
import type {
  TemplateBinding,
  TemplateElementScope,
} from "@/types/teamTemplate";
import { getLogicFlowInstance, useLogicFlowScope } from "@/ts/useLogicFlow";
import { useSafeI18n } from "@/ts/useSafeI18n";
import {
  canEditTeamField,
  isAssetNameLabel,
  sameResourceBinding,
  supportsTeamField,
  teamFieldForBinding,
} from "@/utils/templateFieldAuthoring";

const logicFlowScope = useLogicFlowScope();
const { t } = useSafeI18n();
const MIN_PANEL_WIDTH = 240;
const MAX_PANEL_WIDTH = 460;
const DEFAULT_PANEL_WIDTH = 280;

const props = withDefaults(
  defineProps<{
    height?: string;
    node?: GraphNode | null;
    previewTeamTemplate?: (id: string) => void;
  }>(),
  { height: "100%", node: null },
);

const selectedNode = computed(() => props.node);
const panelWidth = ref(DEFAULT_PANEL_WIDTH);
const isResizing = ref(false);
const panelStyle = computed(() => ({
  height: props.height,
  width: `${panelWidth.value}px`,
}));
let resizeStartX = 0;
let resizeStartWidth = DEFAULT_PANEL_WIDTH;
let prevBodyCursor = "";
let prevBodyUserSelect = "";

const nodeType = computed(() => {
  if (!selectedNode.value) return "";
  return selectedNode.value.type || "default";
});

const activeTab = ref("game");

const panelMap: Record<string, any> = {
  propertySelect: PropertyRulePanel,
  imageNode: ImagePanel,
  textNode: TextPanel,
  assetSelector: AssetSelectorPanel,
  vectorNode: VectorPanel,
  "dynamic-group": DynamicGroupPanel,
};

const panelComponent = computed(() => panelMap[nodeType.value] || null);
const fieldNode = selectedNode;
const showFieldEditor = computed(
  () => fieldNode.value && canEditTeamField(fieldNode.value),
);
const showInlineTextStyle = computed(() => {
  const node = fieldNode.value;
  if (!node || node.type !== "textNode" || isAssetNameLabel(node)) return false;
  const field = node.properties.templateBinding;
  return field?.kind === "text" || field?.kind === "display";
});
const occupiedResources = computed(() => {
  const node = fieldNode.value;
  if (node?.type !== "assetSelector") return [];
  const lf = getLogicFlowInstance(logicFlowScope);
  return (lf?.graphModel.nodes || []).flatMap((item) => {
    const binding = item.properties?.templateBinding as
      | TemplateBinding
      | undefined;
    return item.id !== node.id && binding?.kind === "asset" ? [binding] : [];
  });
});
const fieldError = ref("");
watch(
  () => fieldNode.value?.id,
  () => {
    fieldError.value = "";
    const node = fieldNode.value;
    const field = node?.properties.templateBinding;
    if (
      showInlineTextStyle.value ||
      field?.kind === "asset" ||
      field?.kind === "teamQr"
    )
      activeTab.value = "game";
  },
);
const assetLibraryLocked = computed(() => {
  const kind = fieldNode.value?.properties.templateBinding?.kind;
  return kind === "asset" || kind === "guide";
});

function setCanvasField(binding: TemplateBinding) {
  fieldError.value = "";
  const node = fieldNode.value;
  const lf = getLogicFlowInstance(logicFlowScope);
  if (!lf || !node) return;
  const model = lf.getNodeModelById(node.id);
  if (!model) return;
  const properties = model.getProperties() as unknown as NodeProperties;
  const current = { id: model.id, type: model.type, properties };
  if (isAssetNameLabel(current)) return;
  if (binding.kind !== "fixed") {
    const target = teamFieldForBinding(binding)?.field;
    if (!target || !supportsTeamField(current, target)) return;
  }
  if (
    binding.kind === "asset" &&
    lf.graphModel.nodes.some(
      (item) =>
        item.id !== node.id &&
        sameResourceBinding(
          item.properties?.templateBinding as TemplateBinding,
          binding,
        ),
    )
  ) {
    fieldError.value = "此资源槽位已绑定其他画布节点。";
    return;
  }

  const next: Partial<NodeProperties> = { templateBinding: binding };
  let scope: TemplateElementScope | undefined;
  if (binding.kind === "asset") {
    const { slot, role, index } = binding;
    scope = { kind: "resource", slot, role, index };
  } else if (binding.kind === "display" && binding.slot != null) {
    scope = { kind: "member", slot: binding.slot };
  } else if (binding.kind !== "fixed") {
    scope = { kind: "team" };
  }
  if (scope) next.templateScope = scope;
  else if (properties.templateScope)
    lf.deleteProperty(node.id, "templateScope");
  if (binding.kind === "fixed" && properties.meta?.visible === false)
    next.meta = { ...properties.meta, visible: true };
  if (
    properties.templateBinding?.kind === "teamQr" &&
    binding.kind !== "teamQr"
  )
    next.image = { url: "", fit: "contain" };

  if (current.type === "assetSelector") {
    const label = lf.graphModel.nodes.find(
      (item) => item.properties?.meta?.assetNameOwnerId === current.id,
    );
    const labelBinding = label?.properties.templateBinding as
      | TemplateBinding
      | undefined;
    if (
      label &&
      (!labelBinding ||
        labelBinding.kind === "hidden" ||
        labelBinding.kind === "assetName")
    ) {
      if (binding.kind === "asset") {
        lf.setProperties(label.id, {
          templateBinding: { kind: "assetName", ownerId: current.id },
          templateScope: scope,
        });
      } else if (binding.kind === "fixed") {
        if (label.properties.templateScope)
          lf.deleteProperty(label.id, "templateScope");
        lf.setProperties(label.id, { templateBinding: { kind: "fixed" } });
      }
    }
  }
  lf.setProperties(node.id, next);
}

// 判断是否支持节点类型切换（仅资产选择器节点支持）
const supportsTypeSwitch = computed(() => nodeType.value === "assetSelector");

// 当前资产库类型
const currentAssetLibrary = computed({
  get: () => selectedNode.value?.properties?.assetLibrary || "shikigami",
  set: (value) => {
    const lf = getLogicFlowInstance(logicFlowScope);
    if (!lf || !selectedNode.value || assetLibraryLocked.value) return;

    lf.setProperties(selectedNode.value.id, {
      ...selectedNode.value.properties,
      assetLibrary: value,
      selectedAsset: null, // 切换类型时清空已选资产
    });
  },
});

const getAssetLibraryLabel = (libraryId: string) =>
  t(`assetLibrary.${libraryId}`);

const clampPanelWidth = (nextWidth: number) =>
  Math.max(MIN_PANEL_WIDTH, Math.min(MAX_PANEL_WIDTH, nextWidth));

const stopResize = () => {
  if (!isResizing.value) return;
  isResizing.value = false;
  window.removeEventListener("mousemove", handleResizeMouseMove);
  window.removeEventListener("mouseup", stopResize);
  document.body.style.cursor = prevBodyCursor;
  document.body.style.userSelect = prevBodyUserSelect;
};

const handleResizeMouseMove = (event: MouseEvent) => {
  if (!isResizing.value) return;
  const deltaX = event.clientX - resizeStartX;
  panelWidth.value = clampPanelWidth(resizeStartWidth - deltaX);
};

const handleResizeMouseDown = (event: MouseEvent) => {
  if (event.button !== 0) return;
  event.preventDefault();
  isResizing.value = true;
  resizeStartX = event.clientX;
  resizeStartWidth = panelWidth.value;
  prevBodyCursor = document.body.style.cursor;
  prevBodyUserSelect = document.body.style.userSelect;
  document.body.style.cursor = "col-resize";
  document.body.style.userSelect = "none";
  window.addEventListener("mousemove", handleResizeMouseMove);
  window.addEventListener("mouseup", stopResize);
};

onBeforeUnmount(() => {
  stopResize();
});
</script>

<template>
  <div
    class="property-panel onmyoji-flow-properties"
    :class="{ 'is-resizing': isResizing }"
    :style="panelStyle"
  >
    <div
      class="resize-handle"
      role="separator"
      aria-orientation="vertical"
      :aria-valuemin="MIN_PANEL_WIDTH"
      :aria-valuemax="MAX_PANEL_WIDTH"
      :aria-valuenow="panelWidth"
      @mousedown="handleResizeMouseDown"
    ></div>
    <div class="panel-header">
      <h3>{{ t("flow.property.title") }}</h3>
    </div>

    <div v-if="!selectedNode" class="no-selection">
      <div class="no-selection-text">
        <p>{{ t("flow.property.empty.selectNode") }}</p>
        <p class="no-selection-tip">
          {{ t("flow.property.empty.assetTip") }}
        </p>
      </div>
    </div>

    <div v-else class="property-content">
      <!-- Tab 切换 -->
      <el-tabs v-model="activeTab" class="property-tabs">
        <!-- 游戏属性 Tab -->
        <el-tab-pane :label="t('flow.property.tab.game')" name="game">
          <div
            v-if="showFieldEditor && fieldNode"
            :key="fieldNode.id"
            class="property-section"
          >
            <TeamFieldBindingEditor
              :node="fieldNode"
              :occupied-resources="occupiedResources"
              @change="setCanvasField"
            >
              <template v-if="showInlineTextStyle" #text-style>
                <StylePanel :node="fieldNode" controls="text" />
              </template>
            </TeamFieldBindingEditor>
            <el-button
              v-if="previewTeamTemplate && showInlineTextStyle"
              class="try-field"
              plain
              type="primary"
              @click="previewTeamTemplate(fieldNode.id)"
              >试套这个字段</el-button
            >
            <p v-if="fieldError" class="field-error" role="status">
              {{ fieldError }}
            </p>
          </div>

          <!-- 节点类型切换（仅资产选择器支持） -->
          <div v-if="supportsTypeSwitch" class="property-section">
            <div class="section-header">
              {{ t("flow.property.section.selectorType") }}
            </div>
            <div class="property-item">
              <div class="property-label">
                {{ t("flow.property.label.assetType") }}
              </div>
              <el-select
                popper-class="onmyoji-flow-popper"
                v-model="currentAssetLibrary"
                :aria-label="t('flow.property.label.assetType')"
                :placeholder="t('flow.property.placeholder.assetType')"
                :disabled="assetLibraryLocked"
                style="width: 100%"
              >
                <el-option
                  v-for="lib in ASSET_LIBRARIES"
                  :key="lib.id"
                  :label="getAssetLibraryLabel(lib.id)"
                  :value="lib.id"
                />
              </el-select>
            </div>
          </div>

          <!-- 特定节点属性面板 -->
          <details
            v-if="showInlineTextStyle"
            :key="`text-content-${selectedNode.id}`"
            class="property-section panel-details"
          >
            <summary>{{ t("flow.text.content") }}</summary>
            <TextPanel :node="selectedNode" />
          </details>
          <component
            v-else-if="panelComponent"
            :is="panelComponent"
            :node="selectedNode"
          />
          <div v-else class="property-section">
            <div class="section-header">
              {{ t("flow.property.section.none") }}
            </div>
            <div class="property-item">
              <div class="property-value">
                {{ t("flow.property.value.none") }}
              </div>
            </div>
          </div>
          <details class="property-section panel-details">
            <summary>{{ t("flow.property.section.basic") }}</summary>
            <dl class="node-info">
              <div>
                <dt>{{ t("flow.property.label.nodeType") }}</dt>
                <dd>{{ nodeType }}</dd>
              </div>
              <div>
                <dt>{{ t("flow.property.label.nodeId") }}</dt>
                <dd>{{ selectedNode.id }}</dd>
              </div>
            </dl>
          </details>
        </el-tab-pane>

        <!-- 图像属性 Tab -->
        <el-tab-pane :label="t('flow.property.tab.style')" name="style">
          <StylePanel
            :node="selectedNode"
            :controls="showInlineTextStyle ? 'appearance' : undefined"
          />
        </el-tab-pane>
      </el-tabs>
    </div>
  </div>
</template>

<style scoped>
.try-field {
  width: 100%;
  margin-top: 10px;
  min-height: 34px;
}
.property-panel {
  background-color: #f5f7fa;
  border-left: 1px solid #e4e7ed;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;
  position: relative;
}

.panel-header {
  padding: 10px;
  border-bottom: 1px solid #e4e7ed;
  background-color: #e4e7ed;
}

.panel-header h3 {
  margin: 0;
  font-size: 16px;
  color: #303133;
}

.no-selection {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
  color: #909399;
  font-size: 14px;
  padding: 20px;
  text-align: center;
}

.no-selection-text {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.no-selection-tip {
  font-size: 12px;
  color: #606266;
  margin: 0;
}

.property-content {
  padding: 10px;
  flex: 1;
  min-height: 0;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.property-tabs {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.property-tabs :deep(.el-tabs__content) {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
}

.property-tabs :deep(.el-tab-pane) {
  min-height: 0;
}

.property-section,
.property-tabs :deep(.el-tab-pane > .property-section) {
  margin-bottom: 8px;
  padding: 0;
  background: var(--el-fill-color-blank, #fff);
  border-radius: 6px;
  border: 1px solid var(--el-border-color, #dcdfe6);
  overflow: hidden;
}

.section-header,
.property-tabs :deep(.property-section > .section-header) {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
  padding: 8px 10px;
  background: var(--el-fill-color-light, #f5f7fa);
  border-bottom: 1px solid var(--el-border-color-light, #ebeef5);
}

.property-item,
.property-tabs :deep(.property-section > .property-item) {
  margin: 0;
  padding: 8px 10px;
  border-bottom: 1px solid var(--el-border-color-light, #ebeef5);
}

.property-item:last-child,
.property-tabs :deep(.property-section > .property-item:last-child) {
  border-bottom: none;
}

.property-label {
  font-size: 13px;
  color: #606266;
  margin-bottom: 5px;
}

.property-value {
  font-size: 14px;
  word-break: break-all;
}

.field-error {
  margin: 0 10px 10px;
  color: var(--el-color-danger, #f56c6c);
  font-size: 12px;
}

.panel-details > summary {
  padding: 8px 10px;
  color: var(--el-text-color-primary, #303133);
  font-size: 13px;
  cursor: pointer;
}

.panel-details :deep(.property-section > .section-header) {
  display: none;
}

.node-info {
  margin: 0;
  padding: 0 10px 8px;
  font-size: 12px;
}

.node-info > div {
  display: flex;
  gap: 8px;
  justify-content: space-between;
  padding-block: 6px;
  border-block-start: 1px solid var(--el-border-color-light, #ebeef5);
}

.node-info dt {
  flex: none;
  color: var(--el-text-color-regular, #606266);
}

.node-info dd {
  margin: 0;
  text-align: end;
  overflow-wrap: anywhere;
  user-select: text;
}

.property-tabs :deep(.size-inputs .el-input-number) {
  width: 100% !important;
  min-width: 0;
}

.property-tabs :deep(.upload-row) {
  display: grid;
}

.property-tabs :deep(.upload-input) {
  width: 100%;
  min-width: 0;
}

@media (max-width: 720px) {
  .panel-details > summary {
    padding-block: 13px;
  }
}

.resize-handle {
  position: absolute;
  top: 0;
  left: 0;
  width: 8px;
  height: 100%;
  cursor: col-resize;
  z-index: 20;
}

.resize-handle::before {
  content: "";
  position: absolute;
  top: 0;
  bottom: 0;
  left: 50%;
  width: 2px;
  transform: translateX(-50%);
  background: transparent;
  transition: background-color 0.2s ease;
}

.property-panel:hover .resize-handle::before,
.property-panel.is-resizing .resize-handle::before {
  background-color: #c6e2ff;
}
</style>
