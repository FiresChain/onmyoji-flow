<script setup lang="ts">
import { computed, inject, ref, type Ref } from "vue";
import { Delete, Plus } from "@element-plus/icons-vue";
import {
  ElButton,
  ElDropdown,
  ElDropdownItem,
  ElDropdownMenu,
  ElInputNumber,
  type DropdownInstance,
} from "element-plus";
import {
  formationRangeLabel,
  formationStats,
  type FormationRange,
} from "@/utils/formationStats";

const props = defineProps<{
  floor?: number | null;
  ranges: FormationRange[];
  limitReached?: boolean;
}>();
const emit = defineEmits<{
  "update:floor": [value: number | null];
  "add:range": [stat: (typeof formationStats)[number]];
  "update:range": [index: number, range: FormationRange];
  "remove:range": [index: number];
}>();
const dialogHost = inject<Ref<HTMLDialogElement | undefined> | null>(
  "formationDialog",
  null,
);
const rangeDropdown = ref<DropdownInstance>();
const rangeOpen = ref(false);
const options = computed(() =>
  formationStats.filter(
    ({ id }) => !props.ranges.some(({ stat }) => stat === id),
  ),
);

function updateBound(
  event: Event,
  range: FormationRange,
  index: number,
  bound: "min" | "max",
) {
  const { value, valueAsNumber } = event.target as HTMLInputElement;
  if (value && (!Number.isFinite(valueAsNumber) || valueAsNumber < 0)) return;
  emit("update:range", index, {
    ...range,
    [bound]: value ? valueAsNumber : "",
  });
}

function closeRangeDropdown(event: KeyboardEvent) {
  event.preventDefault();
  event.stopPropagation();
  rangeDropdown.value?.handleClose();
}
</script>

<template>
  <label class="condition-field">
    <span>指标下限</span>
    <el-input-number
      :model-value="floor ?? undefined"
      :disabled="limitReached && floor == null"
      :min="0"
      :controls="false"
      aria-label="指标下限"
      placeholder="不限"
      @update:model-value="emit('update:floor', $event ?? null)"
    />
  </label>
  <div class="range-editor">
    <div class="range-heading">
      <h4>属性范围</h4>
      <el-dropdown
        v-if="options.length"
        ref="rangeDropdown"
        trigger="click"
        :disabled="limitReached"
        :append-to="dialogHost ?? undefined"
        popper-class="onmyoji-flow-popper"
        @visible-change="rangeOpen = $event"
        @command="emit('add:range', $event)"
      >
        <el-button
          class="flow-action"
          size="small"
          :icon="Plus"
          :disabled="limitReached"
          @keydown.esc="rangeOpen && closeRangeDropdown($event)"
          >添加属性范围</el-button
        >
        <template #dropdown>
          <div @keydown.esc.capture="closeRangeDropdown">
            <el-dropdown-menu>
              <el-dropdown-item
                v-for="option in options"
                :key="option.id"
                :command="option"
              >
                {{ option.label }}
              </el-dropdown-item>
            </el-dropdown-menu>
          </div>
        </template>
      </el-dropdown>
    </div>
    <div
      v-for="(range, index) in ranges"
      :key="`${range.stat}-${index}`"
      class="range-row"
    >
      <span>{{ formationRangeLabel(range) }}</span>
      <input
        :value="range.min"
        class="range-input"
        type="number"
        min="0"
        step="any"
        :aria-label="`${formationRangeLabel(range)}下限`"
        placeholder="下限"
        @input="updateBound($event, range, index, 'min')"
      />
      <span aria-hidden="true">–</span>
      <input
        :value="range.max"
        class="range-input"
        type="number"
        min="0"
        step="any"
        :aria-label="`${formationRangeLabel(range)}上限`"
        placeholder="上限"
        @input="updateBound($event, range, index, 'max')"
      />
      <el-button
        :icon="Delete"
        text
        :aria-label="`移除${formationRangeLabel(range)}范围`"
        @click="emit('remove:range', index)"
      />
    </div>
  </div>
</template>

<style scoped>
.condition-field {
  display: grid;
  gap: 5px;
  min-width: 0;
  color: var(--el-text-color-regular);
  font-size: 12px;
}
.condition-field :deep(.el-input-number) {
  width: 100%;
}
.condition-field :deep(.el-input-number .el-input__inner) {
  text-align: start;
}
.range-editor {
  display: grid;
  gap: 6px;
}
.range-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 6px;
}
.range-heading h4 {
  margin: 0;
  color: var(--el-text-color-primary);
  font-size: 13px;
}
.range-row {
  display: grid;
  grid-template-columns:
    minmax(68px, 1.4fr) minmax(40px, 1fr) auto minmax(40px, 1fr)
    28px;
  align-items: center;
  gap: 5px;
  font-size: 12px;
}
.range-row .el-button {
  padding: 4px;
}
.range-input {
  width: 100%;
  min-width: 0;
  box-sizing: border-box;
  min-height: 30px;
  padding: 4px 6px;
  border: 1px solid var(--el-border-color);
  border-radius: var(--el-border-radius-base);
  background: var(--el-fill-color-blank);
  color: var(--el-text-color-regular);
  font: inherit;
}
.range-input:focus {
  outline: 1px solid var(--el-color-primary);
  outline-offset: -1px;
}
</style>
