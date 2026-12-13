<script setup lang="ts">
import { computed } from "vue";
import { extractStyleFromNode } from "@/ts/nodeStyle";
import { DefaultNodeStyle, type GraphNode } from "@/ts/schema";
import type { DisplayBinding, GuideMode } from "@/types/teamTemplate";
import type { TrialFieldEntry, TrialFieldPatch } from "@/types/templateTrial";
import { resolveAssetUrl } from "@/utils/assetUrl";
import {
  sanitizeEmptyText,
  sanitizeFieldAffix,
  withDisplayOptions,
} from "@/utils/templateFieldAuthoring";

const props = defineProps<{
  entry: TrialFieldEntry;
  node?: GraphNode;
  mode: GuideMode;
  repeat?: boolean;
  canSync?: number;
  canReset?: boolean;
}>();

const emit = defineEmits<{
  change: [patch: TrialFieldPatch];
  back: [];
  sync: [];
  reset: [];
}>();

const editable = computed(
  () => props.entry.editable && props.node?.type === "textNode",
);
const icon = computed(() =>
  props.entry.icon ? (resolveAssetUrl(props.entry.icon) as string) : "",
);
const binding = computed(() => props.node?.properties.templateBinding);
const display = computed(() =>
  binding.value?.kind === "display" ? binding.value : undefined,
);
const canSetMissing = computed(
  () => binding.value?.kind === "text" || binding.value?.kind === "display",
);

type FormatOption = { label: string; value?: GuideMode };
const inherit: FormatOption = { label: "随模板" };
const original: FormatOption = { label: "原始", value: "original" };
const exact: FormatOption = { label: "按码", value: "exact" };
const formatOptions = computed<FormatOption[]>(() => {
  switch (display.value?.field) {
    case "name":
      if (!display.value.slot) return [];
      return [
        inherit,
        { ...original, label: "全名" },
        { ...exact, label: "简称" },
      ];
    case "sets":
      return [
        inherit,
        { ...original, label: "全名" },
        { ...exact, label: "简称" },
      ];
    case "speedChain":
    case "summary":
      return [
        inherit,
        original,
        exact,
        { label: "攻略建议", value: "suggested" },
      ];
    case "crit":
      return [
        inherit,
        original,
        exact,
        { label: "暴击简写", value: "suggested" },
      ];
    case "speed":
      return [inherit, original, exact];
    case "mainStats":
    case "metric":
    case "ranges":
    case "highestStat":
    case "bonus":
      return [inherit, original, { ...exact, label: "简写" }];
    default:
      return [];
  }
});
const selectedFormat = computed(() => {
  if (props.mode === "original") return "original";
  const format = display.value?.format;
  return format === "suggested" &&
    !formatOptions.value.some(({ value }) => value === format)
    ? "exact"
    : format;
});

function changeFormat(format?: GuideMode) {
  if (display.value && selectedFormat.value !== format)
    emit("change", { binding: withDisplayOptions(display.value, { format }) });
}

type TextOption = keyof Pick<DisplayBinding, "prefix" | "suffix" | "emptyText">;
const limitText = (key: TextOption, value: string) =>
  key === "emptyText" ? sanitizeEmptyText(value) : sanitizeFieldAffix(value);

function limitInput(key: TextOption, event: InputEvent) {
  if (event.isComposing) return;
  const input = event.target as HTMLTextAreaElement;
  const limited = limitText(key, input.value);
  if (limited !== input.value) input.value = limited;
}

// Native v-model keeps the caret and Chinese IME composition intact while the
// parent refreshes the rendered value with each edit.
function textOption(key: TextOption) {
  return computed({
    get: () => {
      const current = binding.value;
      if (current?.kind === "display") return current[key] ?? "";
      if (current?.kind === "text" && key === "emptyText")
        return current.emptyText ?? "";
      return "";
    },
    set: (raw) => {
      const current = binding.value;
      let value = limitText(key, raw);
      if (key === "emptyText" && !value.trim()) value = "";
      if (current?.kind === "display" && value !== (current[key] ?? "")) {
        emit("change", {
          binding: withDisplayOptions(current, { [key]: value }),
        });
      } else if (
        current?.kind === "text" &&
        key === "emptyText" &&
        value !== (current.emptyText ?? "")
      ) {
        emit("change", {
          binding: {
            kind: "text",
            field: current.field,
            ...(value ? { emptyText: value } : {}),
          },
        });
      }
    },
  });
}

const prefix = textOption("prefix");
const suffix = textOption("suffix");
const emptyText = textOption("emptyText");

const textStyle = computed(() => extractStyleFromNode(props.node).textStyle);
const fontSize = computed(
  () => textStyle.value?.fontSize ?? DefaultNodeStyle.textStyle?.fontSize,
);
const weight = computed(() => textStyle.value?.fontWeight);
const bold = computed(
  () =>
    ["bold", "bolder"].includes(String(weight.value)) ||
    Number(weight.value) >= 600,
);
const textColor = computed(() => textStyle.value?.color ?? "#303133");
const pickerColor = computed(() => {
  const color = textColor.value;
  if (/^#[\da-f]{6}$/i.test(color)) return color;
  if (/^#[\da-f]{3}$/i.test(color))
    return color.replace(/[^#]/g, (digit) => digit.repeat(2));
  return "#303133";
});

function changeSize(event: Event) {
  const input = event.target as HTMLInputElement;
  const value = input.valueAsNumber;
  if (input.value && Number.isFinite(value) && input.validity.valid) {
    if (event.type === "input" && value !== fontSize.value)
      emit("change", { fontSize: value });
  } else if (event.type === "change") {
    input.value = String(fontSize.value ?? "");
  }
}
</script>

<template>
  <section class="trial-field-editor" aria-label="试排字段编辑">
    <header class="editor-header">
      <button
        class="editor-back"
        type="button"
        aria-label="返回字段"
        @click="emit('back')"
      >
        <span aria-hidden="true">‹</span> 返回字段
      </button>
      <div class="editor-title">
        <h3>{{ entry.label }}</h3>
        <span v-if="!editable" class="read-only">只读</span>
      </div>
    </header>

    <dl class="field-compare" aria-label="原码和成图对照">
      <div>
        <dt>阵容码原始值</dt>
        <dd :class="{ 'empty-value': !entry.original }">
          {{ entry.original || "原码未提供" }}
        </dd>
      </div>
      <div class="current-value">
        <dt>当前成图</dt>
        <dd v-if="entry.visible">
          <img v-if="icon" :src="icon" alt="" />
          <span :class="{ 'empty-value': !entry.value }">{{
            entry.value || (icon ? "已显示" : "无文字")
          }}</span>
        </dd>
        <dd v-else class="empty-value">未显示</dd>
        <dd v-if="entry.reason" class="field-hint">{{ entry.reason }}</dd>
      </div>
    </dl>
    <slot name="context" />
    <template v-if="editable">
      <p v-if="repeat" class="repeat-note">
        此字段来自重复原型，修改会同步到整组式神。
      </p>

      <div v-if="formatOptions.length" class="field-section">
        <fieldset
          class="format-field"
          aria-label="文字表达"
          :disabled="mode === 'original'"
        >
          <legend>文字表达</legend>
          <div class="format-choices">
            <button
              v-for="option in formatOptions"
              :key="option.value ?? 'inherit'"
              type="button"
              :aria-pressed="selectedFormat === option.value"
              @click="changeFormat(option.value)"
            >
              {{ option.label }}
            </button>
          </div>
        </fieldset>
        <p v-if="mode === 'original'" class="field-hint">
          当前采用全局原始明细，切换展示方式后可设置此字段的表达。
        </p>
      </div>

      <slot name="alias" />
      <div v-if="canSetMissing" class="field-section content-controls">
        <div v-if="display" class="field-pair">
          <label>
            <span>前缀</span>
            <textarea
              v-model="prefix"
              rows="1"
              placeholder="可选，最多 24 字"
              @input="limitInput('prefix', $event as InputEvent)"
            />
          </label>
          <label>
            <span>后缀</span>
            <textarea
              v-model="suffix"
              rows="1"
              placeholder="可选，最多 24 字"
              @input="limitInput('suffix', $event as InputEvent)"
            />
          </label>
        </div>
        <label>
          <span>缺值时显示</span>
          <textarea
            v-model="emptyText"
            rows="1"
            placeholder="原码无此值时使用，最多 120 字"
            @input="limitInput('emptyText', $event as InputEvent)"
          />
        </label>
      </div>

      <div
        class="field-section style-controls"
        role="group"
        aria-label="文字样式"
      >
        <h4>文字样式</h4>
        <div class="field-pair">
          <label>
            <span>字号</span>
            <input
              type="number"
              min="1"
              max="300"
              step="any"
              :value="fontSize"
              @input="changeSize"
              @change="changeSize"
            />
          </label>
          <div class="color-setting">
            <span>文字颜色</span>
            <div class="color-actions">
              <label
                class="color-control"
                :style="{ '--field-color': textColor }"
                title="自选文字颜色"
              >
                <input
                  type="color"
                  aria-label="自选文字颜色"
                  :value="pickerColor"
                  @input="
                    emit('change', {
                      color: ($event.target as HTMLInputElement).value,
                    })
                  "
                />
              </label>
              <label class="bold-control">
                <input
                  type="checkbox"
                  :checked="bold"
                  @change="
                    emit('change', {
                      fontWeight: ($event.target as HTMLInputElement).checked
                        ? 700
                        : 400,
                    })
                  "
                />
                加粗
              </label>
            </div>
          </div>
        </div>
        <div class="field-pair">
          <label>
            <span>水平对齐</span>
            <select
              :value="textStyle?.align ?? 'left'"
              @change="
                emit('change', {
                  align: ($event.target as HTMLSelectElement)
                    .value as TrialFieldPatch['align'],
                })
              "
            >
              <option value="left">左对齐</option>
              <option value="center">居中</option>
              <option value="right">右对齐</option>
            </select>
          </label>
          <label>
            <span>垂直对齐</span>
            <select
              :value="textStyle?.verticalAlign ?? 'top'"
              @change="
                emit('change', {
                  verticalAlign: ($event.target as HTMLSelectElement)
                    .value as TrialFieldPatch['verticalAlign'],
                })
              "
            >
              <option value="top">顶部</option>
              <option value="middle">居中</option>
              <option value="bottom">底部</option>
            </select>
          </label>
        </div>
      </div>

      <footer v-if="canSync || canReset" class="editor-actions">
        <button
          v-if="canSync"
          type="button"
          class="apply-field"
          @click="emit('sync')"
        >
          应用到另外 {{ canSync }} 处相同字段
        </button>
        <button v-if="canReset" type="button" @click="emit('reset')">
          撤销本项改动
        </button>
      </footer>
    </template>
  </section>
</template>

<style scoped>
.trial-field-editor {
  display: grid;
  gap: 12px;
  min-width: 0;
  text-align: left;
  color: var(--el-text-color-primary, #303133);
  font-size: 13px;
}

.editor-header,
.editor-title,
.color-actions,
.editor-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.editor-header {
  column-gap: 12px;
}

.editor-title h3,
.style-controls h4 {
  margin: 0;
  font-size: 14px;
}

.read-only,
.field-hint,
.empty-value {
  color: var(--el-text-color-secondary, #606266);
}

.read-only,
.field-hint {
  font-size: 12px;
}

.field-compare,
.field-pair {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.field-compare {
  margin: 0;
}

.field-compare > div {
  display: grid;
  align-content: start;
  gap: 4px;
  padding: 8px 10px;
  border: 1px solid var(--el-border-color-light, #e4e7ed);
  border-radius: 6px;
  background: var(--el-fill-color-lighter, #fafafa);
}

.field-compare > .current-value {
  border-color: var(--el-color-primary-light-8, #d9ecff);
  background: var(--el-color-primary-light-9, #ecf5ff);
}

.field-compare dt {
  font-size: 12px;
  font-weight: 600;
}

.field-compare dd {
  margin: 0;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.field-compare img {
  display: block;
  width: 30px;
  height: 30px;
  margin-bottom: 4px;
  object-fit: contain;
}

.field-section,
.field-section label:not(.color-control, .bold-control),
.color-setting {
  display: grid;
  gap: 5px;
  min-width: 0;
}

.content-controls,
.style-controls {
  gap: 8px;
}

.format-field {
  min-width: 0;
  border: 0;
  margin: 0;
  padding: 0;
}

.format-field legend {
  padding: 0;
  margin-bottom: 5px;
  font-weight: 600;
}

.format-choices {
  display: flex;
  flex-wrap: wrap;
  gap: 3px;
  padding: 3px;
  border-radius: 6px;
  background: var(--el-fill-color-light, #f5f7fa);
}

.trial-field-editor button[aria-pressed="true"] {
  border-color: var(--el-color-primary-light-7, #c6e2ff);
  color: var(--el-color-primary-dark-2, #337ecc);
  background: var(--el-bg-color, #fff);
  font-weight: 600;
}

.trial-field-editor :is(button, textarea, select, input[type="number"]) {
  box-sizing: border-box;
  min-height: 34px;
  border: 1px solid var(--el-border-color, #dcdfe6);
  border-radius: 4px;
  color: inherit;
  font: inherit;
}

.trial-field-editor :is(textarea, select, input[type="number"]) {
  width: 100%;
  padding: 5px 8px;
  background: var(--el-bg-color, #fff);
}

.trial-field-editor textarea {
  resize: vertical;
}

.trial-field-editor button {
  padding: 5px 8px;
  background: var(--el-bg-color, #fff);
  cursor: pointer;
}

.trial-field-editor .format-choices button[aria-pressed="false"] {
  border-color: transparent;
  background: transparent;
}

.format-choices button {
  flex: 1 1 auto;
}

.trial-field-editor button:disabled {
  cursor: default;
  opacity: 0.65;
}

.trial-field-editor button:not(:disabled):hover {
  border-color: var(--el-color-primary, #409eff);
}

.trial-field-editor .editor-back {
  padding-inline: 0;
  border-color: transparent;
  background: transparent;
  color: var(--el-color-primary-dark-2, #337ecc);
}

.editor-back span {
  font-size: 18px;
  line-height: 0.8;
}

.repeat-note,
.field-section p {
  margin: 0;
}

.repeat-note {
  padding: 6px 8px;
  border-inline-start: 2px solid var(--el-color-primary, #409eff);
  color: var(--el-text-color-regular, #606266);
  font-size: 12px;
}

.color-control {
  position: relative;
  width: 34px;
  height: 30px;
  border: 1px solid var(--el-border-color, #dcdfe6);
  border-radius: 4px;
  background: var(--field-color);
}

.color-control input {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  padding: 0;
  opacity: 0;
  cursor: pointer;
}

.bold-control {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: 34px;
  cursor: pointer;
}

.trial-field-editor :is(button, textarea, select, input):focus-visible,
.color-control:focus-within {
  outline: 2px solid var(--el-color-primary, #409eff);
  outline-offset: 2px;
}

.trial-field-editor .apply-field {
  border-color: var(--el-color-primary-light-7, #c6e2ff);
  color: var(--el-color-primary-dark-2, #337ecc);
}
</style>
