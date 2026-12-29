<script setup lang="ts">
import type { ElementBinding } from "@/types/gameWorkspace";
import { computed, inject, onBeforeUnmount, ref, useSlots, watch } from "vue";
import PropertyRulePanel from "./panels/PropertyRulePanel.vue";
import ImagePanel from "./panels/ImagePanel.vue";
import NodeGeometryPanel from "./panels/NodeGeometryPanel.vue";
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
import { templateAuthoringEnabled as defaultAuthoring } from "@/utils/templateAuthoring";
import {
  canEditTeamField,
  isAssetNameLabel,
  sameResourceBinding,
  supportsTeamField,
  teamFieldForBinding,
} from "@/utils/templateFieldAuthoring";

const designTab = inject("flow-design-tab", ref(false));
const templateAuthoringEnabled = computed(
  () => defaultAuthoring || designTab.value,
);
const logicFlowScope = useLogicFlowScope();
const { t } = useSafeI18n();
const MIN_PANEL_WIDTH = 240;
const MAX_PANEL_WIDTH = 460;
const DEFAULT_PANEL_WIDTH = 280;

const props = withDefaults(
  defineProps<{
    height?: string;
    node?: GraphNode | null;
    initialWidth?: number;
    binding?: ElementBinding;
    previewTeamTemplate?: (id: string) => void;
  }>(),
  { height: "100%", node: null },
);

const selectedNode = computed(() => props.node);
const activeBinding = computed(() =>
  props.binding?.id === selectedNode.value?.id ? props.binding : undefined,
);
const panelWidth = ref(props.initialWidth ?? DEFAULT_PANEL_WIDTH);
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

const slots = useSlots();
const activeTab = ref("game");
const relatedOpen = ref(true);
const panelMap: Record<string, any> = {
  propertySelect: PropertyRulePanel,
  imageNode: ImagePanel,
  vectorNode: VectorPanel,
  "dynamic-group": DynamicGroupPanel,
};

const nodeTypeLabelKeys: Record<string, string> = {
  rect: "flow.components.rect.name",
  ellipse: "flow.components.ellipse.name",
  "dynamic-group": "flow.components.dynamicGroup.name",
  assetSelector: "flow.components.assetSelector.name",
  imageNode: "flow.components.image.name",
  propertySelect: "yys.selector.dialogTitle",
  textNode: "flow.components.text.name",
  vectorNode: "flow.components.vector.name",
};
const nodeTypeLabel = computed(() => {
  const key = nodeTypeLabelKeys[nodeType.value];
  return key ? t(key) : nodeType.value;
});

const panelComponent = computed(() => panelMap[nodeType.value] || null);
const fieldNode = selectedNode;
const showFieldEditor = computed(
  () =>
    templateAuthoringEnabled.value &&
    fieldNode.value &&
    canEditTeamField(fieldNode.value),
);
const showInlineTextStyle = computed(() => {
  const node = fieldNode.value;
  if (
    !showFieldEditor.value ||
    !node ||
    node.type !== "textNode" ||
    isAssetNameLabel(node)
  )
    return false;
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
    // Inspecting another part of a team should keep the active style tab.
    if (slots.binding) return;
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
  return !!activeBinding.value || kind === "asset" || kind === "guide";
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
      <slot name="header" />
    </div>

    <p v-if="!selectedNode" class="no-selection">
      {{ t("flow.property.empty.selectNode") }}
    </p>

    <div
      v-else
      class="property-content"
      :class="{ 'with-binding': !!$slots.binding }"
    >
      <NodeGeometryPanel :key="selectedNode.id" :node="selectedNode" />
      <slot name="binding" />
      <el-tabs v-model="activeTab" class="property-tabs">
        <el-tab-pane :label="t('flow.property.tab.game')" name="game">
          <div
            v-if="!activeBinding && showFieldEditor && fieldNode"
            :key="fieldNode.id"
            class="property-section binding-section"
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
              class="flow-action try-field"
              size="small"
              @click="previewTeamTemplate(fieldNode.id)"
            >
              试套这个字段
            </el-button>
            <p v-if="fieldError" class="field-error" role="status">
              {{ fieldError }}
            </p>
          </div>

          <section v-if="supportsTypeSwitch" class="property-section">
            <h4 class="section-header">{{ t("assetPanel.title") }}</h4>
            <div class="property-item property-item--inline">
              <div class="property-label">
                {{ t("flow.property.label.assetType") }}
              </div>
              <el-select
                popper-class="onmyoji-flow-popper"
                v-model="currentAssetLibrary"
                size="small"
                :aria-label="t('flow.property.label.assetType')"
                :placeholder="t('flow.property.placeholder.assetType')"
                :disabled="assetLibraryLocked"
              >
                <el-option
                  v-for="lib in ASSET_LIBRARIES"
                  :key="lib.id"
                  :label="getAssetLibraryLabel(lib.id)"
                  :value="lib.id"
                />
              </el-select>
            </div>
            <AssetSelectorPanel :node="selectedNode" :binding="activeBinding" />
          </section>

          <details
            v-else-if="showInlineTextStyle && !activeBinding"
            :key="`text-content-${selectedNode.id}`"
            class="property-section panel-details"
          >
            <summary>{{ t("flow.text.content") }}</summary>
            <TextPanel :node="selectedNode" />
          </details>
          <TextPanel
            v-else-if="selectedNode.type === 'textNode'"
            :key="selectedNode.id"
            :node="selectedNode"
            :read-only="!!activeBinding"
          />
          <component
            v-else-if="panelComponent"
            :is="panelComponent"
            :key="selectedNode.id"
            :node="selectedNode"
          />
          <p v-else class="property-section property-note">
            {{ t("flow.property.value.none") }}
          </p>
          <details class="property-section panel-details">
            <summary>{{ t("flow.property.section.basic") }}</summary>
            <dl class="node-info">
              <div>
                <dt>{{ t("flow.property.label.nodeType") }}</dt>
                <dd>{{ nodeTypeLabel }}</dd>
              </div>
              <div>
                <dt>{{ t("flow.property.label.nodeId") }}</dt>
                <dd>{{ selectedNode.id }}</dd>
              </div>
            </dl>
          </details>
          <details
            v-if="activeBinding && $slots['content-editor']"
            class="property-section panel-details related-editor"
            :open="relatedOpen"
            @toggle="
              relatedOpen = ($event.currentTarget as HTMLDetailsElement).open
            "
          >
            <summary>关联编辑</summary>
            <slot name="content-editor" />
          </details>
        </el-tab-pane>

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
.property-panel {
  --el-border-radius-base: var(--flow-radius, 5px);
  --el-component-size-small: var(--flow-control, 28px);
  --el-font-size-base: var(--flow-text, 13px);

  display: flex;
  flex: none;
  flex-direction: column;
  position: relative;
  min-height: 0;
  overflow: hidden;
  background: var(--el-bg-color, #fff);
  border-inline-start: 1px solid var(--el-border-color-light, #ebeef5);
  color: var(--el-text-color-primary, #303133);
  font-size: var(--flow-text, 13px);
  line-height: 1.45;
}

.panel-header {
  display: flex;
  flex: none;
  align-items: center;
  box-sizing: border-box;
  height: var(--flow-panel-head, 40px);
  padding-inline: 12px;
  border-block-end: 1px solid var(--el-border-color-light, #ebeef5);
}

.panel-header h3 {
  flex: none;
  margin: 0;
  font-size: var(--flow-heading, 14px);
  font-weight: 600;
}

.no-selection {
  margin: 0;
  padding: 16px 12px;
  color: var(--el-text-color-secondary, #909399);
}

.property-content,
.property-tabs {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;
}

.property-tabs {
  --el-tabs-header-height: var(--flow-control, 28px);
}

.property-tabs :deep(.el-tabs__header) {
  flex: none;
  margin: 0;
}

.property-tabs :deep(.el-tabs__nav-scroll) {
  padding-inline: 12px;
}

.property-tabs :deep(.el-tabs__nav-wrap::after) {
  height: 1px;
  background: var(--el-border-color-light, #ebeef5);
}

.property-tabs :deep(.el-tabs__item) {
  padding-inline: 8px;
  font-size: var(--flow-text, 13px);
}

.property-tabs :deep(.el-tabs__content) {
  flex: 1;
  min-height: 0;
  overflow: auto;
}

.property-content :deep(.property-section) {
  min-width: 0;
  margin: 0;
  padding: 12px;
  border-block-end: 1px solid var(--el-border-color-light, #ebeef5);
}

.property-content.with-binding :deep(.geometry-panel) {
  padding-bottom: 8px;
  border-bottom: 0;
}

.property-content :deep(.section-header) {
  margin: 0;
  font-size: var(--flow-text, 13px);
  font-weight: 600;
}

.property-content :deep(.property-item) {
  display: grid;
  gap: 4px;
  min-width: 0;
  margin-block-start: 8px;
}

.property-content :deep(.property-item--inline) {
  grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
  align-items: center;
  gap: 8px;
}

.property-content :deep(.property-label) {
  color: var(--el-text-color-regular, #606266);
}

.property-content :deep(.property-pair) {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  align-items: center;
  gap: 4px;
}

.property-content :deep(.property-pair > span) {
  color: var(--el-text-color-secondary, #909399);
}

.property-content :deep(.el-select),
.property-content :deep(.el-input-number) {
  width: 100%;
  min-width: 0;
}

.property-content :deep(.el-input--small),
.property-content :deep(.el-select__wrapper),
.property-content :deep(.el-button),
.property-content :deep(.el-radio-button__inner) {
  font-size: var(--flow-text, 13px);
}

.property-content :deep(.el-select__wrapper) {
  min-height: var(--flow-control, 28px);
}

.property-content :deep(.el-radio-button__inner) {
  display: inline-flex;
  height: var(--flow-control, 28px);
  align-items: center;
}

.property-content :deep(.el-input-number.is-controls-right .el-input__wrapper) {
  padding-inline: 8px 28px;
}

.property-content
  :deep(
    .el-input-number--small.is-controls-right
      :is(.el-input-number__increase, .el-input-number__decrease)
  ) {
  --el-input-number-controls-height: calc(var(--flow-control, 28px) / 2 - 1px);
}

.property-content :deep(.el-color-picker) {
  width: var(--flow-control, 28px);
  height: var(--flow-control, 28px);
}

.property-content :deep(.el-button--small),
.property-content :deep(.el-color-picker__trigger) {
  height: var(--flow-control, 28px);
  border-radius: var(--flow-radius, 5px);
}

.property-content :deep(.el-switch) {
  justify-self: end;
}

.property-note,
.field-error {
  color: var(--el-text-color-secondary, #909399);
  font-size: var(--flow-small, 12px);
}

.property-content .binding-section {
  padding-block: 0;
}

.binding-section :deep(.team-field-binding > summary),
.binding-section :deep(.field-controls) {
  padding-inline: 0;
}

.binding-section :deep(.team-field-binding > summary > strong) {
  font-weight: 600;
}

.binding-section :deep(.field-controls select),
.binding-section :deep(.field-controls textarea) {
  min-height: var(--flow-control, 28px);
  border-radius: var(--flow-radius, 5px);
  font-size: var(--flow-text, 13px);
}

.try-field,
.field-error {
  margin: 0 0 8px;
}

.field-error {
  color: var(--el-color-danger, #f56c6c);
}

.property-content .panel-details {
  padding-block: 0;
}

.property-content .related-editor[open] {
  padding-block-end: 12px;
}

.panel-details > summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  list-style: none;
  padding-block: 8px;
  cursor: pointer;
  font-weight: 600;
}

.panel-details > summary::-webkit-details-marker {
  display: none;
}

.panel-details > summary::after {
  content: "";
  width: 6px;
  height: 6px;
  margin-inline-end: 5px;
  border-inline-end: 1.5px solid currentColor;
  border-block-end: 1.5px solid currentColor;
  transform: translateY(-2px) rotate(45deg);
}

.panel-details[open] > summary::after {
  transform: translateY(2px) rotate(225deg);
}

.panel-details > summary:focus-visible {
  color: var(--el-color-primary);
}

.panel-details :deep(.property-section) {
  padding: 0 0 8px;
  border: 0;
}

.panel-details :deep(.section-header) {
  display: none;
}

.node-info {
  display: grid;
  gap: 8px;
  margin: 0;
  padding-block-end: 8px;
  font-size: var(--flow-small, 12px);
}

.node-info > div {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 8px;
}

.node-info dt {
  color: var(--el-text-color-regular, #606266);
}

.node-info dd {
  margin: 0;
  text-align: end;
  overflow-wrap: anywhere;
  user-select: text;
}

.resize-handle {
  position: absolute;
  inset-block: 0;
  inset-inline-start: 0;
  width: 6px;
  cursor: col-resize;
  z-index: 20;
}

.resize-handle::before {
  content: "";
  position: absolute;
  inset-block: 0;
  inset-inline-start: 0;
  width: 2px;
}

.resize-handle:hover::before,
.property-panel.is-resizing .resize-handle::before {
  background: var(--el-color-primary);
}

@media (max-width: 720px) {
  .property-panel {
    --el-component-size-small: 36px;
    --flow-control: 36px;
  }

  .property-tabs {
    --el-tabs-header-height: 36px;
  }

  .binding-section :deep(.field-controls select),
  .binding-section :deep(.field-controls textarea),
  .property-content :deep(.el-input__inner),
  .property-content :deep(.el-textarea__inner) {
    font-size: 16px;
  }

  .panel-details > summary {
    padding-block: 12px;
  }
}
</style>
