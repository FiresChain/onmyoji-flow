<script setup lang="ts">
import { computed, ref } from "vue";
import FormationEffectSelect from "@/components/templates/FormationEffectSelect.vue";
import FormationYuhunFields, {
  type YuhunMainPosition,
  type YuhunSuitRow,
} from "@/components/templates/FormationYuhunFields.vue";
import FormationPanelConditions from "@/components/templates/FormationPanelConditions.vue";
import { effectIdFor, effectLabel } from "@/utils/formationDictionary";
import { formationStats, type FormationRange } from "@/utils/formationStats";
import {
  formatGuideRange,
  readGuideMetricFloor,
  readGuideRange,
  readGuideSuits,
} from "@/utils/guideLab/buildFields";
import GuideDraftChoices from "./GuideDraftChoices.vue";
import {
  type DraftOption,
  type GuideBuild,
} from "@/utils/guideLab/draftEditor";

const props = defineProps<{
  heroes: DraftOption[];
  suits: DraftOption[];
  fixedHero?: boolean;
}>();
const emit = defineEmits<{ hero: [name: string] }>();
const build = defineModel<GuideBuild>({ required: true });
const hero = computed({
  get: () => (build.value.hero ? [build.value.hero] : []),
  set: (value: string[]) => emit("hero", value[0] ?? ""),
});
const suitAssets = computed(() =>
  props.suits.filter(
    (item): item is Extract<DraftOption, { library: "yuhun" }> =>
      item.library === "yuhun" && Number(item.id) >= 300000,
  ),
);
const suitChoices = computed(() =>
  suitAssets.value.filter(({ id }) => id !== "300000"),
);
const suitText = (count: 2 | 4) =>
  (count === 4 ? build.value.sets : build.value.twoPiece) ?? "";
const suitSelections = computed(
  () =>
    new Map(
      ([4, 2] as const).map((count) => [
        count,
        readGuideSuits(suitText(count), suitChoices.value),
      ]),
    ),
);
const effect = computed(() =>
  suitSelections.value.get(2) === null ? effectIdFor(suitText(2)) : undefined,
);
const suitRows = computed<YuhunSuitRow[]>(() =>
  ([4, 2] as const).map((count) => {
    const selected = suitSelections.value.get(count);
    const ids = selected?.map(({ id }) => id) ?? [];
    return {
      count,
      index: 0,
      ids,
      legacyText:
        selected === null && (count === 4 || effect.value === undefined)
          ? suitText(count)
          : undefined,
      canAdd: (item) =>
        count === 4 ||
        [...(selected?.map(({ name }) => name) ?? []), item.name].join("或")
          .length <= 60,
    };
  }),
);
const mainStats = computed(() => ({
  2: build.value.main246[0],
  4: build.value.main246[1],
  6: build.value.main246[2],
}));

function setSuit({ count }: YuhunSuitRow, ids: number[]) {
  const previous = suitSelections.value.get(count) ?? [];
  const labels = ids.map(
    (id) =>
      previous.find((item) => item.id === id)?.name ??
      suitChoices.value.find((item) => Number(item.id) === id)?.name,
  );
  const text = labels.filter(Boolean).join("或");
  if (count === 4) build.value.sets = text;
  else build.value.twoPiece = text || null;
}

function setEffect([id]: number[]) {
  if (effect.value === id) return;
  build.value.twoPiece = id === undefined ? null : (effectLabel(id) ?? null);
}

function setMain(position: YuhunMainPosition, values: string[]) {
  build.value.main246[position / 2 - 1] = values.length ? values : null;
}

const emptyRanges = ref<FormationRange[]>([]);
const conditions = computed(() => {
  const ranges = new Map<string, { index: number; range: FormationRange }>();
  let floor: { index: number; value: number } | undefined;
  for (const [index, item] of build.value.requirements.entries()) {
    if (item.kind === "hard") {
      const value = readGuideMetricFloor(item.value);
      if (!floor && value !== null) {
        floor = { index, value };
        continue;
      }
      const range = readGuideRange(item.value);
      if (range && !ranges.has(range.stat)) {
        ranges.set(range.stat, { index, range });
        continue;
      }
    }
  }
  const rows = formationStats.flatMap(({ id }) => {
    const stored = ranges.get(id);
    if (stored) return [stored];
    const range = emptyRanges.value.find(({ stat }) => stat === id);
    return range ? [{ index: -1, range }] : [];
  });
  return { floor, rows };
});
const limitReached = computed(
  () => build.value.requirements.length + emptyRanges.value.length >= 20,
);

function writeRequirement(index: number, value: string) {
  if (index >= 0) {
    if (value) build.value.requirements[index].value = value;
    else build.value.requirements.splice(index, 1);
  } else if (value && build.value.requirements.length < 20) {
    build.value.requirements.push({ kind: "hard", value });
  }
}

function setFloor(value: number | null) {
  if (value === conditions.value.floor?.value) return;
  writeRequirement(
    conditions.value.floor?.index ?? -1,
    value === null ? "" : `指标下限 ≥ ${value}`,
  );
}

function addRange({ id, percentage }: (typeof formationStats)[number]) {
  emptyRanges.value.push({ stat: id, percentage, min: "", max: "" });
}

function clearPendingRange(stat: string) {
  emptyRanges.value = emptyRanges.value.filter((range) => range.stat !== stat);
}

function setRange(row: number, range: FormationRange) {
  const current = conditions.value.rows[row];
  if (current.range.min === range.min && current.range.max === range.max)
    return;
  const value = formatGuideRange(range);
  writeRequirement(current.index, value);
  clearPendingRange(range.stat);
  if (!value) emptyRanges.value.push(range);
}

function removeRange(row: number) {
  const { index, range } = conditions.value.rows[row];
  writeRequirement(index, "");
  clearPendingRange(range.stat);
}
</script>

<template>
  <section v-if="!fixedHero" class="draft-section">
    <div class="draft-field config-hero">
      <strong>式神</strong>
      <GuideDraftChoices
        v-model="hero"
        label="配置式神"
        :options="heroes"
        :limit="1"
        empty-label="选择式神"
        selection-only
      />
    </div>
  </section>

  <FormationYuhunFields
    :suit-rows="suitRows"
    :suits="suitAssets"
    :main-stats="mainStats"
    :metric="build.metric"
    @update:suits="setSuit"
    @update:main="setMain"
    @update:metric-text="build.metric = $event || null"
  >
    <template #after-suits>
      <FormationEffectSelect
        :model-value="effect === undefined ? [] : [effect]"
        @update:model-value="setEffect"
      />
    </template>
    <template #after-metric>
      <FormationPanelConditions
        :floor="conditions.floor?.value"
        :ranges="conditions.rows.map(({ range }) => range)"
        :limit-reached="limitReached"
        @update:floor="setFloor"
        @add:range="addRange"
        @update:range="setRange"
        @remove:range="removeRange"
      />
    </template>
  </FormationYuhunFields>
</template>

<style scoped>
.config-hero {
  max-width: 320px;
}
.config-hero :deep(.choice-name) {
  --draft-portrait-size: 40px;
}
</style>
