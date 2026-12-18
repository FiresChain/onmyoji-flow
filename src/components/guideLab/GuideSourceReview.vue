<script setup lang="ts">
import { computed, nextTick, ref } from "vue";

const props = defineProps<{ original: string; excerpt: string }>();
const full = ref(false);
const content = ref<HTMLElement>();
const highlight = ref<HTMLElement>();
const hasExcerpt = computed(
  () => !!props.excerpt && props.excerpt !== props.original.trim(),
);
const offset = computed(() => {
  if (!hasExcerpt.value) return -1;
  const start = props.original.indexOf(props.excerpt);
  // Avoid pointing to the wrong copy when identical excerpts occur more than once.
  return start === props.original.lastIndexOf(props.excerpt) ? start : -1;
});
async function toggle() {
  full.value = !full.value;
  await nextTick();
  const body = content.value;
  if (!body) return;
  body.scrollTop = highlight.value
    ? Math.max(0, highlight.value.offsetTop - 20)
    : 0;
}
</script>

<template>
  <div class="source-review">
    <header>
      <h3>{{ hasExcerpt && !full ? "原文节选" : "完整原文" }}</h3>
      <button v-if="hasExcerpt" type="button" @click="toggle">
        {{ full ? "返回节选" : "查看全文" }}
      </button>
    </header>
    <div ref="content" class="source-content" tabindex="0">
      <p v-if="!excerpt" class="source-unmatched">
        未定位到对应段落，请对照全文。
      </p>
      <p class="source-text" v-if="!full && hasExcerpt">{{ excerpt }}</p>
      <p class="source-text" v-else-if="full && offset >= 0">
        {{ original.slice(0, offset) }}<mark ref="highlight">{{ excerpt }}</mark
        >{{ original.slice(offset + excerpt.length) }}
      </p>
      <p class="source-text" v-else>{{ original }}</p>
    </div>
  </div>
</template>

<style scoped>
.source-review {
  display: flex;
  flex-direction: column;
  height: 100%;
  padding: 16px;
  gap: 10px;
}
header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  min-height: 28px;
}
h3 {
  margin: 0;
  font-size: 14px;
}
button {
  border: 0;
  padding: 4px;
  color: var(--draft-accent);
  background: none;
  font: inherit;
  font-weight: 600;
  font-size: 13px;
  cursor: pointer;
}
button:hover {
  text-decoration: underline;
}
.source-content {
  position: relative;
  min-height: 0;
  overflow: auto;
  overscroll-behavior: contain;
  overflow-wrap: anywhere;
  user-select: text;
}
.source-unmatched {
  font-size: 12px;
  color: var(--draft-muted);
  margin: 0 0 8px;
}
.source-text {
  margin: 0;
  font-size: 14px;
  white-space: pre-wrap;
  line-height: 1.85;
}
mark {
  color: var(--draft-ink);
  background: var(--draft-warning-soft);
  text-decoration: underline;
  text-decoration-color: var(--draft-warning);
  text-underline-offset: 3px;
}
@media (max-width: 1259px) {
  .source-review {
    height: auto;
    padding: 8px 24px 12px;
    gap: 4px;
  }
  .source-content {
    max-height: min(20dvh, 160px);
  }
}
@media (max-width: 700px) {
  .source-review {
    padding: 5px 13px 9px;
  }
  .source-text {
    font-size: 13px;
    line-height: 1.65;
  }
  .source-content {
    max-height: min(15dvh, 120px);
  }
}
</style>
