<script setup lang="ts">
import { computed, onMounted, ref, toRef, watch } from "vue";
import GuideConfigBrowser from "@/components/common/GuideConfigBrowser.vue";
import type { GameTarget } from "@/types/gameWorkspace";
import type { GameConfigRow } from "@/utils/gameConfigs";

const props = defineProps<{
  rows: GameConfigRow[];
  active?: string;
}>();
const emit = defineEmits<{
  select: [target: GameTarget];
  edit: [target: GameTarget];
}>();
const root = ref<HTMLElement>();
const rows = toRef(props, "rows");
const active = toRef(props, "active");
const byKey = computed(
  () => new Map(rows.value.map((row) => [row.key, row.target])),
);
function choose(key: string, edit = false) {
  const target = byKey.value.get(key);
  if (!target) return;
  if (edit) emit("edit", target);
  else emit("select", target);
}

function revealSelection() {
  const grid = root.value?.querySelector<HTMLElement>(".build-grid");
  const card = grid?.querySelector<HTMLElement>('[aria-pressed="true"]');
  if (!grid || !card) return;
  const { top, bottom } = grid.getBoundingClientRect();
  const bounds = card.getBoundingClientRect();
  if (bounds.top < top) grid.scrollTop += bounds.top - top;
  else if (bounds.bottom > bottom) grid.scrollTop += bounds.bottom - bottom;
}

onMounted(() => {
  root.value?.scrollIntoView({ block: "nearest" });
  revealSelection();
});
watch([active, rows], revealSelection, { flush: "post" });
</script>

<template>
  <div ref="root" class="game-config-browser">
    <GuideConfigBrowser
      v-if="rows.length"
      :items="rows"
      :active="active"
      source=""
      @select="choose($event)"
      @edit="choose($event, true)"
    />
    <p v-else class="draft-empty">暂无配置</p>
  </div>
</template>

<style scoped>
.game-config-browser {
  min-width: 0;
}
.game-config-browser :deep(.config-browser) {
  height: 100%;
  grid-template-rows: auto auto minmax(0, 1fr);
}
.game-config-browser :deep(.config-tools input) {
  box-sizing: border-box;
  width: 100%;
  min-height: 36px;
  border: 1px solid var(--draft-line);
  border-radius: 7px;
  background: var(--draft-surface);
  color: var(--draft-ink);
  font: inherit;
  padding: 7px 9px;
}
.game-config-browser :deep(.config-tools input::placeholder),
.game-config-browser :deep(.draft-empty) {
  color: var(--draft-muted);
}
.game-config-browser :deep(.rarity-groups) {
  flex-wrap: wrap;
}
.game-config-browser :deep(.rarity-groups button) {
  padding-inline: 8px;
}
.game-config-browser :deep(.config-browser .build-grid) {
  grid-template-columns: minmax(0, 1fr);
  gap: 6px;
  min-height: 0;
  max-height: min(34vh, 280px);
  align-content: start;
  overscroll-behavior: contain;
  overflow: auto;
}
.game-config-browser :deep(.build-card) {
  --build-portrait-size: 32px;
  --build-suit-size: 17px;
  padding: 8px;
  column-gap: 7px;
}
.game-config-browser :deep(.draft-empty) {
  margin: 0;
}
@media (max-width: 719px) {
  .game-config-browser :deep(.config-browser) {
    gap: 5px;
  }
}
.game-config-browser :deep(.draft-button) {
  border: 1px solid var(--draft-line);
  border-radius: 7px;
  background: var(--draft-surface);
  color: var(--draft-ink);
  font: inherit;
  cursor: pointer;
}
</style>
