<script setup lang="ts">
import { isBuiltinArt, previewArt } from "@/utils/builtinArt";
import { computed, reactive, onBeforeUnmount, type ObjectDirective } from "vue";
import { downloadThemeImage, type Transfer } from "@/utils/themeTransfer";
import { useThemeWeekday } from "@/components/composables/useThemeWeekday";
import { Document } from "@element-plus/icons-vue";
import type { TeamTemplate } from "@/types/teamTemplate";
import { linkedTeamTheme } from "@/utils/linkedTeamArt";

const props = defineProps<{
  selected: string;
  templates?: TeamTemplate[];
  disabled?: boolean;
  compact?: boolean;
  pvp?: boolean;
}>();
const emit = defineEmits<{ select: [id: string] }>();
const previewsReady = reactive(new Map<string, "ready" | "error">());
const covers = reactive(new Map<string, "loading" | "error">());
const progress = reactive(new Map<string, Transfer>());
const track =
  typeof IntersectionObserver !== "undefined" &&
  typeof XMLHttpRequest !== "undefined";
let observer: IntersectionObserver | undefined;
const vPreview: ObjectDirective<HTMLImageElement, string> = {
  mounted(el, { value: url }) {
    if (!track || url.startsWith("data:")) return;
    observer ??= new IntersectionObserver(
      (records) => {
        for (const record of records) {
          if (!record.isIntersecting) continue;
          const img = record.target as HTMLImageElement;
          observer?.unobserve(img);
          const src = img.dataset.preview!;
          downloadThemeImage(src, (data) => progress.set(src, data))
            .then(
              (data) => {
                if (img.isConnected) img.src = data;
              },
              () => {
                if (img.isConnected) img.src = src;
              },
            )
            .finally(() => progress.delete(src));
        }
      },
      { rootMargin: "120px" },
    );
    observer.observe(el);
  },
  unmounted(el) {
    observer?.unobserve(el);
  },
};
const pending = new Map<string, HTMLImageElement>();
function loadCover(id: string) {
  if (props.templates?.some((t) => t.id === id) || pending.has(id)) return;
  const cover = linkedTeamTheme(id).art;
  if (!cover || cover.startsWith("data:")) return;
  const image = new Image();
  pending.set(id, image);
  covers.set(id, "loading");
  image.onload = () => {
    pending.delete(id);
    covers.delete(id);
  };
  image.onerror = () => {
    pending.delete(id);
    covers.set(id, "error");
  };
  if (!track) {
    image.src = cover;
    return;
  }
  downloadThemeImage(cover, (data) => progress.set(id, data))
    .then(
      (data) => {
        image.src = data;
      },
      () => {
        image.src = cover;
      },
    )
    .finally(() => progress.delete(id));
}
onBeforeUnmount(() => {
  observer?.disconnect();
  for (const image of pending.values()) image.onload = image.onerror = null;
});
function choose(id: string) {
  loadCover(id);
  emit("select", id);
}
function transfer(id: string, image?: string) {
  return progress.get(id) ?? (image ? progress.get(image) : undefined);
}
function percent(data?: Transfer) {
  return data?.total
    ? Math.min(99, Math.floor((100 * data.loaded) / data.total))
    : undefined;
}
function describe(id: string, image?: string) {
  const data = transfer(id, image);
  if (!data) return status(id, image);
  const loaded = (data.loaded / 1000).toFixed(1);
  return (
    (data.total ? loaded + " / " + (data.total / 1000).toFixed(1) : loaded) +
    " KB · " +
    Math.round(data.rate) +
    " KB/s"
  );
}
function transferLabel(id: string, image?: string) {
  const data = transfer(id, image);
  if (!data) return status(id, image);
  const pct = percent(data);
  return pct == null ? (data.loaded / 1000).toFixed(1) + " KB" : pct + "%";
}
const activeCover = computed(() =>
  groups.value
    .flatMap((group) => group.items)
    .find((item) => progress.has(item.id)),
);
function status(id: string, image?: string) {
  if (covers.get(id) === "loading") return "加载原图";
  if (covers.get(id) === "error") return "原图失败";
  if (!image || image.startsWith("data:")) return "";
  const state = previewsReady.get(image);
  return state === "error" ? "预览失败" : state ? "" : "加载预览";
}
const legacyName = computed(() =>
  props.pvp ? themeNames[props.selected] : undefined,
);
const day = useThemeWeekday();
const groups = computed(() => {
  const builtins = builtinThemes(!!props.pvp, props.compact, day.value).map(
    ({ id, name }) => ({
      id,
      name,
      badge: themeBadge(id, !!props.pvp, day.value),
      image:
        extraTheme(id)?.thumbnail ??
        previewArt(linkedTeamTheme(extraTheme(id)?.base ?? id).art),
    }),
  );
  if (props.compact || props.pvp) return [{ name: "", items: builtins }];
  const mine = (props.templates ?? []).map(({ id, name, graph }) => {
    // Use a fixed illustration, never a QR code or a bound member portrait.
    const art = graph.nodes.find(
      (node) =>
        node.type === "imageNode" &&
        (!node.properties.templateBinding ||
          node.properties.templateBinding.kind === "fixed") &&
        (node.properties.image?.url?.startsWith("data:image/") ||
          isBuiltinArt(node.properties.image?.url)),
    );
    return {
      id,
      name,
      image: art?.properties.image?.url
        ? previewArt(art.properties.image.url)
        : undefined,
      badge: undefined,
    };
  });
  return mine.length
    ? [
        { name: "内置主题", items: builtins },
        { name: "我的主题", items: mine },
      ]
    : [{ name: "", items: builtins }];
});
</script>

<script lang="ts">
import {
  extraTheme,
  regularExtras,
  orderThemes,
  themeBadge,
} from "@/configs/themePack";
import { dreamFlightId, regularThemeIds } from "@/configs/originals";
import { legacyPvpThemes, pvpThemes } from "@/configs/pvpThemes";

export const themeNames: Record<string, string> = {
  ...Object.fromEntries(legacyPvpThemes.map(({ id, name }) => [id, name])),
  "builtin-moon": "月下神社",
  "builtin-sakura": "花见春笺",
  "builtin-ink": "云岫墨卷",
  "builtin-palace": "朱阙华灯",
  "builtin-white": "疾风速查",
  "builtin-pulse": "星轨阵列",
  [dreamFlightId]: "倚梦飞行",
};
const regularThemes = regularThemeIds.map((id) => ({
  id,
  name: themeNames[id],
}));

function builtinThemes(pvp: boolean, compact = false, day?: number) {
  return orderThemes(
    pvp ? pvpThemes : [...regularThemes, ...regularExtras],
    pvp,
    day,
    compact,
  );
}

export function isQuickTheme(id: string, pvp: boolean, day?: number) {
  return builtinThemes(pvp, true, day).some((theme) => theme.id === id);
}
</script>

<template>
  <div
    class="gallery"
    :class="{ compact, pvp }"
    role="group"
    aria-label="主题风格"
  >
    <div v-if="activeCover" class="transfer-detail">
      {{ activeCover.name }} · {{ describe(activeCover.id) }}
    </div>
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
          :aria-description="
            item.badge
              ? item.badge + '主题'
              : status(item.id, item.image) || undefined
          "
          :aria-busy="
            status(item.id, item.image).startsWith('加载') || undefined
          "
          :title="
            transfer(item.id, item.image)
              ? item.name + ' · ' + describe(item.id, item.image)
              : item.name
          "
          :aria-pressed="selected === item.id"
          :disabled="disabled"
          @click="choose(item.id)"
        >
          <span class="thumb" aria-hidden="true" :data-badge="item.badge">
            <img
              v-if="item.image"
              :key="item.image"
              v-preview="item.image"
              :data-preview="item.image"
              :src="
                !track || item.image.startsWith('data:')
                  ? item.image
                  : undefined
              "
              loading="lazy"
              alt=""
              @load="previewsReady.set(item.image, 'ready')"
              @error="previewsReady.set(item.image, 'error')"
            />
            <Document v-else />
            <span
              v-if="status(item.id, item.image)"
              class="image-status"
              :data-label="transferLabel(item.id, item.image)"
              :class="{
                measured: percent(transfer(item.id, item.image)) != null,
              }"
              :style="{
                '--progress': percent(transfer(item.id, item.image)) + '%',
              }"
            ></span>
          </span>
          <span class="theme-label">{{ item.name }}</span>
        </button>
      </div>
    </template>
  </div>
</template>

<style scoped>
.transfer-detail {
  font:
    11px/1.6 system-ui,
    sans-serif;
  font-variant-numeric: tabular-nums;
  color: var(--el-color-primary);
  text-align: center;
  overflow-wrap: anywhere;
}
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
  position: relative;
  display: grid;
  place-items: center;
  aspect-ratio: 2.5;
  grid-template: minmax(0, 1fr) / minmax(0, 1fr);
  overflow: hidden;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: var(--flow-radius, 5px);
  background: var(--el-fill-color-light);
}
.thumb[data-badge]::after {
  content: attr(data-badge);
  position: absolute;
  inset: 0 auto auto 0;
  padding: 1px 6px;
  border-bottom-right-radius: 5px;
  background: #973f62;
  color: #fff;
  font:
    600 12px/1.4 "Microsoft YaHei",
    sans-serif;
}
.thumb[data-badge="今日"]::after {
  background: #216561;
}
.compact .thumb[data-badge]::after {
  padding: 0 3px;
  font-size: 10px;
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
.image-status {
  position: absolute;
  inset: auto 0 0;
  font:
    10px/1.6 system-ui,
    sans-serif;
  color: white;
  background: #192643d9;
}
.image-status::before {
  content: attr(data-label);
}
button[aria-busy="true"] .image-status {
  animation: show-status 0.18s step-end;
}
button[aria-busy="true"] .image-status::after {
  content: "";
  display: block;
  width: 42%;
  height: 2px;
  background: #9cc5ff;
  animation: loading-art 1s ease-in-out infinite alternate;
}
button[aria-busy="true"] .image-status.measured::after {
  animation: none;
  width: var(--progress);
}
@keyframes show-status {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}
@keyframes loading-art {
  to {
    transform: translateX(140%);
  }
}
@media (prefers-reduced-motion: reduce) {
  button[aria-busy="true"] .image-status::after {
    animation: none;
    width: 100%;
  }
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
