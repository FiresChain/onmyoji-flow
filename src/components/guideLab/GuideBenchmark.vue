<script setup lang="ts">
import { computed, ref, shallowRef } from "vue";
import { runBenchmark } from "@/utils/guideLab/benchmark";
type Picks = ReturnType<typeof runBenchmark>["rows"][number]["expected"];
function picks(items: Picks) {
  return (
    items
      .map((p) => p.slot + "手 " + p.hero)
      .sort()
      .join("、") || "不填手位"
  );
}
const result = shallowRef(runBenchmark());
const filter = ref("representative");
const page = ref(0);
const size = 6;
const rows = computed(() =>
  result.value.rows.map((item, i) => ({
    ...item,
    no: i + 1,
    correct: picks(item.predicted) === picks(item.expected),
  })),
);
const visible = computed(() =>
  rows.value.filter((r) => {
    switch (filter.value) {
      case "representative":
        return (r.no - 1) % 5 === 0;
      case "wrong":
        return !r.correct;
      default:
        return true;
    }
  }),
);
const pages = computed(() => Math.ceil(visible.value.length / size));
const status = ref("");
function rerun() {
  result.value = runBenchmark();
  status.value = "已重新计算 · " + new Date().toLocaleTimeString();
}
</script>
<template>
  <section class="bench">
    <div class="bar">
      <h3>四、五手关联测试</h3>
      <span role="status">{{ status }}</span
      ><button type="button" @click="rerun">重新运行</button>
    </div>
    <p>
      18 种句式，每种 5
      条。已提供候选式神，只检查我方四、五手是否全部正确。误报和漏报按关联条数计算。
    </p>
    <div class="total">
      <div class="bar">
        <b>完全正确</b>
        <strong>{{ result.stats.exact }} / {{ rows.length }} 句</strong>
      </div>
      <div class="meter">
        <i
          :style="{ width: (100 * result.stats.exact) / rows.length + '%' }"
        ></i>
      </div>
      <div class="scoreline">
        <span>正确关联 {{ result.stats.tp }}</span>
        <span>误报 {{ result.stats.fp }}</span>
        <span>漏报 {{ result.stats.fn }}</span>
      </div>
    </div>
    <div class="bar bench-pick">
      <select aria-label="查看题目" v-model="filter" @change="page = 0">
        <option value="representative">每种句式看一条</option>
        <option value="wrong">错题</option>
        <option value="all">全部样本</option></select
      ><span>{{ visible.length }} 条</span>
      <div class="pager" v-if="pages > 1">
        <button type="button" :disabled="page === 0" @click="page--">
          上一页</button
        >{{ page + 1 }} / {{ pages
        }}<button type="button" :disabled="page + 1 >= pages" @click="page++">
          下一页
        </button>
      </div>
    </div>
    <div class="bench-line labels"><b>原文</b><b>模型结果</b><b>预期</b></div>
    <div
      class="bench-line"
      v-for="line in visible.slice(page * size, page * size + size)"
      :key="line.no"
    >
      <div>
        <span class="seq">{{ line.no }}</span
        >{{ line.text }}
      </div>
      <div :class="line.correct ? 'match' : 'miss'">
        <small>模型结果</small>
        {{ line.correct ? "✓" : "✗" }} {{ picks(line.predicted) }}
      </div>
      <div><small>预期</small>{{ picks(line.expected) }}</div>
    </div>
    <p v-if="!visible.length">这组没有符合条件的题目。</p>
  </section>
</template>
<style scoped>
.bench {
  padding: 20px 24px;
  max-width: 1120px;
  margin: auto;
}
.bench h3 {
  margin-right: auto;
}
.bench p {
  margin: 6px 0 14px;
  color: var(--muted);
}
.total {
  border: 1px solid var(--line);
  padding: 12px 16px;
  border-radius: 8px;
}
.total strong {
  margin-left: auto;
  font-size: 17px;
}
.scoreline {
  display: flex;
  gap: 14px;
  color: var(--muted);
  flex-wrap: wrap;
}
.meter {
  margin: 8px 0;
  height: 6px;
  background: var(--soft);
  border-radius: 4px;
}
.meter i {
  display: block;
  background: var(--blue);
  height: 100%;
  border-radius: inherit;
}
.bench-pick {
  margin: 20px 0 10px;
}
.pager {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-left: auto;
}
.bench-line {
  display: grid;
  grid-template-columns: 2.1fr repeat(2, 1fr);
  gap: 12px;
  align-items: center;
  padding: 12px;
  border-top: 1px solid var(--line);
}
.labels {
  background: var(--soft);
  color: var(--muted);
  padding-block: 7px;
  border: 0;
}
.bench-line small {
  display: none;
}
@media (max-width: 720px) {
  .bench {
    padding: 14px;
  }
  .total {
    padding: 10px;
  }
  .total strong {
    font-size: 14px;
  }
  .scoreline {
    gap: 4px;
    font-size: 12px;
  }
  .bench-line {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 7px;
    padding-inline: 0;
  }
  .bench-line > div:first-child {
    grid-column: 1/-1;
    font-weight: 600;
  }
  .bench-line small {
    display: block;
    font-size: 12px;
    color: var(--muted);
  }
  .labels {
    display: none;
  }
  .pager {
    margin-left: 0;
  }
}
</style>
