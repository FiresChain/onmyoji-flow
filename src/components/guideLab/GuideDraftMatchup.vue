<script setup lang="ts">
import type { CandidateEdit } from "@/utils/dojoMatchup";
import type { DojoBuildChoice } from "@/utils/buildChoices";
import { nextTick, ref, computed } from "vue";
import {
  ArrowUp,
  EditPen,
  CopyDocument,
  Delete,
  Plus,
} from "@element-plus/icons-vue";
import GuideDraftPortrait from "./GuideDraftPortrait.vue";
import GuideDraftChoices from "./GuideDraftChoices.vue";
import { MAX_GUIDE_LINEUPS } from "@/utils/guideLab/draft";
import {
  blankBase,
  setGuideBuildRefs,
  type DraftOption,
  type GuideMatchup,
  type GuideBuildChoice,
} from "@/utils/guideLab/draftEditor";

const props = defineProps<{
  heroes: DraftOption[];
  masters: DraftOption[];
  builds: (GuideBuildChoice | DojoBuildChoice)[];
  catalogOnly?: boolean;
  initialLineup?: number;
}>();
const emit = defineEmits<{
  pick: [lineup: number, slot: number, change: CandidateEdit];
  insert: [copyIndex?: number];
  remove: [index: number];
}>();
const matchup = defineModel<GuideMatchup>({ required: true });
const list = ref<HTMLElement>();
const expanded = ref<number | null>(
  props.initialLineup !== undefined && matchup.value.base[props.initialLineup]
    ? props.initialLineup
    : matchup.value.base.length === 1
      ? 0
      : null,
);
const hands = computed(() => [
  ...["一手", "二手", "三手", "四手", "五手", "六手"].slice(
    0,
    Math.max(5, ...matchup.value.base.map((row) => row.picks.length)),
  ),
  "阴阳师",
]);
function buildLabel(key?: string | null) {
  return key && props.builds.find((build) => build.key === key)?.summary;
}
async function expand(index: number, isNew = false) {
  expanded.value = index;
  await nextTick();
  const card = list.value?.querySelector<HTMLElement>(".draft-card");
  card?.scrollIntoView?.({ block: "nearest" });
  card
    ?.querySelector<HTMLElement>(isNew ? ".lineup-title" : ".icon-only")
    ?.focus({ preventScroll: true });
}
function remove(index: number) {
  if (props.catalogOnly) emit("remove", index);
  else matchup.value.base.splice(index, 1);
  expanded.value = matchup.value.base.length === 1 ? 0 : null;
}
function addLineup(copyIndex?: number) {
  const rows = matchup.value.base;
  if (rows.length >= MAX_GUIDE_LINEUPS) return;
  const index = copyIndex === undefined ? rows.length : copyIndex + 1;
  if (props.catalogOnly) {
    emit("insert", copyIndex);
    void expand(index, true);
    return;
  }
  const row: GuideMatchup["base"][number] =
    copyIndex === undefined
      ? blankBase()
      : JSON.parse(JSON.stringify(rows[copyIndex]));
  delete row.label;
  rows.splice(index, 0, row);
  void expand(index, true);
}
function updateNotes(event: Event) {
  matchup.value.operations = (event.target as HTMLTextAreaElement).value.split(
    "\n",
  );
}
</script>

<template>
  <section
    class="draft-section"
    ref="list"
    :style="{ '--hand-count': hands.length }"
  >
    <header class="draft-section-heading">
      <h3>我方阵容</h3>
      <button
        type="button"
        class="flow-action draft-button"
        :disabled="matchup.base.length >= MAX_GUIDE_LINEUPS"
        @click="addLineup()"
      >
        <Plus /> 新增阵容
      </button>
    </header>
    <div
      v-if="matchup.base.length > 1"
      class="overview-head"
      aria-hidden="true"
    >
      <span>阵容</span>
      <span v-for="hand in hands" :key="hand">{{ hand }}</span>
    </div>
    <template v-for="(base, index) in matchup.base" :key="index">
      <button
        v-if="expanded !== index"
        class="lineup-summary"
        type="button"
        :aria-label="'编辑阵容 ' + (index + 1)"
        :aria-description="
          [
            base.label,
            ...base.picks.map((p) => p.join('或') || '待定'),
            base.onmyoji.join('或'),
          ]
            .filter(Boolean)
            .join('，')
        "
        @click="expand(index)"
      >
        <strong>{{ base.label || "阵容 " + (index + 1) }}</strong>
        <span
          v-for="(names, slot) in [
            ...Array.from(
              { length: hands.length - 1 },
              (_, i) => base.picks[i] ?? [],
            ),
            base.onmyoji,
          ]"
          :key="slot"
          class="summary-slot"
        >
          <span v-if="names.length" class="portrait-stack" aria-hidden="true">
            <GuideDraftPortrait
              v-for="(name, i) in names.slice(0, 3)"
              :key="i"
              :name="name"
              :options="slot === hands.length - 1 ? masters : heroes"
            />
          </span>
          <span v-else class="empty-slot">—</span>
          <span class="summary-names">{{ names.join(" / ") || "待定" }}</span>
          <small v-if="base.buildRefs?.[slot + 1]?.some(Boolean)">{{
            base.buildRefs[slot + 1].map(buildLabel).filter(Boolean).join(" / ")
          }}</small>
        </span>
        <EditPen aria-hidden="true" />
      </button>
      <div
        v-else
        class="draft-card"
        role="group"
        :aria-label="'阵容 ' + (index + 1)"
      >
        <div class="lineup-header">
          <label class="lineup-label">
            <strong>阵容 {{ index + 1 }}</strong>
            <input
              class="lineup-title"
              v-model="base.label"
              placeholder="阵容名称（选填）"
              maxlength="1000"
            />
          </label>
          <button
            type="button"
            class="draft-button"
            :aria-label="'复制阵容 ' + (index + 1)"
            :disabled="matchup.base.length >= MAX_GUIDE_LINEUPS"
            @click="addLineup(index)"
          >
            <CopyDocument /> <span>复制</span>
          </button>
          <button
            type="button"
            class="draft-button draft-danger"
            :aria-label="'删除阵容 ' + (index + 1)"
            @click="remove(index)"
          >
            <Delete /> <span>删除</span>
          </button>
          <button
            v-if="matchup.base.length > 1"
            class="draft-button icon-only"
            type="button"
            :aria-label="'收起阵容 ' + (index + 1)"
            title="收起"
            @click="expanded = null"
          >
            <ArrowUp />
          </button>
        </div>
        <div class="draft-lineup">
          <div v-for="(_, j) in base.picks" :key="j" class="draft-slot">
            <strong>第 {{ j + 1 }} 手</strong>
            <GuideDraftChoices
              v-model="base.picks[j]"
              :catalog-only="catalogOnly"
              @pick="emit('pick', index, j + 1, $event)"
              :builds="builds"
              :refs-for-hand="base.buildRefs?.[j + 1]"
              @refs="setGuideBuildRefs(base, j + 1, $event)"
              :label="'第 ' + (j + 1) + ' 手'"
              :options="heroes"
            />
          </div>
          <div class="draft-slot master-slot">
            <strong>阴阳师</strong>
            <GuideDraftChoices
              v-model="base.onmyoji"
              :catalog-only="catalogOnly"
              @pick="emit('pick', index, 0, $event)"
              label="阴阳师"
              :options="masters"
            />
          </div>
        </div>
        <slot name="lineup-details" :index="index" />
      </div>
    </template>
    <p v-if="!matchup.base.length" class="draft-empty">还没有阵容。</p>
  </section>
  <label class="draft-field">
    文字说明
    <textarea
      :value="matchup.operations.join('\n')"
      rows="3"
      placeholder="补充翻牌思路、操作顺序或注意事项"
      @input="updateNotes"
    />
  </label>
</template>

<style scoped>
.lineup-summary,
.overview-head {
  display: grid;
  grid-template-columns:
    minmax(95px, 1.4fr) repeat(var(--hand-count, 6), minmax(0, 1fr))
    16px;
  gap: 8px;
  align-items: center;
  text-align: center;
  padding: 8px 12px;
  border: 1px solid var(--draft-line);
  border-radius: 8px;
}
.overview-head {
  padding-block: 0;
  border-color: transparent;
  color: var(--draft-muted);
  font-size: 12px;
}
.overview-head span:first-child,
.lineup-summary strong {
  text-align: start;
}
.lineup-summary {
  width: 100%;
  color: var(--draft-ink);
  font: inherit;
  font-size: 13px;
  cursor: pointer;
  background: var(--draft-surface);
  overflow-wrap: anywhere;
}
.lineup-summary:hover,
.lineup-summary:focus-visible {
  border-color: var(--draft-accent);
  background: var(--draft-selected);
}
.lineup-summary > svg {
  width: 16px;
  color: var(--draft-accent);
}
.summary-slot {
  display: grid;
  justify-items: center;
  gap: 3px;
  font-size: 12px;
}
.summary-slot small {
  color: var(--draft-accent);
  font-size: 11px;
}
.empty-slot {
  line-height: 28px;
  color: var(--draft-muted);
}
.portrait-stack {
  display: flex;
}
.portrait-stack :deep(.draft-portrait + .draft-portrait) {
  margin-left: -10px;
  box-shadow: 0 0 0 1px var(--draft-surface);
}
@media (max-width: 950px) {
  .lineup-summary,
  .overview-head {
    grid-template-columns: repeat(var(--hand-count, 6), minmax(0, 1fr));
    padding-inline: 6px;
    gap: 4px;
  }
  .lineup-summary {
    position: relative;
  }
  .lineup-summary strong {
    grid-column: 1/-1;
    padding-inline: 5px 24px;
    margin-bottom: 3px;
  }
  .lineup-summary > svg {
    position: absolute;
    top: 10px;
    right: 9px;
  }
  .overview-head span:first-child {
    display: none;
  }
}
@media (max-width: 520px) {
  .summary-slot {
    font-size: 11px;
    --draft-portrait-size: 22px;
  }
  .portrait-stack :deep(.draft-portrait + .draft-portrait) {
    margin-left: -12px;
  }
}
.lineup-header,
.lineup-label {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.lineup-label {
  flex: 1;
}
.lineup-label strong {
  flex: none;
  font-size: 13px;
}
.draft-lineup {
  display: grid;
  grid-template-columns: repeat(var(--hand-count, 6), minmax(0, 1fr));
  gap: 8px;
}
.draft-slot {
  position: relative;
  min-width: 0;
  display: grid;
  align-content: start;
  gap: 6px;
  padding: 6px;
  background: var(--draft-bg);
  border-radius: 8px;
}
.draft-slot > strong {
  text-align: center;
  color: var(--draft-muted);
  font-size: 12px;
  line-height: 24px;
}
.master-slot {
  background: var(--draft-selected);
}
.master-slot > strong {
  color: var(--draft-accent);
}
.draft-slot :deep(.choice-entry ~ .choice-add) {
  position: absolute;
  top: 6px;
  right: 5px;
  width: 24px;
  min-height: 24px;
  font-size: 0;
  gap: 0;
  padding: 0;
  border: 0;
  color: var(--draft-accent);
}
@media (max-width: 1050px) {
  .draft-lineup {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
@media (max-width: 520px) {
  .draft-lineup {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .lineup-header .draft-button span {
    display: none;
  }
  .lineup-header .draft-button {
    padding: 0;
    width: 34px;
  }
  .lineup-label {
    gap: 5px;
  }
}
</style>
