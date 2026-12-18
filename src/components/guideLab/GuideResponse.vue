<script setup lang="ts">
import { computed, defineAsyncComponent, ref } from "vue";
import { ArrowRight, Document } from "@element-plus/icons-vue";
import type { analyzeGuide } from "@/utils/guideLab/engine";
import { examples } from "@/utils/guideLab/examples";
import { toLineupMatchup } from "@/utils/guideLab/lineupEditor";
import type { GuideDraft } from "@/utils/guideLab/draft";
import { emptyDojo } from "@/utils/dojoProject";
import { useGlobalMessage } from "@/ts/useGlobalMessage";

const GuideDraftEditor = defineAsyncComponent(
  () => import("./GuideDraftEditor.vue"),
);
const GuideChecks = defineAsyncComponent(() => import("./GuideChecks.vue"));
const props = defineProps<{
  data?: ReturnType<typeof analyzeGuide>;
  original?: string;
  busy: boolean;
  addGuide: (draft: GuideDraft, theme: string, original?: string) => void;
  appendGuide?: (draft: GuideDraft, original?: string) => void;
}>();
const draft = defineModel<GuideDraft>({ required: true });
const { showMessage } = useGlobalMessage();
const error = ref("");
const opened = ref(false);
const focusItem = ref<{ kind: "matchup"; index: number }>();
const summary = computed(() => {
  const { matchups, builds, onmyoji, unresolved } = draft.value;
  const lineups = matchups.reduce(
    (n, m) => n + toLineupMatchup(m).base.length,
    0,
  );
  return [
    matchups.length && matchups.length + " 组对局",
    lineups && lineups + " 套阵容",
    builds.length && builds.length + " 份配装",
    onmyoji.length && onmyoji.length + " 位阴阳师",
    unresolved.length && unresolved.length + " 项待确认",
  ]
    .filter(Boolean)
    .join(" · ");
});

function openDraft(index?: number) {
  error.value = "";
  focusItem.value = index == null ? undefined : { kind: "matchup", index };
  opened.value = true;
}
function applyDraft(next: GuideDraft, append = false) {
  if (props.busy) return;
  try {
    if (append) {
      if (!props.appendGuide)
        throw new Error("当前 PVP 画布已切换，请重新打开草稿。");
      props.appendGuide(next, props.original);
    } else props.addGuide(next, emptyDojo().theme, props.original);
    draft.value = next;
    opened.value = false;
    showMessage("success", append ? "已追加到当前攻略" : "攻略已导入新画布");
  } catch (e) {
    error.value = e instanceof Error ? e.message : "导入失败，请检查草稿。";
  }
}
function addChange(info: {
  idx: number;
  when: string;
  pickOverrides: Record<string, string[]>;
}) {
  const m = draft.value.matchups[info.idx];
  if (!m) return;
  m.changes.push({ when: info.when, pickOverrides: info.pickOverrides });
  openDraft(info.idx);
}
</script>
<template>
  <div class="ai-group result">
    <p class="draft-summary">{{ summary }}</p>
    <button
      type="button"
      class="flow-action view-draft"
      :disabled="busy"
      aria-haspopup="dialog"
      @click="openDraft()"
    >
      <Document />查看草稿<ArrowRight />
    </button>
    <GuideDraftEditor
      v-if="opened"
      :draft="draft"
      :original="original"
      :focus-item="focusItem"
      :error="error"
      @close="opened = false"
      :append-available="!!appendGuide"
      @append="applyDraft($event, true)"
      @apply="applyDraft"
    />
    <details v-if="data">
      <summary>逐句对照</summary>
      <GuideChecks
        :rows="data.rows"
        :draft="draft"
        :warning="data.warning"
        :expected="examples.find((e) => e.text === original)?.expected"
        @adopt="addChange"
      />
    </details>
  </div>
</template>
<style scoped>
.draft-summary {
  color: var(--el-text-color-regular);
}
.ai-panel button.view-draft {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  border-radius: 8px;
}
.view-draft svg {
  width: 16px;
  height: 16px;
}
.view-draft svg:last-child {
  margin-left: auto;
  width: 12px;
  color: inherit;
}
</style>
