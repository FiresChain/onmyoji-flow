<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import {
  ArrowRight,
  Collection,
  Document,
  Files,
  Folder,
  FolderOpened,
  Hide,
  List,
  MagicStick,
  Picture,
  Refresh,
  User,
  Box,
  Grid,
  Share,
} from "@element-plus/icons-vue";
import type { GraphNode } from "@/ts/schema";
import type { DojoProject } from "@/types/dojo";
import type { createGameTargets } from "@/utils/gameTargets";
import { gameLayerTree, type LayerRow } from "@/utils/gameLayerTree";
import { resolveAssetUrl } from "@/utils/assetUrl";

const props = defineProps<{
  project: DojoProject;
  nodes: readonly GraphNode[];
  targets?: ReturnType<typeof createGameTargets>;
  scope?: object;
  active: string;
}>();
const emit = defineEmits<{ locate: [id: string]; refresh: [] }>();
const model = computed(() =>
  gameLayerTree(props.project, props.nodes, props.targets),
);
const flat = ref(false);
const grouped = computed(
  () => !flat.value && model.value.tree !== model.value.flat,
);
const rows = computed(() =>
  grouped.value ? model.value.tree : model.value.flat,
);
const panel = ref<HTMLElement>();
const memory = new WeakMap<object, Map<string, boolean>>();
const opened = ref(new Map<string, boolean>());
watch(
  () => props.scope,
  (file) => {
    opened.value = (file && memory.get(file)) || new Map();
    if (file) memory.set(file, opened.value);
  },
  { immediate: true },
);

const path = computed(() => {
  function find(list: LayerRow[]): string[] | undefined {
    for (const item of list) {
      if (item.nodeId === props.active) return [item.key];
      const route = item.children && find(item.children);
      if (route) return [item.key, ...route];
    }
  }
  return props.active ? (find(rows.value) ?? []) : [];
});
function expanded(item: LayerRow) {
  return (
    opened.value.get(item.key) ??
    ((item === rows.value[0] && item.kind === "team") || item.kind === "hand")
  );
}
type VisibleRow = { item: LayerRow; depth: number; parent?: LayerRow };
const shown = computed(() => {
  const list: VisibleRow[] = [];
  function walk(items: LayerRow[], depth: number, parent?: LayerRow) {
    for (const item of items) {
      list.push({ item, depth, parent });
      if (item.children && expanded(item)) walk(item.children, depth + 1, item);
    }
  }
  walk(rows.value, 0);
  return list;
});
const activeKey = computed(() => {
  const visible = new Set(shown.value.map((r) => r.item.key));
  return path.value
    .slice()
    .reverse()
    .find((k) => visible.has(k));
});
watch(
  [() => props.scope, () => props.active, () => JSON.stringify(path.value)],
  async ([file, active], [previous, oldActive]) => {
    const changed = file === previous && active !== oldActive;
    for (const key of path.value.slice(0, -1)) {
      if (changed || !opened.value.has(key)) opened.value.set(key, true);
    }
    await nextTick();
    panel.value
      ?.querySelector<HTMLElement>('[aria-current="true"]')
      ?.scrollIntoView({ block: "nearest" });
  },
  { immediate: true },
);
function toggle(item: LayerRow) {
  if (item.children) opened.value.set(item.key, !expanded(item));
}
function select(item: LayerRow) {
  if (item.nodeId) emit("locate", item.nodeId);
  else if (item.anchor && !item.hidden) {
    opened.value.set(item.key, true);
    emit("locate", item.anchor);
  } else toggle(item);
}
function onKey(e: KeyboardEvent, index: number) {
  if (e.altKey || e.ctrlKey || e.metaKey) return;
  const list = shown.value;
  const { item, parent } = list[index];
  let next = index;
  switch (e.key) {
    case "ArrowDown":
      next++;
      break;
    case "ArrowUp":
      next--;
      break;
    case "Home":
      next = 0;
      break;
    case "End":
      next = list.length - 1;
      break;
    case "ArrowRight":
      if (item.children) {
        if (!expanded(item)) toggle(item);
        else next++;
      }
      break;
    case "ArrowLeft":
      if (item.children && expanded(item)) toggle(item);
      else if (parent) next = list.findIndex((r) => r.item === parent);
      break;
    default:
      return;
  }
  e.preventDefault();
  e.stopPropagation();
  panel.value
    ?.querySelectorAll<HTMLButtonElement>('[role="treeitem"]')
    [next]?.focus();
}
const icons = {
  team: Files,
  hand: Collection,
  member: User,
  gear: Box,
  skill: MagicStick,
  folder: Folder,
  text: Document,
  image: Picture,
  shape: Grid,
};
</script>

<template>
  <section class="workspace-layers">
    <header>
      <h2>图层</h2>
      <button
        v-if="model.tree !== model.flat"
        type="button"
        :title="flat ? '按内容分组' : '平铺图层'"
        :aria-label="flat ? '按内容分组' : '平铺图层'"
        @click="flat = !flat"
      >
        <el-icon><Share v-if="flat" /><List v-else /></el-icon>
      </button>
      <button
        type="button"
        title="刷新图层"
        aria-label="刷新图层"
        @click="emit('refresh')"
      >
        <el-icon><Refresh /></el-icon>
      </button>
    </header>
    <p v-if="!shown.length">画布为空</p>
    <div v-else ref="panel" class="tree" role="tree" aria-label="图层">
      <button
        v-for="({ item, depth }, i) in shown"
        :key="item.key"
        type="button"
        role="treeitem"
        :aria-level="depth + 1"
        :aria-expanded="item.children ? expanded(item) : undefined"
        :aria-current="item.key === activeKey ? 'true' : undefined"
        :aria-selected="item.key === activeKey"
        :tabindex="item.key === (activeKey ?? shown[0].item.key) ? 0 : -1"
        :title="
          [item.label, item.detail, item.hidden ? '已隐藏' : '']
            .filter(Boolean)
            .join(' · ')
        "
        class="row"
        :class="{
          branch: item.children,
          root: !depth,
          hidden: item.hidden,
          related: path.includes(item.key),
        }"
        :style="{ '--indent': depth * 14 + 'px' }"
        @click="select(item)"
        @keydown="onKey($event, i)"
      >
        <span
          v-if="item.children"
          class="arrow"
          aria-hidden="true"
          @click.stop="toggle(item)"
          ><el-icon><ArrowRight /></el-icon
        ></span>
        <span v-else class="stem" aria-hidden="true" />
        <img
          v-if="item.avatar"
          class="portrait"
          :src="String(resolveAssetUrl(item.avatar))"
          alt=""
          loading="lazy"
          draggable="false"
        />
        <el-icon v-else class="icon"
          ><component
            :is="
              item.kind === 'folder' && expanded(item)
                ? FolderOpened
                : icons[item.kind]
            "
        /></el-icon>
        <span class="name">{{ item.label }}</span>
        <small v-if="item.detail">{{ item.detail }}</small>
        <el-icon v-if="item.hidden" aria-label="已隐藏"><Hide /></el-icon>
      </button>
    </div>
  </section>
</template>
<style scoped>
.workspace-layers {
  display: flex;
  flex-direction: column;
  min-height: 0;
  height: 100%;
  color: var(--el-text-color-primary);
  background: var(--el-bg-color);
  font-size: var(--flow-text, 13px);
}
header {
  display: flex;
  align-items: center;
  flex: none;
  gap: 4px;
  min-height: var(--flow-panel-head, 40px);
  padding: 0 12px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}
h2 {
  flex: 1;
  margin: 0;
  font-size: var(--flow-heading, 14px);
  font-weight: 600;
}
button {
  border: none;
  border-radius: var(--flow-radius, 5px);
  padding: 0;
  background: transparent;
  color: inherit;
  cursor: pointer;
  font: inherit;
}
header button {
  display: grid;
  place-items: center;
  color: var(--el-text-color-secondary);
  width: var(--flow-control, 28px);
  height: var(--flow-control, 28px);
  font-size: 15px;
}
.tree {
  flex: 1;
  min-height: 0;
  overflow: auto;
  overscroll-behavior: contain;
  padding: 7px 8px 14px;
  scrollbar-width: thin;
}
p {
  font-size: var(--flow-small, 12px);
  margin: 18px auto;
  color: var(--el-text-color-secondary);
}
.row {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 6px;
  position: relative;
  min-height: var(--flow-control, 28px);
  padding: 2px 7px 2px var(--indent);
  text-align: left;
  box-sizing: border-box;
}
.row.branch {
  min-height: 30px;
}
.row.root.branch {
  font-weight: 600;
  min-height: 32px;
}
.arrow,
.stem {
  width: 18px;
  flex: none;
  align-self: stretch;
  display: grid;
  place-items: center;
  margin-right: -4px;
}
.arrow {
  font-size: 11px;
  color: var(--el-text-color-secondary);
}
.arrow:hover {
  color: var(--el-color-primary);
}
[aria-expanded="true"] .arrow .el-icon {
  transform: rotate(90deg);
}
.row:not(.root)::before {
  content: "";
  position: absolute;
  left: calc(var(--indent) - 5px);
  top: 0;
  bottom: 0;
  border-inline-start: 1px solid var(--el-border-color-light);
}
.stem::before {
  content: "";
  width: 8px;
  border-top: 1px solid var(--el-border-color-light);
  margin-left: -18px;
}
.portrait,
.icon {
  flex: none;
  width: 19px;
  height: 19px;
}
.portrait {
  border-radius: 50%;
  object-fit: cover;
  background: var(--el-fill-color-light);
}
.icon {
  color: var(--el-text-color-secondary);
  font-size: 15px;
}
.name,
small {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  min-width: 0;
}
.name {
  flex-shrink: 0;
  max-width: 62%;
}
.name:last-child {
  max-width: none;
  flex-shrink: 1;
}
small {
  font-size: var(--flow-small, 12px);
  font-weight: 400;
  margin-left: auto;
  color: var(--el-text-color-secondary);
}
.hidden {
  color: var(--el-text-color-secondary);
}
button:hover {
  background: var(--el-fill-color-light);
}
button:focus-visible {
  outline: 1px solid var(--el-color-primary);
  outline-offset: -1px;
}
.related.branch,
.related .icon,
header button:hover {
  color: var(--el-color-primary);
}
.row[aria-current="true"] {
  color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
  font-weight: 600;
}
.row[aria-current="true"] small {
  color: inherit;
}
@media (pointer: coarse) {
  .row,
  .row.branch,
  .row.root.branch {
    min-height: 36px;
  }
  .arrow {
    width: 24px;
  }
}
</style>
