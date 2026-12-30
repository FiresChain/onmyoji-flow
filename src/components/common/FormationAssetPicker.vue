<script setup lang="ts">
import { computed, inject, type Ref } from "vue";
import { getSelectorPreset } from "@/configs/selectorPresets";
import type { DisplayAssetRecord } from "@/configs/assetCatalog";
import { useSafeI18n } from "@/ts/useSafeI18n";
import BuildChoiceGrid from "./BuildChoiceGrid.vue";
import type { BuildChoice } from "@/utils/buildChoices";
import { guideHeroKey } from "@/utils/guideLab/draft";
import GenericImageSelector from "./GenericImageSelector.vue";

const props = defineProps<{
  library: DisplayAssetRecord["library"];
  items: DisplayAssetRecord[];
  current?: { name: string } | null;
  builds?: BuildChoice[];
  currentBuild?: string;
}>();
const emit = defineEmits<{
  select: [item: DisplayAssetRecord];
  selectBuild: [key: string];
  close: [];
}>();
const search = defineModel<string>("search", { default: "" });
const { t } = useSafeI18n();
const featured = computed(
  () => props.library === "shikigami" && !!props.builds?.length,
);
const matches = computed(() => {
  const q = search.value.trim().toLowerCase();
  const hero = guideHeroKey(props.current?.name ?? "");
  const filtered =
    props.builds?.filter(
      (b) =>
        !q ||
        guideHeroKey(b.name).includes(guideHeroKey(q)) ||
        [b.name, b.summary].some((text) => text.toLowerCase().includes(q)),
    ) ?? [];
  return hero
    ? filtered.sort(
        (a, b) =>
          Number(guideHeroKey(b.name) === hero) -
          Number(guideHeroKey(a.name) === hero),
      )
    : filtered;
});
function pickBuild(key: string) {
  emit("selectBuild", key);
  emit("close");
}
// A native modal makes everything outside it inert, including body portals.
const host = inject<Ref<HTMLDialogElement | undefined> | null>(
  "formationDialog",
  null,
);
const config = computed(() => {
  const preset = getSelectorPreset(props.library, { locale: "zh", t });
  const field = preset.groupField;
  const available = new Set(
    field ? props.items.map((item) => Reflect.get(item, field)) : [],
  );
  const groups = preset.groups.filter(
    (group) => group.name === "ALL" || available.has(group.name),
  );
  return {
    ...preset,
    dataSource: props.items,
    groups:
      props.library === "onmyojiSkill" && groups.length === 2
        ? groups.slice(0, 1)
        : featured.value
          ? groups.map((g) =>
              g.name === "ALL" ? { ...g, label: "全部式神" } : g,
            )
          : groups,
    currentItem: props.current,
    itemRender: { ...preset.itemRender, imageSize: 64 },
  };
});
function select(item: DisplayAssetRecord) {
  // The shared image selector resolves URLs. Keep the original catalog record.
  const record = props.items.find((option) => option.id === item.id);
  if (!record) return;
  emit("select", record);
  emit("close");
}
</script>

<template>
  <GenericImageSelector
    :model-value="true"
    :config="config"
    :has-current-build="featured && !!currentBuild"
    :featured-label="featured ? '已有配置' : undefined"
    v-model:search="search"
    :append-to="host ?? 'body'"
    append-to-body
    @update:model-value="!$event && emit('close')"
    @select="select"
    @keydown.esc.prevent.stop="emit('close')"
  >
    <template v-if="$slots.search || featured" #search>
      <slot name="search">
        <el-input
          v-model="search"
          clearable
          placeholder="搜索式神、速度或御魂"
          aria-label="搜索式神、速度或御魂"
        />
      </slot>
    </template>
    <template #featured="{ showAll, inline }">
      <BuildChoiceGrid
        v-if="matches.length"
        :class="{ 'inline-builds': inline }"
        :items="matches"
        :current-build="currentBuild"
        @pick="pickBuild"
      />
      <div v-else-if="!inline" class="build-empty">
        没有匹配的配置
        <button type="button" @click="showAll">查看全部式神</button>
      </div>
    </template>
  </GenericImageSelector>
</template>

<style scoped>
.inline-builds {
  grid-column: 1 / -1;
  max-height: none;
  overflow: visible;
  padding: 0;
}
.build-empty {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
.build-empty {
  text-align: center;
  padding: 24px;
}
.build-empty button {
  color: var(--el-color-primary);
  cursor: pointer;
  border: 0;
  background: none;
}
</style>
