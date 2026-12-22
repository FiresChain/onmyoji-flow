<script lang="ts">
import type { FormationMainPosition } from "@/utils/formationDictionary";

export type YuhunMainPosition = FormationMainPosition;
export type YuhunSuitRow = {
  count: 2 | 4;
  index: number;
  ids: number[];
  legacyText?: string;
  canAdd?: (item: DisplayAssetRecord) => boolean;
};
</script>

<script setup lang="ts">
import { computed } from "vue";
import type { DisplayAssetRecord } from "@/configs/assetCatalog";
import {
  formationMainPositions,
  formationMainStatChoices,
  formationMetricChoices,
  mainStatFor,
  mainStatLabel,
  metricIdFor,
  metricLabel,
  type FormationMainStatChoice,
} from "@/utils/formationDictionary";
import TeamEntryAssetList from "./TeamEntryAssetList.vue";

const props = defineProps<{
  suitRows: YuhunSuitRow[];
  suits: DisplayAssetRecord[];
  mainStats?: Partial<Record<YuhunMainPosition, string[] | null>>;
  metric: number | string | null;
}>();
const emit = defineEmits<{
  "update:suits": [row: YuhunSuitRow, ids: number[]];
  "update:main": [position: YuhunMainPosition, values: string[]];
  "update:metricId": [value: number];
  "update:metricText": [value: string];
}>();
const textMode = computed(() => typeof props.metric !== "number");
const metricOption = computed(() => {
  if (typeof props.metric === "number") return props.metric;
  if (!props.metric) return 0;
  return metricIdFor(props.metric) ?? -1;
});

const looseSuit = computed(() => props.suits.find(({ id }) => id === "300000"));
const selectableSuits = computed(() =>
  props.suits.filter(({ id }) => id !== "300000"),
);
const allowFourPiece = (item: DisplayAssetRecord) =>
  item.library === "yuhun" && item.type !== "PVE";
const statValues = (position: YuhunMainPosition) =>
  props.mainStats?.[position] ?? [];
const statKey = (position: YuhunMainPosition, value: string) =>
  textMode.value ? mainStatFor(position, value) : value;

function statSelected(position: YuhunMainPosition, key: string) {
  return statValues(position).some((value) => statKey(position, value) === key);
}

function toggleStat(
  position: YuhunMainPosition,
  choice: FormationMainStatChoice,
) {
  const current = statValues(position);
  const { key, legacyShort, short } = choice;
  const selectedValue = textMode.value ? (legacyShort ?? short) : key;
  const next = statSelected(position, key)
    ? current.filter((value) => statKey(position, value) !== key)
    : [...current, selectedValue];
  emit("update:main", position, next);
}

function unknownStats(position: YuhunMainPosition) {
  return [...new Set(statValues(position))].filter((value) =>
    textMode.value
      ? mainStatFor(position, value) === undefined
      : mainStatLabel(position, value) === undefined,
  );
}

function chooseMetric(event: Event) {
  const value = Number((event.target as HTMLSelectElement).value);
  if (!textMode.value) return emit("update:metricId", value);
  const label = value === 0 ? "" : metricLabel(value);
  if (label !== undefined) emit("update:metricText", label);
}
</script>

<template>
  <div class="yuhun-fields">
    <section class="yuhun-card">
      <h3>御魂与主属性</h3>
      <TeamEntryAssetList
        v-for="row in suitRows"
        :key="`${row.count}-${row.index}`"
        :model-value="row.ids"
        library="yuhun"
        :items="selectableSuits"
        :can-add="
          (item) =>
            (row.count === 2 || allowFourPiece(item)) &&
            (row.canAdd?.(item) ?? true)
        "
        :label="(row.count === 4 ? '四件套' : '两件套') + '（多选为任选）'"
        :text-label="row.count === 4 ? '四件套' : '两件套'"
        :action="row.count === 4 ? '选择四件套' : '选择两件套'"
        :placeholder="row.count === 4 ? (looseSuit?.name ?? '散件') : undefined"
        :placeholder-avatar="row.count === 4 ? looseSuit?.avatar : undefined"
        :legacy-text="row.legacyText"
        @update:model-value="emit('update:suits', row, $event)"
      />
      <slot name="after-suits" />
      <div class="main-slots">
        <div
          v-for="position in formationMainPositions"
          :key="position"
          class="main-slot"
          role="group"
          :aria-label="`${position} 号位主属性`"
        >
          <strong>{{ position }} 号位主属性</strong>
          <div class="main-options">
            <button
              type="button"
              :aria-pressed="!statValues(position).length"
              @click="
                statValues(position).length && emit('update:main', position, [])
              "
            >
              任意
            </button>
            <button
              v-for="choice in formationMainStatChoices[position]"
              :key="choice.key"
              type="button"
              :aria-pressed="statSelected(position, choice.key)"
              @click="toggleStat(position, choice)"
            >
              {{ choice.label }}
            </button>
            <button
              v-for="value in unknownStats(position)"
              :key="value"
              type="button"
              class="unknown-stat"
              :aria-label="`移除主属性 ${value}`"
              @click="
                emit(
                  'update:main',
                  position,
                  statValues(position).filter((stat) => stat !== value),
                )
              "
            >
              {{ value }} <span aria-hidden="true">×</span>
            </button>
          </div>
        </div>
      </div>
    </section>

    <section class="yuhun-card">
      <h3>指标与属性条件</h3>
      <label class="yuhun-field">
        <span>计算指标</span>
        <select
          class="yuhun-control"
          :value="metricOption"
          aria-label="计算指标"
          @change="chooseMetric"
        >
          <option
            v-if="!textMode && metricOption !== 0 && !metricLabel(metricOption)"
            :value="metricOption"
          >
            指标 #{{ metricOption }}
          </option>
          <option :value="0">不限</option>
          <option
            v-for="{ id, label } in formationMetricChoices"
            :key="id"
            :value="id"
          >
            {{ label }}
          </option>
          <option v-if="textMode && metricOption === -1" :value="-1" disabled>
            {{ metric }}
          </option>
        </select>
      </label>
      <slot name="after-metric" />
    </section>
  </div>
</template>

<style scoped>
.yuhun-fields {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 320px), 1fr));
  align-items: start;
  gap: 12px;
}
.yuhun-card {
  display: grid;
  min-width: 0;
  gap: 10px;
  padding: 12px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
}
.yuhun-card h3 {
  margin: 0;
  color: var(--el-text-color-primary);
  font-size: 13px;
}
.yuhun-field {
  display: grid;
  gap: 5px;
  min-width: 0;
  color: var(--el-text-color-regular);
  font-size: 12px;
}
.yuhun-fields .yuhun-control {
  width: 100%;
  min-width: 0;
  min-height: 36px;
  box-sizing: border-box;
  padding: 6px 9px;
  border: 1px solid var(--el-border-color);
  border-radius: var(--el-border-radius-base);
  background: var(--el-fill-color-blank);
  color: var(--el-text-color-regular);
  font: inherit;
}
.main-slots {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 112px), 1fr));
  gap: 8px;
}
.main-slot {
  min-width: 0;
  padding: 8px;
  border-radius: var(--el-border-radius-base);
  background: var(--el-fill-color-light);
  color: var(--el-text-color-regular);
  font-size: 12px;
}
.main-options {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  margin-top: 6px;
}
.main-options button {
  min-width: 0;
  min-height: 28px;
  padding: 3px 6px;
  border: 1px solid var(--el-border-color);
  border-radius: var(--el-border-radius-base);
  background: var(--el-fill-color-blank);
  color: var(--el-text-color-regular);
  font: inherit;
  overflow-wrap: anywhere;
  cursor: pointer;
}
.main-options button:is([aria-pressed="true"], .unknown-stat, :hover) {
  border-color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
}
.yuhun-control:focus-visible,
.main-options button:focus-visible {
  outline: 2px solid var(--el-color-primary);
  outline-offset: 1px;
}
</style>
