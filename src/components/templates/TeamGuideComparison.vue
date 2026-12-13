<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import type { GraphDocument } from "@/ts/schema";
import type { GuidePresentation, TeamTemplateData } from "@/types/teamTemplate";
import { resolveAssetUrl } from "@/utils/assetUrl";
import { guideComparison } from "@/utils/guideComparison";

const props = defineProps<{
  data: TeamTemplateData;
  presentation: GuidePresentation;
  graph?: GraphDocument;
}>();

const showUnchanged = ref(false);
const comparison = computed(() =>
  guideComparison(props.data, props.presentation, props.graph),
);
const members = computed(() =>
  comparison.value.members.flatMap((member) => {
    const rows = showUnchanged.value
      ? member.rows
      : member.rows.filter((row) => row.changed);
    return rows.length ? [{ ...member, rows }] : [];
  }),
);
const copyState = ref<"ready" | "done" | "manual">("ready");
const manual = ref<HTMLTextAreaElement>();
const summaryFirst = computed(() => {
  const order = props.presentation.rules?.order;
  return (
    props.presentation.mode !== "original" &&
    order &&
    order.indexOf("summary") < order.indexOf("speed")
  );
});
const highlights = computed(() => {
  const { speed, summary } = comparison.value;
  const speedLines = [
    speed.text &&
      ("formatted" in speed
        ? speed.text
        : (speed.inferred ? "建议配速 " : "配速 ") + speed.text),
    speed.note,
  ];
  const panelLines =
    summary?.lines.map((line) =>
      [line.names, line.body].filter(Boolean).join(" "),
    ) ?? [];
  return (
    summaryFirst.value
      ? [...panelLines, ...speedLines]
      : [...speedLines, ...panelLines]
  )
    .filter(Boolean)
    .join("\n");
});
watch(highlights, () => {
  copyState.value = "ready";
});
async function copyHighlights() {
  const text = highlights.value;
  try {
    await navigator.clipboard.writeText(text);
    if (text === highlights.value) copyState.value = "done";
  } catch {
    if (text !== highlights.value) return;
    copyState.value = "manual";
    await nextTick();
    manual.value?.select();
  }
}
const imageUrl = (path: string) => resolveAssetUrl(path) as string;
</script>

<template>
  <section class="guide-comparison" aria-label="阵容码原始明细与当前成图对照">
    <header class="comparison-toolbar">
      <button
        v-if="highlights"
        type="button"
        class="copy-highlights"
        @click="copyHighlights"
      >
        {{
          copyState === "done"
            ? "已复制"
            : comparison.summary?.lines.length
              ? "复制要点"
              : "复制配速"
        }}
      </button>
      <label>
        <input v-model="showUnchanged" type="checkbox" />
        显示未变化项
      </label>
    </header>

    <label class="comparison-manual" v-if="copyState === 'manual'">
      长按或选中下方文字复制
      <textarea ref="manual" readonly rows="5" :value="highlights" />
    </label>
    <div class="comparison-sections" :class="{ 'summary-first': summaryFirst }">
      <div
        v-if="comparison.speed.text"
        class="comparison-summary speed-summary"
      >
        <p>
          <strong v-if="!('formatted' in comparison.speed)">配速</strong>
          <span v-if="comparison.speed.inferred" class="comparison-suggestion">
            建议
          </span>
          <span>{{ comparison.speed.text }}</span>
        </p>
        <p v-if="comparison.speed.note">{{ comparison.speed.note }}</p>
        <template v-if="comparison.exactSpeed?.text">
          <p><strong>按码条件</strong> {{ comparison.exactSpeed.text }}</p>
          <p v-if="comparison.exactSpeed.note">
            {{ comparison.exactSpeed.note }}
          </p>
        </template>
      </div>

      <div v-if="comparison.summary?.lines.length" class="comparison-summary">
        <p v-if="comparison.summary.heading" class="summary-heading">
          <strong>{{ comparison.summary.heading }}</strong>
        </p>
        <p
          v-for="({ names, body }, index) in comparison.summary.lines"
          :key="index"
        >
          <strong v-if="names">{{ names }}</strong> {{ body }}
        </p>
      </div>
    </div>
    <table
      v-if="members.length"
      class="comparison-table"
      aria-label="逐位成员对照"
    >
      <colgroup>
        <col class="label-column" />
        <col />
        <col />
      </colgroup>
      <thead>
        <tr>
          <th scope="col">项目</th>
          <th scope="col" class="original-heading">原始明细</th>
          <th scope="col" class="displayed-heading">当前成图</th>
        </tr>
      </thead>
      <tbody v-for="member in members" :key="member.slot">
        <tr class="member-heading">
          <th scope="rowgroup" colspan="3">
            <img
              v-if="member.avatar"
              :src="imageUrl(member.avatar)"
              alt=""
              loading="lazy"
            />
            {{ member.name }}
          </th>
        </tr>
        <tr
          v-for="row in member.rows"
          :key="row.key"
          :class="{ changed: row.changed && row.original !== row.displayed }"
        >
          <th scope="row">{{ row.label }}</th>
          <td class="original-value">
            <span v-if="row.original"
              ><template v-for="(part, index) in row.parts" :key="index"
                ><del v-if="part.removed">{{ part.text }}</del
                ><span v-else>{{ part.text }}</span></template
              ></span
            >
            <span v-else class="muted">码中未单列</span>
          </td>
          <td class="displayed-value">
            <div v-if="row.icons?.length" class="suit-icons">
              <img
                v-for="(icon, index) in row.icons"
                :key="index"
                :src="imageUrl(icon.avatar)"
                :alt="icon.name"
                :title="icon.name"
                loading="lazy"
              />
            </div>
            <span v-if="row.displayed">{{ row.displayed }}</span>
            <span v-else-if="!row.location" class="muted">已省略</span>
            <span v-if="row.location" class="comparison-place">{{
              row.location
            }}</span>
            <small v-if="row.reason" class="comparison-reason">{{
              row.reason
            }}</small>
          </td>
        </tr>
      </tbody>
    </table>
    <p v-else class="comparison-empty" role="status">
      {{
        comparison.members.length
          ? "逐位成员的显示值没有变化。"
          : "此阵容没有可对照的成员。"
      }}
    </p>
  </section>
</template>

<style scoped>
.comparison-sections {
  display: flex;
  flex-direction: column;
}
.summary-first .speed-summary {
  order: 1;
}
.guide-comparison {
  --comparison-ink: #253946;
  --comparison-muted: #526471;
  --comparison-line: #dbe4e5;
  --comparison-old: #88333b;
  --comparison-new: #08695f;
  min-inline-size: 0;
  color: var(--comparison-ink);
  overflow-wrap: anywhere;
  font-family: -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif;
  font-size: 14px;
  font-variant-numeric: tabular-nums;
  line-height: 1.45;
}
.comparison-toolbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
  justify-content: flex-end;
  margin-block-end: 6px;
}
.copy-highlights {
  margin-inline-end: auto;
  min-height: 38px;
  padding: 5px 10px;
  border: 1px solid var(--comparison-line);
  border-radius: 6px;
  cursor: pointer;
  font: inherit;
  color: var(--comparison-new);
  background: #fff;
}
.comparison-manual textarea {
  display: block;
  color: inherit;
  font: inherit;
  margin-block: 4px 10px;
  width: 100%;
  box-sizing: border-box;
}
.comparison-toolbar label {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  min-block-size: 44px;
  padding-inline: 6px;
  cursor: pointer;
}
.comparison-toolbar input {
  inline-size: 16px;
  block-size: 16px;
  margin: 0;
  accent-color: var(--comparison-new);
}
.comparison-toolbar input:focus-visible {
  outline: 2px solid var(--comparison-new);
  outline-offset: 3px;
}
.comparison-summary {
  margin-block-end: 12px;
  padding: 10px 12px;
  border-inline-start: 3px solid #9bc9c1;
  border-radius: 5px;
  background: #f0f8f6;
}
.comparison-summary p {
  margin: 0;
}
.comparison-summary p + p {
  margin-block-start: 5px;
}
.comparison-summary strong {
  margin-inline-end: 5px;
}
.summary-heading {
  color: var(--comparison-new);
}
.comparison-suggestion,
.comparison-place {
  display: inline-block;
  margin-inline-end: 6px;
  padding: 1px 5px;
  border-radius: 4px;
  font-size: 12px;
  font-weight: 650;
}
.comparison-suggestion {
  color: #664412;
  background: #fff0ce;
}
.comparison-place {
  margin-inline: 4px 0;
  color: var(--comparison-new);
  background: #e2f0ec;
}
.comparison-table {
  inline-size: 100%;
  table-layout: fixed;
  border-collapse: separate;
  border-spacing: 0;
  border: 1px solid var(--comparison-line);
  border-radius: 7px;
  background: #fff;
}
.label-column {
  inline-size: 24%;
}
.comparison-table th,
.comparison-table td {
  padding: 8px 9px;
  border-block-end: 1px solid var(--comparison-line);
  text-align: start;
  vertical-align: top;
  white-space: pre-line;
}
.comparison-table thead th {
  background: #edf2f3;
  font-weight: 700;
}
.comparison-table thead th:first-child {
  border-start-start-radius: 6px;
}
.comparison-table thead th:last-child {
  border-start-end-radius: 6px;
}
.comparison-table .original-heading {
  color: var(--comparison-old);
  background: #fbe8e8;
}
.comparison-table .displayed-heading {
  color: var(--comparison-new);
  background: #daf0e9;
}
.member-heading th {
  background: #f4f7f7;
}
.member-heading img {
  inline-size: 27px;
  block-size: 27px;
  margin-inline-end: 5px;
  border-radius: 50%;
  vertical-align: middle;
  object-fit: cover;
}
.comparison-table tbody th[scope="row"] {
  color: var(--comparison-muted);
  font-weight: 600;
}
.comparison-table tbody:last-child tr:last-child :is(th, td) {
  border-block-end: 0;
}
.changed .original-value {
  color: var(--comparison-old);
  background: #fff8f7;
}
.changed .displayed-value {
  color: var(--comparison-new);
  background: #f2faf6;
  font-weight: 660;
}
.original-value del {
  border-radius: 2px;
  background: #f9dfe1;
  text-decoration-thickness: 1px;
  text-decoration-color: #b9474a;
}
.comparison-reason,
.muted {
  color: var(--comparison-muted);
  font-weight: 400;
}
.comparison-reason {
  display: block;
  margin-block-start: 2px;
  font-size: 12px;
}
.suit-icons {
  display: flex;
  flex-wrap: wrap;
  gap: 3px;
  margin-block-end: 3px;
}
.suit-icons img {
  inline-size: 24px;
  block-size: 24px;
  border-radius: 50%;
  object-fit: cover;
}
.comparison-empty {
  margin: 0;
  color: var(--comparison-muted);
}
@media (max-width: 520px) {
  .comparison-table th,
  .comparison-table td {
    padding: 8px 5px;
  }
  .comparison-table tbody th[scope="row"] {
    font-size: 13px;
  }
}
</style>
