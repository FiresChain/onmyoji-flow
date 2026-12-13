<script setup lang="ts">
import { computed, ref, watch } from "vue";
import type { TeamTemplateData } from "@/types/teamTemplate";
import type { TrialFieldEntry } from "@/types/templateTrial";
import { resolveAssetUrl } from "@/utils/assetUrl";
import { guideMainStats } from "@/utils/guidePhrases";

const props = defineProps<{
  data: TeamTemplateData;
  slot: number | null;
  entries: TrialFieldEntry[];
  selectedId?: string;
}>();
const emit = defineEmits<{ select: [id: string] }>();

const groupNames = {
  team: "阵容信息",
  guide: "攻略要点",
  import: "导入",
  member: "成员信息",
  skills: "技能",
  sets: "御魂",
  stats: "主属性",
  conditions: "指标与门槛",
};
type Group = keyof typeof groupNames;
function groupFor(field: string): Group {
  if (props.slot === null) {
    if (field === "teamQr") return "import";
    return field === "speedChain" || field === "summary" ? "guide" : "team";
  }
  if (field === "main" || field === "name") return "member";
  if (field === "skills" || field === "skillName" || field.startsWith("skill-"))
    return "skills";
  if (field === "sets" || field === "yuhunName" || field.startsWith("yuhun-"))
    return "sets";
  if (field === "mainStats") return "stats";
  return "conditions";
}

const assetUrl = (value: string) => resolveAssetUrl(value) as string;
const member = computed(() =>
  props.slot === null ? undefined : props.data.members[props.slot],
);
const statSlots = [2, 4, 6] as const;
const statChoices = [
  /^[攻生防速X](?:·[攻生防速X])*$/,
  /^[攻生防命抗X](?:·[攻生防命抗X])*$/,
  /^(?:[攻生防暴X]|暴伤)(?:·(?:[攻生防暴X]|暴伤))*$/,
];

function mainStatValues(value: string) {
  const parts = guideMainStats(value).split("/");
  if (
    parts.length === statSlots.length &&
    parts.every((part, index) => statChoices[index].test(part))
  ) {
    return statSlots.map((slot, index) => ({ slot, value: parts[index] }));
  }
  return [];
}

const redactCode = (value: string) =>
  props.data.teamCode ? value.replaceAll(props.data.teamCode, "") : value;

const entries = computed(() =>
  props.entries.filter((entry) => entry.slot === props.slot),
);
const suitFor = (field: string) => {
  const match = /^yuhun-(\d+)$/.exec(field);
  return match ? member.value?.yuhun[Number(match[1])] : undefined;
};
const hasSuitRows = computed(() =>
  entries.value.some(({ field }) => /^yuhun-\d+$/.test(field)),
);
const activeSuits = computed(
  () =>
    new Set(
      entries.value.flatMap(({ field, visible }) => {
        const asset = visible ? suitFor(field) : undefined;
        return asset ? [asset.assetId] : [];
      }),
    ),
);
const suitDetails = computed(() =>
  (member.value?.yuhun ?? []).flatMap(({ assetId, name }) => {
    const count = member.value?.suitCounts?.[assetId];
    return count && name && !activeSuits.value.has(assetId)
      ? [`${count}件套 · ${redactCode(name)}`]
      : [];
  }),
);

const rows = computed(() =>
  entries.value.map((entry) => {
    const group = groupFor(entry.field);
    const suit = suitFor(entry.field);
    const count = suit && member.value?.suitCounts?.[suit.assetId];
    const value =
      entry.field === "teamQr"
        ? entry.visible
          ? "已生成二维码"
          : ""
        : redactCode(
            entry.value || (!entry.visible && suit ? entry.original : ""),
          );
    const icons =
      entry.visible && entry.field !== "teamQr"
        ? entry.field === "sets" && !hasSuitRows.value
          ? (member.value?.yuhun ?? []).flatMap(({ avatar, name }) =>
              avatar ? [{ url: assetUrl(avatar), name }] : [],
            )
          : entry.icon
            ? [{ url: assetUrl(entry.icon), name: undefined }]
            : []
        : [];
    const available = entry.visible && !!(value.trim() || icons.length);
    return {
      entry,
      group,
      available,
      icons,
      label: count ? `${count}件套` : redactCode(entry.label),
      value,
      suitDetails: entry.field === "sets" && available ? suitDetails.value : [],
      stats:
        available && entry.field === "mainStats" ? mainStatValues(value) : [],
      reason:
        redactCode(entry.reason ?? "") ||
        (available ? "" : entry.visible ? "暂无内容" : "当前成图不显示"),
    };
  }),
);
const repeated = computed(() =>
  Math.max(
    0,
    ...rows.value.map((row) =>
      row.entry.slot && row.entry.editable ? row.entry.linked : 0,
    ),
  ),
);
const hiddenRows = computed(() => rows.value.filter((row) => !row.available));
const groups = computed(() => [
  ...(Object.keys(groupNames) as Group[]).flatMap((name) => {
    const items = rows.value.filter(
      (row) => row.available && row.group === name,
    );
    return items.length
      ? [{ name, label: groupNames[name], items, collapsible: false }]
      : [];
  }),
  ...(hiddenRows.value.length
    ? [
        {
          name: "hidden",
          label: "隐藏或缺失字段",
          items: hiddenRows.value,
          collapsible: true,
        },
      ]
    : []),
]);
const showHidden = ref(false);
watch([() => props.slot, () => props.data], () => (showHidden.value = false));
watch(
  [() => props.selectedId, hiddenRows],
  ([id, hidden]) => {
    if (hidden.some(({ entry }) => entry.id === id)) showHidden.value = true;
  },
  { immediate: true },
);

function hideBrokenImage(event: Event) {
  (event.currentTarget as HTMLImageElement).hidden = true;
}
</script>

<template>
  <div class="team-slot-fields">
    <p v-if="repeated > 1" class="linked-caption">
      重复字段 · 一处改动同步 {{ repeated }} 位
    </p>
    <section
      v-for="group in groups"
      :key="group.name"
      class="field-group"
      :aria-label="group.label"
    >
      <button
        v-if="group.collapsible"
        class="field-group-toggle"
        type="button"
        :aria-expanded="showHidden"
        @click="showHidden = !showHidden"
      >
        {{ group.label }}（{{ group.items.length }}）
        <span class="field-arrow" aria-hidden="true"></span>
      </button>
      <p v-else class="field-group-label" aria-hidden="true">
        {{ group.label }}
      </p>
      <ul v-if="!group.collapsible || showHidden" class="field-rows">
        <li v-for="row in group.items" :key="row.entry.id">
          <button
            class="field-row"
            :class="{
              'is-hidden': !row.available,
              'is-condition': row.group === 'conditions',
            }"
            type="button"
            :data-field-id="row.entry.id"
            :aria-pressed="selectedId === row.entry.id"
            @click="emit('select', row.entry.id)"
          >
            <span class="field-label">{{ row.label }}</span>
            <span class="field-body">
              <span
                v-if="row.stats.length"
                class="field-stats"
                :title="row.value"
              >
                <span
                  v-for="stat in row.stats"
                  :key="stat.slot"
                  class="field-stat"
                >
                  <small>{{ stat.slot }} 号位</small>
                  <strong>{{ stat.value }}</strong>
                </span>
              </span>
              <span
                v-else-if="row.value || row.icons.length"
                class="field-content"
              >
                <span v-if="row.icons.length" class="field-icons">
                  <img
                    v-for="(icon, index) in row.icons"
                    :key="`${index}:${icon.url}`"
                    :src="icon.url"
                    :title="icon.name"
                    alt=""
                    @error="hideBrokenImage"
                  />
                </span>
                <span v-if="row.value" class="field-value" :title="row.value">{{
                  row.value
                }}</span>
              </span>
              <small v-if="row.suitDetails.length" class="field-hint">{{
                row.suitDetails.join(" / ")
              }}</small>
              <small v-if="row.reason" class="field-hint">{{
                row.reason
              }}</small>
            </span>
            <span class="field-arrow" aria-hidden="true"></span>
          </button>
        </li>
      </ul>
    </section>
    <p v-if="!groups.length" class="field-empty" role="status">
      {{ member && !member.occupied ? "此槽位为空" : "暂无试排字段" }}
    </p>
  </div>
</template>

<style scoped>
.linked-caption {
  margin: 0 0 8px;
  padding: 6px 8px;
  border-radius: 4px;
  background: var(--el-color-primary-light-9, #eaf4ff);
  color: var(--el-text-color-regular, #526672);
  font-size: 12px;
}

.team-slot-fields {
  min-inline-size: 0;
  color: var(--el-text-color-primary, #303133);
  font-size: 13px;
  line-height: 1.35;
}
.field-group + .field-group {
  margin-block-start: 8px;
}
.field-group-label {
  margin: 0;
  padding: 2px 6px 3px;
  border-block-end: 1px solid var(--el-border-color-lighter, #ebeef5);
  color: var(--el-text-color-secondary, #73767a);
  font-size: 11px;
  font-weight: 600;
}
.field-group-toggle {
  display: flex;
  justify-content: space-between;
  align-items: center;
  inline-size: 100%;
  min-block-size: 36px;
  padding: 3px 8px 3px 6px;
  border: 0;
  border-block-start: 1px solid var(--el-border-color-lighter, #ebeef5);
  background: transparent;
  color: var(--el-text-color-secondary, #73767a);
  font: inherit;
  font-size: 12px;
  text-align: start;
  cursor: pointer;
}
.field-group-toggle:hover {
  background: var(--el-fill-color-light, #f5f7fa);
}
.field-group-toggle[aria-expanded="true"] .field-arrow {
  transform: rotate(135deg);
}
.field-rows {
  margin: 0;
  padding: 0;
  list-style: none;
}
.field-row {
  display: grid;
  grid-template-columns: minmax(68px, 25%) minmax(0, 1fr) 8px;
  align-items: center;
  gap: 8px;
  inline-size: 100%;
  min-block-size: 36px;
  box-sizing: border-box;
  padding: 4px 8px 4px 6px;
  border: 0;
  border-radius: var(--el-border-radius-base, 4px);
  color: inherit;
  background: transparent;
  font: inherit;
  text-align: start;
  cursor: pointer;
}
.field-row:hover {
  background: var(--el-fill-color-light, #f5f7fa);
}
.field-row[aria-pressed="true"] {
  background: var(--el-color-primary-light-9, #ecf5ff);
  box-shadow: inset 2px 0 var(--el-color-primary, #409eff);
}
.field-row:focus-visible,
.field-group-toggle:focus-visible {
  outline: 2px solid var(--el-color-primary, #409eff);
  outline-offset: -2px;
}
.field-label {
  overflow-wrap: anywhere;
  font-weight: 600;
}
.field-row.is-hidden .field-label {
  color: var(--el-text-color-regular, #606266);
}
.field-body {
  min-inline-size: 0;
}
.field-hint,
.field-empty {
  color: var(--el-text-color-secondary, #73767a);
  overflow-wrap: anywhere;
  font-size: 12px;
}
.field-hint {
  display: block;
  margin-block-start: 2px;
  font-size: 11px;
}
.field-empty {
  margin: 4px 6px;
}
.field-content,
.field-icons {
  display: flex;
  min-inline-size: 0;
  align-items: center;
  gap: 4px;
}
.field-content {
  flex-wrap: wrap;
  gap: 4px 6px;
}
.field-icons {
  flex-wrap: wrap;
}
.field-icons img {
  inline-size: 20px;
  block-size: 20px;
  object-fit: contain;
}
.field-value {
  display: -webkit-box;
  min-inline-size: 0;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow-wrap: anywhere;
  white-space: pre-line;
}
.is-condition .field-value {
  font-weight: 500;
  font-variant-numeric: tabular-nums;
}
.field-stats {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  align-items: stretch;
  gap: 3px;
}
.field-stat {
  padding: 1px 2px 2px;
  border-radius: var(--el-border-radius-base, 4px);
  color: var(--el-text-color-primary, #303133);
  background: var(--el-fill-color-light, #f5f7fa);
  overflow-wrap: anywhere;
  text-align: center;
}
.field-stat small {
  display: block;
  color: var(--el-text-color-secondary, #73767a);
  font-size: 10px;
}
.field-stat strong {
  font-size: 12px;
}
.field-arrow {
  justify-self: end;
  inline-size: 5px;
  block-size: 5px;
  border-block-start: 1px solid currentColor;
  border-inline-end: 1px solid currentColor;
  color: var(--el-text-color-secondary, #73767a);
  transform: rotate(45deg);
}
</style>
