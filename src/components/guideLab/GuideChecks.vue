<script setup lang="ts">
import { computed, ref, watch } from "vue";
import type { LabRow } from "@/utils/guideLab/engine";
import type { GuideDraft } from "@/utils/guideLab/draft";

const props = defineProps<{
  rows: LabRow[];
  draft: GuideDraft;
  warning?: string;
  expected?: string[];
}>();
const emit = defineEmits<{
  adopt: [
    info: {
      idx: number;
      when: string;
      pickOverrides: Record<string, string[]>;
    },
  ];
}>();
const labels: Record<string, string> = {
  build: "配装",
  operation: "操作",
  draft: "翻牌",
  review: "待核对",
};
function picks(items: { slot: number; hero: string }[]) {
  return (
    items
      .map((p) => "①②③④⑤"[p.slot - 1] + " " + p.hero)
      .sort()
      .join("　") || "未提取"
  );
}
const issues = ref(false);
const active = ref(-1);
const idx = ref(-1);
const when = ref("");
const page = ref(0);
const limit = 8;
const lines = computed(() =>
  props.rows.map((row, i) => {
    const found = row.scores.filter((p) => p.suggested);
    const rule = picks(row.rule.filter((p) => p.slot === 4 || p.slot === 5));
    const model = picks(found);
    const different = rule !== model;
    const collision =
      new Set(found.map((p) => p.slot)).size < found.length ||
      new Set(found.map((p) => p.hero)).size < found.length;
    const risk = !!(
      row.warning ||
      collision ||
      (found.length &&
        (row.route.label !== "draft" ||
          /不选|不要|不出|是对面|是对方|别出|不会|大概率|不用换|对方.{0,6}手/.test(
            row.text,
          )))
    );
    return { row, i, found, model, rule, different, collision, risk };
  }),
);
const flagged = computed(() =>
  lines.value.filter((l) => l.different || l.risk),
);
const shown = computed(() => (issues.value ? flagged.value : lines.value));
const pages = computed(() => Math.ceil(shown.value.length / limit));
watch([issues, () => props.rows], () => {
  page.value = 0;
  active.value = -1;
});
watch(page, () => {
  active.value = -1;
});
function edit(i: number) {
  active.value = i;
  idx.value = props.draft.matchups.length === 1 ? 0 : -1;
  when.value = "";
}
function adopt() {
  const line = lines.value[active.value];
  if (
    !line?.found.length ||
    line.collision ||
    !when.value.trim() ||
    idx.value < 0
  )
    return;
  const pickOverrides = Object.fromEntries(
    line.found.map((p) => [p.slot, [p.hero]]),
  );
  emit("adopt", { idx: idx.value, when: when.value.trim(), pickOverrides });
  active.value = -1;
}
</script>
<template>
  <div class="checks">
    <div class="bar">
      <span class="meta">{{ lines.length }} 个片段</span
      ><label class="meta"
        ><input v-model="issues" type="checkbox" />差异与风险 ({{
          flagged.length
        }})</label
      >
    </div>
    <p class="meta">
      模型建议需手动加入草稿。分数 ≥ 0.5 时列出，不代表准确率。
    </p>
    <p v-if="warning" class="caution">{{ warning }}</p>
    <article
      v-for="l in shown.slice(page * limit, (page + 1) * limit)"
      :key="l.i"
    >
      <div class="bar meta">
        <span>原文 {{ l.i + 1 }}</span
        ><span
          >{{ labels[l.row.route.label] }} ·
          {{ Math.round(l.row.route.score * 100) }}%</span
        >
      </div>
      <p class="quote">{{ l.row.text }}</p>
      <div class="compare">
        <span>规则</span><span>{{ l.rule }}</span> <span>建议</span
        ><strong :class="{ diff: l.different }">{{ l.model }}</strong>
        <template v-if="expected?.[l.i]"
          ><span>预期</span><span>{{ expected[l.i] }}</span></template
        >
      </div>
      <p v-if="l.risk" class="caution">
        {{
          l.row.warning ||
          (l.collision
            ? "候选手位冲突，请对照原文。"
            : "请核对敌我、否定或操作语义。")
        }}
      </p>
      <div class="bar">
        <details v-if="l.row.scores.length">
          <summary>候选分数</summary>
          <div
            class="scores"
            v-for="s in l.row.scores"
            :key="s.hero + s.slot"
            :class="{ diff: s.suggested }"
          >
            {{ s.slot }}手 · {{ s.hero }}　{{ s.score.toFixed(3) }}
          </div>
        </details>
        <button
          v-if="
            l.different &&
            l.found.length &&
            !l.collision &&
            draft.matchups.length &&
            active !== l.i
          "
          type="button"
          class="link"
          @click="edit(l.i)"
        >
          添加变阵
        </button>
      </div>
      <div v-if="active === l.i" class="change">
        <select v-model="idx" aria-label="变阵对局">
          <option disabled :value="-1">选择所属对局</option>
          <option v-for="(m, j) in draft.matchups" :key="j" :value="j">
            {{ j + 1 }} · {{ m.condition || "通用" }}
          </option>
        </select>
        <input
          v-model="when"
          placeholder="填写触发条件"
          aria-label="触发条件"
          maxlength="250"
        />
        <div class="bar">
          <button @click="active = -1">取消</button
          ><button :disabled="idx < 0 || !when.trim()" @click="adopt">
            确认加入
          </button>
        </div>
      </div>
    </article>
    <p v-if="!shown.length" class="meta">没有匹配的片段。</p>
    <div v-if="pages > 1" class="bar">
      <button :disabled="!page" @click="page--">上一页</button
      ><span>{{ page + 1 }} / {{ pages }}</span
      ><button :disabled="page >= pages - 1" @click="page++">下一页</button>
    </div>
  </div>
</template>
<style scoped>
.checks article {
  padding: 10px 0;
  border-top: 1px solid var(--line);
}
.checks > p {
  margin: 6px 0;
}
.compare {
  display: grid;
  grid-template-columns: 44px minmax(0, 1fr);
  gap: 3px 6px;
  margin-bottom: 4px;
  font-size: 12px;
}
.compare span:nth-child(odd),
summary {
  color: var(--muted);
}
.quote {
  margin: 4px 0 8px;
  font-weight: 500;
}
.scores,
summary {
  font-size: 12px;
  line-height: 24px;
}
.diff {
  color: var(--blue);
}
</style>
