<script setup lang="ts">
import { computed } from "vue";
import { Document } from "@element-plus/icons-vue";
import { originalIds } from "@/configs/originals";
import { pvpThemes } from "@/configs/pvpThemes";
import { linkedTeamTheme } from "@/utils/linkedTeamArt";
import type { TeamTemplate } from "@/types/teamTemplate";

const props = defineProps<{
  selected: string;
  templates?: TeamTemplate[];
  disabled?: boolean;
  compact?: boolean;
  pvp?: boolean;
}>();
const emit = defineEmits<{ select: [id: string] }>();
const originals = originalIds.map((id) => ({
  id,
  name: themeNames[id],
  image: linkedTeamTheme(id).art,
}));
const legacyName = computed(() =>
  props.pvp ? themeNames[props.selected] : undefined,
);
const groups = computed(() => {
  if (props.pvp) {
    const items = pvpThemes.map(({ id, name }) => ({
      id,
      name,
      image: linkedTeamTheme(id).art,
    }));
    return [{ name: "", items }];
  }
  const mine = (props.templates ?? []).map(({ id, name, graph }) => {
    // Use a fixed illustration, never a QR code or a bound member portrait.
    const art = graph.nodes.find(
      (node) =>
        node.type === "imageNode" &&
        (!node.properties.templateBinding ||
          node.properties.templateBinding.kind === "fixed") &&
        node.properties.image?.url?.startsWith("data:image/"),
    );
    return { id, name, image: art?.properties.image?.url };
  });
  return mine.length
    ? [
        { name: "内置主题", items: originals },
        { name: "我的主题", items: mine },
      ]
    : [{ name: "", items: originals }];
});
</script>

<script lang="ts">
import { legacyPvpThemes } from "@/configs/pvpThemes";
export const themeNames: Record<string, string> = {
  ...Object.fromEntries(legacyPvpThemes.map(({ id, name }) => [id, name])),
  "builtin-moon": "月下神社",
  "builtin-sakura": "花见春笺",
  "builtin-ink": "云岫墨卷",
  "builtin-palace": "朱阙华灯",
  "builtin-white": "疾风速查",
  "builtin-pulse": "星轨阵列",
};
</script>

<template>
  <div
    class="gallery"
    :class="{ compact, pvp }"
    role="group"
    aria-label="主题风格"
  >
    <p v-if="legacyName && !compact" class="legacy-name">
      当前主题 · {{ legacyName }}
    </p>
    <template v-for="group in groups" :key="group.name">
      <h4 v-if="group.name">{{ group.name }}</h4>
      <div class="themes">
        <button
          v-for="item in group.items"
          :key="item.id"
          type="button"
          :aria-label="item.name"
          :title="item.name"
          :aria-pressed="selected === item.id"
          :disabled="disabled"
          @click="emit('select', item.id)"
        >
          <span class="thumb" aria-hidden="true">
            <img v-if="item.image" :src="item.image" loading="lazy" alt="" />
            <Document v-else />
          </span>
          <span class="theme-label">{{ item.name }}</span>
        </button>
      </div>
    </template>
  </div>
</template>

<style scoped>
.gallery h4 {
  margin: 10px 0 5px;
  font-size: inherit;
  font-weight: 500;
  color: var(--el-text-color-regular);
}
.gallery h4:first-child {
  margin-top: 0;
}
.legacy-name {
  margin: 0 0 8px;
  color: var(--el-text-color-secondary);
  font-size: var(--flow-small, 12px);
}
.themes {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}
.compact .themes {
  gap: 4px;
}
.themes > button {
  width: 100%;
  min-width: 0;
  padding: 5px;
  border: 1px solid transparent;
  border-radius: var(--flow-radius, 5px);
  font: inherit;
  color: inherit;
  background: transparent;
  cursor: pointer;
}
.compact button {
  padding: 4px;
  font-size: var(--flow-small, 12px);
}
.themes button:disabled {
  cursor: not-allowed;
  opacity: 0.55;
}
.themes button:hover:enabled {
  background: var(--el-fill-color-light);
}
.themes button:focus-visible {
  outline: 2px solid var(--el-color-primary);
  outline-offset: -2px;
}
.themes button[aria-pressed="true"] {
  border-color: var(--el-color-primary-light-5);
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
  font-weight: 600;
}
.thumb {
  display: grid;
  place-items: center;
  aspect-ratio: 2.5;
  grid-template: minmax(0, 1fr) / minmax(0, 1fr);
  overflow: hidden;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: var(--flow-radius, 5px);
  background: var(--el-fill-color-light);
}
.compact .thumb {
  aspect-ratio: 2;
}
.thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: 80% center;
  min-height: 0;
}
.pvp .thumb img {
  object-position: center;
}
.pvp .thumb {
  aspect-ratio: 16 / 9;
}
.thumb svg {
  width: 18px;
  color: var(--el-text-color-secondary);
}
.theme-label {
  display: block;
  margin-top: 4px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.pvp .theme-label {
  white-space: normal;
}
</style>
