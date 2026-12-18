<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { shikigamiRarityGroups } from "@/configs/selectorPresets";
import type { GuideConfigChoice } from "@/utils/buildChoices";
import { guideHeroKey } from "@/utils/guideLab/draft";
import BuildChoiceGrid from "./BuildChoiceGrid.vue";

const props = defineProps<{
  items: GuideConfigChoice[];
  active?: string;
  source: string;
}>();
const emit = defineEmits<{
  edit: [key: string];
  select: [key: string];
  setSource: [id: string];
}>();
const query = ref("");
const group = ref("");
const scopedItems = computed(() =>
  props.source
    ? props.items.filter((item) => item.group.id === props.source)
    : props.items,
);
const groups = computed(() => [
  { name: "", label: "全部" },
  ...shikigamiRarityGroups(scopedItems.value),
  ...(scopedItems.value.some((item) => item.master)
    ? [{ name: "master", label: "阴阳师" }]
    : []),
]);
const matches = computed(() => {
  const q = query.value.trim().toLowerCase();
  const alias = guideHeroKey(q);
  return scopedItems.value.filter(
    (item) =>
      (!group.value ||
        (item.master ? "master" : item.rarity) === group.value) &&
      (!q ||
        (alias && guideHeroKey(item.name).includes(alias)) ||
        [item.name, item.summary].some((text) =>
          text.toLowerCase().includes(q),
        )),
  );
});
const current = computed(() =>
  matches.value.find((item) => item.key === props.active),
);
function reset() {
  query.value = "";
  group.value = "";
}
watch(
  () => props.source,
  () => {
    if (!groups.value.some((g) => g.name === group.value)) group.value = "";
  },
);
watch([query, group, () => props.source], () => {
  if (!current.value && matches.value.length)
    emit("select", matches.value[0].key);
});
// A newly added or edited item may no longer match the previous filters.
watch([() => props.items, () => props.active], () => {
  const active = props.items.find((item) => item.key === props.active);
  if (current.value || !active) return;
  if (!scopedItems.value.includes(active)) emit("setSource", active.group.id);
  reset();
});
</script>

<template>
  <section class="config-browser" aria-label="配置列表">
    <div class="config-tools">
      <input
        v-model="query"
        type="search"
        aria-label="搜索配置"
        placeholder="搜索式神、速度或御魂"
      />
      <slot name="actions" />
    </div>
    <div class="rarity-groups" role="group" aria-label="稀有度筛选">
      <button
        v-for="item in groups"
        :key="item.name"
        type="button"
        :aria-pressed="group === item.name"
        @click="group = item.name"
      >
        {{ item.label }}
      </button>
    </div>
    <BuildChoiceGrid
      v-if="matches.length"
      :items="matches"
      show-position
      editable
      @edit="emit('edit', $event)"
      :current-build="active"
      @pick="emit('select', $event)"
    />
    <p v-else-if="items.length" class="draft-empty">
      没有匹配的配置
      <button type="button" class="draft-button" @click="reset">
        重置筛选
      </button>
    </p>
  </section>
  <template v-if="current || !items.length">
    <slot />
  </template>
</template>
<style scoped>
.config-browser {
  display: grid;
  gap: 10px;
  min-width: 0;
  grid-template-columns: minmax(0, 1fr);
}
.config-tools,
.rarity-groups {
  display: flex;
  align-items: center;
  gap: 8px;
}
.config-tools {
  flex-wrap: wrap;
}
.config-tools input {
  flex: 1 1 190px;
  min-width: 0;
}
.rarity-groups {
  gap: 0;
  overflow: auto;
  border-bottom: 1px solid var(--draft-line);
}
.rarity-groups button {
  flex: none;
  cursor: pointer;
  font: inherit;
  font-weight: 600;
  color: var(--draft-muted);
  background: none;
  border: none;
  border-bottom: 2px solid transparent;
  padding: 6px 15px;
}
.rarity-groups button[aria-pressed="true"],
.rarity-groups button:hover {
  color: var(--draft-accent);
  border-color: currentColor;
}
.config-browser .build-grid {
  max-height: none;
  overflow: visible;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 210px), 1fr));
}
@media (max-width: 700px) {
  .config-tools input {
    flex-basis: 100%;
  }
  .config-browser .build-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 6px;
  }
  .config-browser :deep(.build-card) {
    padding: 8px;
    gap: 7px;
  }
  .config-browser :deep(.build-portrait) {
    width: 32px;
    height: 32px;
  }
  .config-browser :deep(.build-suit) {
    width: 17px;
    height: 17px;
  }
}
</style>
