<script setup lang="ts">
import { computed } from "vue";
import type { GraphDocument } from "@/ts/schema";
import type {
  FocusField,
  GuidePresentation,
  GuideRules,
  TeamTemplateData,
} from "@/types/teamTemplate";
import {
  DEFAULT_FOCUS,
  guideCapabilities,
  resolvePresentation,
} from "@/utils/guidePresentation";
import GuideRuleEditor from "./GuideRuleEditor.vue";

const props = defineProps<{
  modelValue: GuidePresentation;
  graph: GraphDocument;
  data?: TeamTemplateData;
  disabled?: boolean;
  hideMode?: boolean;
}>();
const emit = defineEmits<{ "update:modelValue": [value: GuidePresentation] }>();
const preferences = computed(() =>
  resolvePresentation(props.graph, props.modelValue),
);
const capabilities = computed(() => guideCapabilities(props.graph));
type SelectKey = Exclude<keyof GuidePresentation, "focus" | "rules">;
const focusLabels: Record<FocusField, string> = {
  highestStat: "最高属性",
  metric: "评分门槛",
  ranges: "属性范围",
  crit: "暴击要求",
};
const priority = computed(() => preferences.value.focus ?? DEFAULT_FOCUS);
const hiddenFocus = (key: FocusField) =>
  preferences.value.mode !== "original" &&
  props.modelValue.rules?.hidden?.includes(key);
const toggleFocus = (key: FocusField) => {
  const list = priority.value;
  emit("update:modelValue", {
    ...props.modelValue,
    focus: list.includes(key) ? list.filter((k) => k !== key) : [...list, key],
  });
};
const fields = computed(() => {
  const c = capabilities.value;
  const entries: {
    key: SelectKey;
    label: string;
    choices: [value: string, label: string][];
  }[] = [];
  if (c.mode && !props.hideMode) {
    const choices: [string, string][] = [
      ["exact", "按码简写"],
      ["original", "原始明细"],
    ];
    if (c.suggested) choices.unshift(["suggested", "攻略建议"]);
    entries.push({ key: "mode", label: "表达方式", choices });
  }
  if (c.names)
    entries.push({
      key: "names",
      label: "式神名称",
      choices: [
        ["short", "简称"],
        ["full", "全名"],
      ],
    });
  if (c.suits)
    entries.push({
      key: "suits",
      label: "御魂套装",
      choices: [
        ["text", "文字"],
        ["icons", "图标"],
        ["both", "图文"],
      ],
    });
  if (c.details)
    entries.push({
      key: "details",
      label: "面板要求",
      choices: [
        ...(c.hasDetails && c.free && !c.brief
          ? [["both", "各自显示"] as [string, string]]
          : []),
        ...(c.hasDetails ? [["member", "按成员"] as [string, string]] : []),
        ["team", "全队汇总"],
        ...(c.focus
          ? [["focus", c.brief ? "重点前置" : "仅汇总重点"] as [string, string]]
          : []),
      ],
    });
  if (c.speed)
    entries.push({
      key: "speed",
      label: "配速显示",
      choices: [
        ["both", "配速链和个人速度"],
        ["chain", "仅配速链"],
      ],
    });
  return entries;
});
const update = (key: SelectKey, event: Event) => {
  const value = (event.target as HTMLSelectElement).value;
  emit("update:modelValue", { ...props.modelValue, [key]: value });
};
const updateRules = (rules: GuideRules | undefined) => {
  emit("update:modelValue", { ...props.modelValue, rules });
};
</script>

<template>
  <fieldset
    v-if="fields.length || capabilities.rules"
    class="presentation-options"
    :disabled="disabled"
  >
    <legend v-if="$slots.legend"><slot name="legend" /></legend>
    <div class="presentation-fields">
      <label v-for="field in fields" :key="field.key">
        <span>{{ field.label }}</span>
        <select
          :value="preferences[field.key] ?? 'both'"
          @change="update(field.key, $event)"
        >
          <option
            v-for="[value, label] in field.choices"
            :key="value"
            :value="value"
          >
            {{ label }}
          </option>
        </select>
      </label>
    </div>
    <div v-if="preferences.details === 'focus'" class="focus-options">
      <div class="focus-caption">
        <span>按勾选顺序前置</span>
        <button
          type="button"
          @click="
            emit('update:modelValue', {
              ...modelValue,
              focus: priority.length ? [] : [...DEFAULT_FOCUS],
            })
          "
        >
          {{ priority.length ? "清空" : "全选" }}
        </button>
      </div>
      <div class="focus-list">
        <button
          v-for="key in DEFAULT_FOCUS"
          :key="key"
          type="button"
          :aria-pressed="priority.includes(key)"
          :aria-label="
            focusLabels[key] + (hiddenFocus(key) ? '（已隐藏）' : '')
          "
          @click="toggleFocus(key)"
        >
          <span class="focus-index">{{
            priority.includes(key) ? priority.indexOf(key) + 1 : ""
          }}</span>
          <span
            >{{ focusLabels[key]
            }}<small v-if="hiddenFocus(key)">已隐藏</small></span
          >
        </button>
      </div>
      <p>
        {{
          capabilities.brief
            ? "未前置的可见条件留在成员行。"
            : "选中的条件写入全队要点，其余条件保留在已绑定的成员文本框。"
        }}
      </p>
    </div>
    <GuideRuleEditor
      v-if="capabilities.rules"
      :model-value="modelValue.rules"
      :free-layout="!capabilities.brief"
      :available="capabilities.fields"
      :data="data"
      :mode="preferences.mode"
      :names="preferences.names"
      :details="preferences.details"
      @update:model-value="updateRules"
    />
  </fieldset>
</template>

<style scoped>
.presentation-options {
  min-inline-size: 0;
  margin: 0;
  padding: 0;
  border: 0;
}
.presentation-options legend {
  padding: 0;
  margin-bottom: 10px;
  color: var(--el-text-color-primary, #303133);
  font-size: 14px;
  font-weight: 600;
}
.presentation-fields {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(132px, 100%), 1fr));
  gap: 8px 12px;
}
.presentation-fields label {
  display: grid;
  min-width: 0;
  gap: 4px;
  color: var(--el-text-color-regular, #606266);
  font-size: 12px;
}
.presentation-fields label:last-child:nth-child(odd) {
  grid-column: 1 / -1;
}
.presentation-fields select {
  width: 100%;
  min-height: 36px;
  padding-inline: 8px;
  border: 1px solid var(--el-border-color, #dcdfe6);
  border-radius: 6px;
  background-color: var(--el-fill-color-blank, #fff);
  color: var(--el-text-color-primary, #303133);
  font: inherit;
  font-size: 14px;
}
.presentation-fields select:focus-visible {
  outline: 2px solid var(--el-color-primary, #409eff);
  outline-offset: 1px;
}
.focus-options {
  margin-top: 12px;
  font-size: 13px;
  line-height: 1.5;
  color: var(--el-text-color-regular, #425662);
}
.focus-caption,
.focus-list {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.focus-options button {
  cursor: pointer;
  font: inherit;
  color: var(--el-color-primary, #08695f);
  background: transparent;
  border: 0;
  padding: 3px 0;
}
.focus-options button:disabled {
  opacity: 0.6;
  cursor: default;
}
.focus-list {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(106px, 100%), 1fr));
  gap: 6px;
  margin: 5px 0;
}
.focus-list button {
  color: inherit;
  min-height: 34px;
  padding: 4px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  border-radius: 6px;
  border: 1px solid var(--el-border-color, #c9d9d5);
}
.focus-list button[aria-pressed="true"] {
  border-color: var(--el-color-primary-light-5, #87beaf);
  background: var(--el-color-primary-light-9, #ebf7f1);
  color: var(--el-color-primary-dark-2, #075e50);
}
.focus-list button .focus-index {
  display: inline-grid;
  place-content: center;
  flex-shrink: 0;
  font-size: 12px;
  border-radius: 4px;
  width: 18px;
  height: 18px;
  box-sizing: border-box;
  border: 1px solid var(--el-border-color, #c9d9d5);
}
.focus-list button[aria-pressed="true"] .focus-index {
  background: var(--el-color-primary, #08695f);
  color: #fff;
  border: none;
}
.focus-list button small {
  display: block;
  font-size: 11px;
}
.focus-options p {
  font-size: 12px;
  margin: 6px 0 0;
}
@media (max-width: 550px) {
  .presentation-fields {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }
  .presentation-fields label {
    line-height: 1.45;
  }
}
@media (pointer: coarse) {
  .focus-list button {
    min-height: 44px;
  }
  .presentation-fields label:last-child:nth-child(odd) {
    grid-column: 1 / -1;
  }
  .presentation-fields select {
    min-height: 44px;
    font-size: 16px;
  }
}
</style>
