<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { getLogicFlowInstance, useLogicFlowScope } from "@/ts/useLogicFlow";
import {
  extractStyleFromNode,
  normalizeNodeStyle,
  styleEquals,
} from "@/ts/nodeStyle";
import { DefaultNodeStyle, type GraphNode, type NodeStyle } from "@/ts/schema";
import { useSafeI18n } from "@/ts/useSafeI18n";

type TextStyle = NonNullable<NodeStyle["textStyle"]>;

const props = defineProps<{
  node: GraphNode;
  controls?: "text" | "appearance";
}>();
const logicFlowScope = useLogicFlowScope();
const { t } = useSafeI18n();

const style = computed(() => extractStyleFromNode(props.node));
const defaults = DefaultNodeStyle.textStyle!;
const textStyle = computed(() => ({
  fontSize: style.value.textStyle?.fontSize ?? defaults.fontSize!,
  color: style.value.textStyle?.color ?? defaults.color!,
  align: style.value.textStyle?.align ?? "left",
  verticalAlign: style.value.textStyle?.verticalAlign ?? "top",
  lineHeight: style.value.textStyle?.lineHeight ?? defaults.lineHeight!,
  fontWeight: style.value.textStyle?.fontWeight ?? defaults.fontWeight!,
}));
const radius = computed(() =>
  typeof style.value.radius === "number"
    ? style.value.radius
    : (style.value.radius?.[0] ?? 0),
);
const weights = [300, 400, 500, 600, 700];
const shadowFields = [
  { key: "blur", label: "flow.style.shadowBlur", min: 0, max: 50 },
  { key: "offsetX", label: "flow.style.shadowX", min: -100, max: 100 },
  { key: "offsetY", label: "flow.style.shadowY", min: -100, max: 100 },
] as const;

const lastOpaqueFill = ref(DefaultNodeStyle.fill!);
watch(
  [() => props.node.id, () => style.value.fill],
  ([id, fill], [previousId]) => {
    if (id !== previousId) lastOpaqueFill.value = DefaultNodeStyle.fill!;
    if (fill && fill !== "transparent") lastOpaqueFill.value = fill;
  },
  { immediate: true },
);

function applyStyle(partial: Partial<NodeStyle>) {
  const lf = getLogicFlowInstance(logicFlowScope);
  const id = props.node.id;
  const model = lf?.getNodeModelById(id);
  if (!lf || !model) return;

  const properties = model.getProperties();
  const currentStyle = normalizeNodeStyle(
    properties.style as Partial<NodeStyle> | undefined,
    {
      width: Number(properties.width) || model.width,
      height: Number(properties.height) || model.height,
    },
  );
  const mergedStyle: NodeStyle = { ...currentStyle, ...partial };
  if (partial.shadow)
    mergedStyle.shadow = { ...currentStyle.shadow, ...partial.shadow };
  if (partial.textStyle)
    mergedStyle.textStyle = { ...currentStyle.textStyle, ...partial.textStyle };

  const nextStyle = normalizeNodeStyle(mergedStyle);
  if (styleEquals(currentStyle, nextStyle)) return;
  lf.setProperties(id, {
    style: nextStyle,
    width: nextStyle.width,
    height: nextStyle.height,
  });
}

function applyFontSize(value: number | undefined) {
  if (typeof value === "number" && value >= 1 && value <= 300)
    applyStyle({ textStyle: { fontSize: value } });
}

function applyLineHeight(value: number | undefined) {
  if (typeof value === "number" && value >= 0.8 && value <= 3)
    applyStyle({ textStyle: { lineHeight: value } });
}

function setFillColor(color: string | null) {
  if (!color) return;
  if (color !== "transparent") lastOpaqueFill.value = color;
  applyStyle({ fill: color });
}
</script>

<template>
  <div
    class="style-editor"
    :class="controls === 'text' ? 'inline-style' : 'property-section'"
  >
    <div v-if="controls !== 'text'" class="section-header">
      {{ t("flow.style.title") }}
    </div>
    <div class="style-body">
      <section v-if="controls !== 'text'" class="style-grid">
        <div class="style-field style-fill">
          <span>{{ t("flow.style.fill") }}</span>
          <div class="style-inline">
            <el-color-picker
              popper-class="onmyoji-flow-popper"
              :model-value="style.fill"
              :aria-label="t('flow.style.fill')"
              show-alpha
              size="small"
              @change="setFillColor"
            />
            <el-checkbox
              :model-value="style.fill === 'transparent'"
              @change="
                (checked) =>
                  applyStyle({
                    fill: checked ? 'transparent' : lastOpaqueFill,
                  })
              "
            >
              {{ t("flow.style.transparent") }}
            </el-checkbox>
          </div>
        </div>
        <div class="style-field">
          <span>{{ t("flow.style.stroke") }}</span>
          <div class="style-inline">
            <el-color-picker
              popper-class="onmyoji-flow-popper"
              :model-value="style.stroke"
              :aria-label="t('flow.style.stroke')"
              size="small"
              @change="(color) => applyStyle({ stroke: color || undefined })"
            />
            <el-input-number
              :model-value="style.strokeWidth"
              :aria-label="t('flow.style.strokeWidth')"
              :min="0"
              :max="20"
              size="small"
              :controls="false"
              @change="(value) => applyStyle({ strokeWidth: value ?? 0 })"
            />
          </div>
        </div>
        <div class="style-field">
          <span>{{ t("flow.style.radius") }}</span>
          <el-input-number
            :model-value="radius"
            :aria-label="t('flow.style.radius')"
            :min="0"
            :max="200"
            size="small"
            controls-position="right"
            @change="(value) => applyStyle({ radius: value ?? 0 })"
          />
        </div>
        <div class="style-field">
          <span>{{ t("flow.style.opacity") }}</span>
          <el-input-number
            :model-value="style.opacity"
            :aria-label="t('flow.style.opacity')"
            :min="0"
            :max="1"
            :step="0.05"
            size="small"
            controls-position="right"
            @change="(value) => applyStyle({ opacity: value ?? 0 })"
          />
        </div>
        <fieldset class="style-shadow">
          <legend>{{ t("flow.style.shadow") }}</legend>
          <div class="style-grid">
            <div class="style-field">
              <span>{{ t("flow.style.color") }}</span>
              <el-color-picker
                popper-class="onmyoji-flow-popper"
                :model-value="style.shadow?.color"
                :aria-label="t('flow.style.shadow')"
                show-alpha
                size="small"
                @change="
                  (color) =>
                    applyStyle({ shadow: { color: color || undefined } })
                "
              />
            </div>
            <div
              v-for="{ key, label, min, max } in shadowFields"
              :key="key"
              class="style-field"
            >
              <span>{{ t(label) }}</span>
              <el-input-number
                :model-value="style.shadow?.[key]"
                :aria-label="t(label)"
                :min="min"
                :max="max"
                size="small"
                controls-position="right"
                @change="
                  (value) => applyStyle({ shadow: { [key]: value ?? 0 } })
                "
              />
            </div>
          </div>
        </fieldset>
      </section>

      <section
        v-if="controls !== 'appearance'"
        class="style-typography"
        :aria-label="t('flow.style.typography')"
      >
        <h4 v-if="controls === 'text' || node.type === 'textNode'">
          {{ t("flow.style.typography") }}
        </h4>
        <div class="style-grid">
          <div v-if="node.type === 'textNode'" class="style-field">
            <span>{{ t("flow.style.fontSizeColor") }}</span>
            <div class="style-inline">
              <el-input-number
                :model-value="textStyle.fontSize"
                :aria-label="t('flow.style.fontSizeColor')"
                :min="1"
                :max="300"
                size="small"
                :controls="false"
                @input="applyFontSize"
                @change="applyFontSize"
              />
              <el-color-picker
                :model-value="textStyle.color"
                :aria-label="t('flow.style.color')"
                size="small"
                popper-class="onmyoji-flow-popper"
                @change="
                  (color) =>
                    applyStyle({ textStyle: { color: color || undefined } })
                "
              />
            </div>
          </div>
          <div class="style-field">
            <span>{{ t("flow.style.weight") }}</span>
            <el-select
              popper-class="onmyoji-flow-popper"
              :model-value="textStyle.fontWeight"
              :aria-label="t('flow.style.weight')"
              size="small"
              @change="
                (fontWeight: TextStyle['fontWeight']) =>
                  applyStyle({ textStyle: { fontWeight } })
              "
            >
              <el-option
                v-if="
                  !weights.some((weight) => weight === textStyle.fontWeight)
                "
                :label="String(textStyle.fontWeight)"
                :value="textStyle.fontWeight"
              />
              <el-option
                v-for="weight in weights"
                :key="weight"
                :label="t(`flow.style.weight.${weight}`)"
                :value="weight"
              />
            </el-select>
          </div>
          <div class="style-field">
            <span>{{ t("flow.style.textAlign") }}</span>
            <el-select
              popper-class="onmyoji-flow-popper"
              :model-value="textStyle.align"
              :aria-label="t('flow.style.textAlign')"
              size="small"
              @change="
                (align: TextStyle['align']) =>
                  applyStyle({ textStyle: { align } })
              "
            >
              <el-option :label="t('flow.style.align.left')" value="left" />
              <el-option :label="t('flow.style.align.center')" value="center" />
              <el-option :label="t('flow.style.align.right')" value="right" />
            </el-select>
          </div>
          <div v-if="node.type === 'textNode'" class="style-field">
            <span>{{ t("flow.style.verticalAlign") }}</span>
            <el-select
              popper-class="onmyoji-flow-popper"
              :model-value="textStyle.verticalAlign"
              :aria-label="t('flow.style.verticalAlign')"
              size="small"
              @change="
                (verticalAlign: TextStyle['verticalAlign']) =>
                  applyStyle({ textStyle: { verticalAlign } })
              "
            >
              <el-option :label="t('flow.style.align.top')" value="top" />
              <el-option :label="t('flow.style.align.middle')" value="middle" />
              <el-option :label="t('flow.style.align.bottom')" value="bottom" />
            </el-select>
          </div>
          <div class="style-field">
            <span>{{ t("flow.style.lineHeight") }}</span>
            <el-input-number
              :model-value="textStyle.lineHeight"
              :aria-label="t('flow.style.lineHeight')"
              :min="0.8"
              :max="3"
              :step="0.1"
              size="small"
              controls-position="right"
              @input="applyLineHeight"
              @change="applyLineHeight"
            />
          </div>
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.style-editor {
  min-width: 0;
}

.style-body {
  display: grid;
  gap: 12px;
  padding: 10px;
}

.inline-style {
  border-block-start: 1px solid var(--el-border-color-light, #ebeef5);
}

.inline-style .style-body {
  padding: 8px 0 2px;
}

.style-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.style-field {
  display: grid;
  min-width: 0;
  gap: 4px;
}

.style-fill {
  display: flex;
  grid-column: 1 / -1;
  justify-content: space-between;
  align-items: center;
}

.style-field > span,
.style-shadow legend {
  font-size: 12px;
  color: var(--el-text-color-regular, #606266);
}

.style-inline {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 6px;
}

.style-inline :deep(.el-color-picker) {
  flex: none;
}

.style-field :deep(.el-input-number),
.style-field :deep(.el-select) {
  width: 100%;
  min-width: 0;
}

.style-inline :deep(.el-checkbox__label) {
  padding-inline-start: 4px;
  font-size: 12px;
}

.style-body :deep(.el-input__wrapper),
.style-body :deep(.el-select__wrapper) {
  min-height: 32px;
}

.style-body :deep(.el-color-picker__trigger) {
  width: 32px;
  height: 32px;
}

.style-shadow {
  grid-column: 1 / -1;
  min-inline-size: 0;
  margin: 0;
  padding: 6px 8px 8px;
  border: 1px solid var(--el-border-color, #dcdfe6);
  border-radius: 4px;
}

.style-shadow legend {
  padding-inline: 4px;
}

.style-typography h4 {
  margin: 0 0 6px;
  color: var(--el-text-color-primary, #303133);
  font-size: 13px;
  font-weight: 600;
}

@media (max-width: 720px) {
  .style-body :deep(.el-input__wrapper),
  .style-body :deep(.el-select__wrapper),
  .style-body :deep(.el-color-picker__trigger) {
    min-height: 44px;
  }

  .style-body :deep(.el-input__inner) {
    font-size: 16px;
  }
}
</style>
