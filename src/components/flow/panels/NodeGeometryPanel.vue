<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, shallowRef, watch } from "vue";
import { EventType } from "@logicflow/core";
import { updateConnectedAnchors } from "@/utils/nodeGeometry";
import { getLogicFlowInstance, useLogicFlowScope } from "@/ts/useLogicFlow";
import { useSafeI18n } from "@/ts/useSafeI18n";
import type { GraphNode, NodeProperties } from "@/ts/schema";
import { isAssetNameLabel } from "@/utils/templateFieldAuthoring";
import { longMinimum, setLongMinimumEvent } from "@/utils/longSectionCanvas";

const props = defineProps<{ node: GraphNode }>();
const scope = useLogicFlowScope();
const { t } = useSafeI18n();
const sizeNodeTypes = new Set([
  "rect",
  "ellipse",
  "textNode",
  "imageNode",
  "vectorNode",
  "assetSelector",
  "propertySelect",
]);
const positionFields = [
  { key: "x", label: "X", description: "中心 X" },
  { key: "y", label: "Y", description: "中心 Y" },
] as const;
const sizeFields = ["width", "height"] as const;
type Field =
  | (typeof positionFields)[number]["key"]
  | (typeof sizeFields)[number];

const geometry = shallowRef<{
  x: number;
  y: number;
  width: number;
  height: number;
  minimum: number;
  locked: boolean;
  isAssetLabel: boolean;
} | null>(null);
const fields = computed(() => {
  const dimensions = sizeFields.map((key) => {
    const label = t(`nodeSize.${key}`);
    return { key, label, description: label };
  });
  return geometry.value?.isAssetLabel
    ? dimensions
    : [...positionFields, ...dimensions];
});

function syncGeometry() {
  const model = getLogicFlowInstance(scope)?.getNodeModelById?.(props.node.id);
  if (!model || !sizeNodeTypes.has(model.type)) {
    geometry.value = null;
    return;
  }
  const { x, y, width, height } = model;
  const properties = model.getProperties() as NodeProperties;
  geometry.value = {
    x,
    y,
    width,
    height,
    minimum: model.type === "textNode" ? longMinimum(properties.meta) : 0,
    locked: properties.meta?.locked === true,
    isAssetLabel: isAssetNameLabel({
      id: model.id,
      type: model.type,
      properties,
    }),
  };
}

watch(() => props.node, syncGeometry, { immediate: true });

const geometryEvents = [
  EventType.NODE_PROPERTIES_CHANGE,
  EventType.NODE_PROPERTIES_DELETE,
  EventType.NODE_DRAG,
  EventType.NODE_DROP,
  EventType.NODE_RESIZE,
  EventType.NODE_DELETE,
  EventType.HISTORY_CHANGE,
  EventType.GRAPH_RENDERED,
  "selection:drag",
].join(",");
let removeListeners: (() => void) | undefined;
onMounted(() => {
  const lf = getLogicFlowInstance(scope);
  lf?.on?.(geometryEvents, syncGeometry);
  removeListeners = () => lf?.off?.(geometryEvents, syncGeometry);
  syncGeometry();
});
onBeforeUnmount(() => removeListeners?.());

// Only the standalone long sheet handles this request. Other node types and
// embedded canvases retain the normal fixed-size geometry controls.
function requestMinimum(minimum?: number) {
  const lf = getLogicFlowInstance(scope);
  const model = lf?.getNodeModelById(props.node.id);
  if (!lf || model?.type !== "textNode" || geometry.value?.locked) return false;
  const request = { model, minimum, handled: false };
  lf.graphModel?.eventCenter?.emit(setLongMinimumEvent, request);
  if (request.handled) syncGeometry();
  return request.handled;
}

// A generated position such as 663.9749999999999 should fit the field.
// Suppress only arithmetic noise, leaving authored precision and the model intact.
function displayValue(value: number) {
  const rounded = Math.round(value * 1e6) / 1e6;
  return Math.abs(value - rounded) <= Number.EPSILON * Math.abs(value) * 4
    ? rounded
    : value;
}

function updateField(key: Field, event: Event) {
  const input = event.currentTarget as HTMLInputElement;
  const value = input.valueAsNumber;
  const lf = getLogicFlowInstance(scope);
  const model = lf?.getNodeModelById?.(props.node.id);
  if (!lf || !model || !sizeNodeTypes.has(model.type)) return;
  const properties = model.getProperties() as NodeProperties;
  const isPosition = key === "x" || key === "y";
  const isAssetLabel = isAssetNameLabel({
    id: model.id,
    type: model.type,
    properties,
  });
  if (
    properties.meta?.locked ||
    !Number.isFinite(value) ||
    (isPosition ? isAssetLabel : value < 1)
  ) {
    input.value = String(displayValue(model[key]));
    return;
  }
  if (value === model[key]) return;
  if (key === "height" && requestMinimum(value)) {
    input.value = String(model.height);
    return;
  }

  if (isPosition) {
    const delta = value - model[key];
    if (Number.isFinite(delta))
      lf.graphModel.moveNodes(
        [model.id],
        key === "x" ? delta : 0,
        key === "y" ? delta : 0,
      );
  } else {
    const width = key === "width" ? value : model.width;
    const height = key === "height" ? value : model.height;
    const size = {
      width,
      height,
      style: { ...properties.style, width, height },
    };
    // LogicFlow's ellipse model derives full dimensions from its two radii.
    const radii =
      model.type === "ellipse" ? { rx: width / 2, ry: height / 2 } : null;
    if (radii) {
      Object.assign(model, radii);
    } else {
      model[key] = value;
    }
    updateConnectedAnchors(model, lf.getNodeEdges(model.id));
    lf.setProperties(model.id, { ...size, ...radii });
  }

  input.value = String(displayValue(model[key]));
  syncGeometry();
}
</script>

<template>
  <section
    v-if="geometry"
    class="property-section geometry-panel"
    aria-label="位置与尺寸"
  >
    <label
      v-for="{ key, label, description } in fields"
      :key="key"
      class="geometry-field"
    >
      <span :title="description">{{ label }}</span>
      <input
        type="number"
        step="any"
        :min="key === 'width' || key === 'height' ? 1 : undefined"
        :aria-label="description"
        :value="displayValue(geometry[key])"
        :disabled="geometry.locked"
        @change="updateField(key, $event)"
        @keydown.enter="($event.currentTarget as HTMLInputElement).blur()"
      />
    </label>
    <div class="height-minimum" v-if="geometry.minimum">
      <span>{{ t("nodeSize.minHeight") }} {{ geometry.minimum }} px</span>
      <button
        type="button"
        :disabled="geometry.locked"
        @click="requestMinimum()"
      >
        {{ t("nodeSize.autoHeight") }}
      </button>
    </div>
  </section>
</template>

<style scoped>
.geometry-panel {
  display: grid;
  flex: none;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px 8px;
}

.geometry-field {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 6px;
  color: var(--el-text-color-regular, #606266);
}

.geometry-field input {
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  height: var(--flow-control, 28px);
  padding-inline: 6px;
  border: 1px solid var(--el-border-color, #dcdfe6);
  border-radius: var(--flow-radius, 5px);
  background: var(--el-fill-color-blank, #fff);
  color: var(--el-text-color-primary, #303133);
  font: inherit;
}

.geometry-field input:focus-visible {
  border-color: var(--el-color-primary, #409eff);
  outline: 1px solid var(--el-color-primary, #409eff);
}

.geometry-field input:disabled {
  background: var(--el-disabled-bg-color, #f5f7fa);
  color: var(--el-disabled-text-color, #a8abb2);
}
.height-minimum {
  grid-column: 1/-1;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 5px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.height-minimum button {
  background: none;
  border: 0;
  padding: 2px;
  color: var(--el-color-primary);
  font: inherit;
  cursor: pointer;
}

@media (max-width: 720px) {
  .geometry-field input {
    font-size: 16px;
  }
}
</style>
