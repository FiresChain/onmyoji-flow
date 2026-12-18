<script setup lang="ts">
import { computed, inject, type Ref } from "vue";
import {
  getAssetDataSource,
  type DisplayAssetRecord,
} from "@/configs/assetCatalog";
import {
  entryConfigEnabled,
  entryTarget,
  setTeamEntryConfig,
  setTeamEntrySuits,
  teamEntrySuitGroups,
  TEAM_ENTRY_EFFECTS,
  type TeamEntrySource,
} from "@/utils/teamEntryEdit";
import { formationStats } from "@/utils/formationStats";
import FormationPanelConditions from "./FormationPanelConditions.vue";
import FormationYuhunFields, {
  type YuhunMainPosition,
  type YuhunSuitRow,
} from "./FormationYuhunFields.vue";

const props = defineProps<{ source: TeamEntrySource; slot: number }>();

const dialogHost = inject<Ref<HTMLDialogElement | undefined> | null>(
  "formationDialog",
  null,
);
const bonuses = [
  ["attackPercent", "攻击加成", "%"],
  ["attack", "固定攻击", ""],
  ["crit", "暴击", "%"],
  ["critDamage", "暴击伤害", "%"],
] as const;
type Bonus = (typeof bonuses)[number][0];

const suits = getAssetDataSource("yuhun", "zh").filter((item) => {
  const id = Number(item.id);
  return item.library === "yuhun" && Number.isSafeInteger(id) && id > 300000;
});
const suitNames = new Map(suits.map(({ id, name }) => [Number(id), name]));
const member = computed(() => props.source.formation.members[props.slot]);
const target = computed(() => entryTarget(props.source, props.slot));
const enabled = computed(() => entryConfigEnabled(props.source, props.slot));
const groups = computed(() => teamEntrySuitGroups(props.source, props.slot));
const effects = computed(() => member.value.twoPieceEffectIds ?? []);
const suitRows = computed(() =>
  ([4, 2] as const).flatMap((count) => {
    const rows = groups.value.flatMap((group, index) =>
      group.count === count ? [{ count, index, ids: group.ids }] : [],
    );
    return rows.length ? rows : [{ count, index: -1, ids: [] }];
  }),
);
function editableTarget() {
  if (!target.value) setTeamEntryConfig(props.source, props.slot, true);
  return entryTarget(props.source, props.slot)!;
}

function setMain(position: YuhunMainPosition, stats: string[]) {
  const next = editableTarget();
  next.mainStats = { ...next.mainStats, [position]: stats };
}

function setSuit({ count, index }: YuhunSuitRow, ids: number[]) {
  editableTarget();
  const next = [...groups.value];
  if (index === -1) {
    if (count === 4) next.unshift({ count, ids });
    else next.push({ count, ids });
  } else {
    next[index] = { count, ids };
  }
  setTeamEntrySuits(props.source, props.slot, next, effects.value, suitNames);
}

function setEffects(ids: number[]) {
  editableTarget();
  setTeamEntrySuits(props.source, props.slot, groups.value, ids, suitNames);
}

function addRange({ id, percentage }: (typeof formationStats)[number]) {
  (editableTarget().ranges ??= []).push({
    stat: id,
    percentage,
    min: "",
    max: "",
  });
}

function bonusValue(key: Bonus) {
  const value = target.value?.extraAttributes?.[key];
  return value === undefined || key === "attack"
    ? value
    : Number((value * 100).toPrecision(14));
}

function setBonus(key: Bonus, value: number | undefined) {
  const next = editableTarget();
  const attrs = { ...next.extraAttributes };
  if (value === undefined) delete attrs[key];
  else attrs[key] = key === "attack" ? value : value / 100;
  next.extraAttributes = attrs;
}
</script>

<template>
  <div class="entry-config">
    <div class="config-toggle">
      <label>
        <el-switch
          :model-value="enabled"
          aria-label="启用御魂配置"
          @update:model-value="
            setTeamEntryConfig(source, slot, $event === true)
          "
        />
        启用御魂配置
      </label>
      <span v-if="!enabled">开启后可编辑该槽位的配装条件。</span>
    </div>
    <div v-if="enabled" class="config-body">
      <FormationYuhunFields
        :suit-rows="suitRows"
        :suits="suits"
        :main-stats="target?.mainStats"
        :metric="target?.metricId ?? 0"
        @update:suits="setSuit"
        @update:main="setMain"
        @update:metric-id="editableTarget().metricId = $event"
      >
        <template #after-suits>
          <label class="config-field">
            <span>两件套属性</span>
            <el-select
              :model-value="effects"
              aria-label="两件套属性"
              multiple
              clearable
              placeholder="不限属性"
              :append-to="dialogHost ?? undefined"
              popper-class="onmyoji-flow-popper"
              @update:model-value="setEffects"
            >
              <el-option
                v-for="[id, name] in TEAM_ENTRY_EFFECTS"
                :key="id"
                :label="name"
                :value="id"
              />
              <el-option
                v-for="id in effects.filter(
                  (id) => !TEAM_ENTRY_EFFECTS.some(([known]) => known === id),
                )"
                :key="id"
                :label="`效果 #${id}`"
                :value="id"
              />
            </el-select>
          </label>
        </template>
        <template #after-metric>
          <FormationPanelConditions
            :floor="target?.targetScore"
            :ranges="target?.ranges ?? []"
            @update:floor="editableTarget().targetScore = $event"
            @add:range="addRange"
            @update:range="
              (index, range) => (editableTarget().ranges![index] = range)
            "
            @remove:range="editableTarget().ranges?.splice($event, 1)"
          />
          <label class="config-field">
            <span>队内最高属性</span>
            <el-select
              :model-value="target?.highestStat ?? ''"
              aria-label="队内最高属性"
              placeholder="不限"
              :append-to="dialogHost ?? undefined"
              popper-class="onmyoji-flow-popper"
              @update:model-value="
                editableTarget().highestStat = $event || null
              "
            >
              <el-option value="" label="不限" />
              <el-option
                v-if="
                  target?.highestStat &&
                  !formationStats.some(({ id }) => id === target?.highestStat)
                "
                :value="target.highestStat"
                :label="target.highestStat"
              />
              <el-option
                v-for="{ id, label } in formationStats"
                :key="id"
                :value="id"
                :label="label"
              />
            </el-select>
          </label>
        </template>
      </FormationYuhunFields>
      <section class="config-section">
        <h3>额外属性与筛选</h3>
        <div class="config-pair">
          <label
            v-for="[key, label, unit] in bonuses"
            :key="key"
            class="config-field"
          >
            <span>{{ label }}{{ unit ? `（${unit}）` : "" }}</span>
            <el-input-number
              :model-value="bonusValue(key)"
              :min="0"
              :controls="false"
              :aria-label="label"
              placeholder="0"
              @update:model-value="setBonus(key, $event)"
            />
          </label>
        </div>
        <div class="config-checks">
          <el-checkbox
            :model-value="target?.sixStarOnly ?? false"
            @update:model-value="editableTarget().sixStarOnly = $event === true"
            >仅六星</el-checkbox
          >
          <el-checkbox
            :model-value="target?.maxLevelOnly ?? false"
            @update:model-value="
              editableTarget().maxLevelOnly = $event === true
            "
            >仅满级</el-checkbox
          >
          <el-checkbox
            :model-value="target?.excludeOccupied ?? false"
            @update:model-value="
              editableTarget().excludeOccupied = $event === true
            "
            >排除已占用御魂</el-checkbox
          >
          <el-checkbox
            :model-value="target?.scope === 'unequipped'"
            @update:model-value="
              editableTarget().scope = $event === true ? 'unequipped' : 'all'
            "
            >仅未装备御魂</el-checkbox
          >
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.config-toggle,
.config-toggle > label,
.config-checks {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px 10px;
}
.config-toggle > label {
  font-weight: 600;
}
.config-toggle > span {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
.config-body {
  display: grid;
  margin-top: 10px;
  gap: 12px;
}
.config-section {
  display: grid;
  align-content: start;
  gap: 10px;
  min-width: 0;
  padding: 14px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
}
.config-section h3 {
  margin: 0;
  color: var(--el-text-color-primary);
  font-size: 13px;
}
.config-pair {
  display: grid;
  gap: 8px;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 106px), 1fr));
}
.config-field {
  display: grid;
  gap: 5px;
  min-width: 0;
  color: var(--el-text-color-regular);
  font-size: 12px;
}
.config-field :deep(.el-input-number) {
  width: 100%;
}
.config-field :deep(.el-input-number .el-input__inner) {
  text-align: start;
}
.config-checks :deep(.el-checkbox) {
  height: 26px;
  margin-inline-end: 6px;
}
</style>
