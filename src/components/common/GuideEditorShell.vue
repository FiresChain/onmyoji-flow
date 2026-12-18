<script setup lang="ts">
import {
  computed,
  getCurrentInstance,
  nextTick,
  onMounted,
  provide,
  ref,
  watch,
} from "vue";
import { Close, Document } from "@element-plus/icons-vue";

import GuideConfigBrowser from "./GuideConfigBrowser.vue";
import { configGroupRows } from "@/utils/guideLab/configGroups";
import type { GuideConfigChoice } from "@/utils/buildChoices";

type Tab = "matchups" | "config";

const props = defineProps<{
  title: string;
  initialSource?: string;
  configs: GuideConfigChoice[];
  activeConfig?: string;
}>();
const source = ref(props.initialSource ?? "");
// Number configurations before filtering. Skills and empty slots don't consume a number.
const orderedConfigs = computed(() => {
  let position = 0;
  return props.configs.map((item) =>
    item.master || item.empty ? item : { ...item, position: ++position },
  );
});
const configGroups = computed(() =>
  configGroupRows(props.configs, (item) => ({
    ...item.group,
    master: item.master,
    size: item.empty ? 0 : 1,
  })),
);
const showSidebar = computed(
  () => tab.value === "matchups" || configGroups.value.length > 0,
);
const tab = defineModel<Tab>("tab", { required: true });
const emit = defineEmits<{
  close: [];
  selectConfig: [key: string];
  editConfig: [key: string];
}>();

const id = "guide-draft-" + getCurrentInstance()?.uid;
const dialog = ref<HTMLDialogElement>();
const showReference = ref(true);
const detail = ref<HTMLElement>();
const flipTab = ref<HTMLButtonElement>();
const configTab = ref<HTMLButtonElement>();

provide("formationDialog", dialog);
function revealSelection() {
  const panel = dialog.value;
  if (!panel) return;
  panel
    .querySelector('.draft-sidebar [aria-current="true"]')
    ?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  const target =
    tab.value === "config"
      ? '.build-grid [aria-pressed="true"]'
      : ".draft-section .draft-card";
  panel
    .querySelector(target)
    ?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
}
onMounted(() => {
  dialog.value?.showModal();
  void nextTick(revealSelection);
});
watch(tab, () => {
  resetScroll();
  const active = props.configs.find((item) => item.key === props.activeConfig);
  if (source.value && active?.group.id !== source.value) source.value = "";
  void nextTick(revealSelection);
});
defineExpose({ resetScroll, revealSelection });

function resetScroll() {
  if (detail.value) detail.value.scrollTop = 0;
}

function changeTab(value: Tab, focus = false) {
  if (tab.value === value) resetScroll();
  tab.value = value;
  if (focus)
    nextTick(() => (value === "matchups" ? flipTab : configTab).value?.focus());
}

function tabKey(event: KeyboardEvent) {
  if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
  event.preventDefault();
  const value =
    event.key === "Home"
      ? "matchups"
      : event.key === "End"
        ? "config"
        : tab.value === "matchups"
          ? "config"
          : "matchups";
  changeTab(value, true);
}
</script>

<template>
  <Teleport to="body">
    <dialog
      ref="dialog"
      class="guide-draft-dialog onmyoji-flow-dialog"
      :class="{ 'with-reference': $slots.reference && showReference }"
      :aria-labelledby="id + '-title'"
      @cancel.prevent="emit('close')"
      @keydown.stop
    >
      <div class="draft-shell">
        <header class="draft-header">
          <h2 :id="id + '-title'">{{ title }}</h2>
          <button
            v-if="$slots.reference"
            type="button"
            class="draft-button reference-toggle"
            :aria-expanded="showReference"
            :aria-controls="id + '-reference'"
            @click="showReference = !showReference"
          >
            <Document />{{ showReference ? "收起原文" : "对照原文" }}
          </button>
          <button
            type="button"
            class="draft-button icon-only"
            aria-label="关闭攻略编辑"
            @click="emit('close')"
          >
            <Close />
          </button>
        </header>

        <div
          class="draft-tabs"
          role="tablist"
          aria-label="攻略内容"
          @keydown="tabKey"
        >
          <button
            ref="flipTab"
            type="button"
            role="tab"
            :id="id + '-matchups'"
            :aria-controls="id + '-panel'"
            :aria-selected="tab === 'matchups'"
            :tabindex="tab === 'matchups' ? 0 : -1"
            @click="changeTab('matchups')"
          >
            翻牌
          </button>
          <button
            ref="configTab"
            type="button"
            role="tab"
            :id="id + '-config'"
            :aria-controls="id + '-panel'"
            :aria-selected="tab === 'config'"
            :tabindex="tab === 'config' ? 0 : -1"
            @click="changeTab('config')"
          >
            配置
          </button>
        </div>

        <div
          class="draft-panel"
          :class="{ 'no-sidebar': !showSidebar }"
          role="tabpanel"
          :id="id + '-panel'"
          :aria-labelledby="id + '-' + tab"
        >
          <nav
            v-if="showSidebar"
            class="draft-sidebar"
            :aria-label="tab === 'matchups' ? '对局列表' : '配置分组'"
          >
            <slot v-if="tab === 'matchups'" name="sidebar" />
            <div v-else class="sidebar-group">
              <div class="sidebar-heading"><h3>配置分组</h3></div>
              <div class="sidebar-items">
                <button
                  type="button"
                  :aria-current="!source ? 'true' : undefined"
                  @click="source = ''"
                >
                  全部配置
                </button>
                <button
                  type="button"
                  v-for="group in configGroups"
                  :key="group.id"
                  :aria-label="group.title"
                  :aria-current="source === group.id ? 'true' : undefined"
                  @click="source = group.id"
                >
                  <span>{{ group.title }}</span>
                  <small class="config-count">{{ group.range }}</small>
                </button>
              </div>
            </div>
          </nav>
          <aside
            v-if="$slots.reference"
            v-show="showReference"
            :id="id + '-reference'"
            class="draft-reference"
            aria-label="原文对照"
          >
            <slot name="reference" />
          </aside>
          <main ref="detail" class="draft-content draft-detail">
            <GuideConfigBrowser
              v-if="tab === 'config'"
              :items="orderedConfigs"
              :active="activeConfig"
              :source="source"
              @set-source="source = $event"
              @select="emit('selectConfig', $event)"
              @edit="emit('editConfig', $event)"
            >
              <template #actions><slot name="config-actions" /></template>
              <slot />
            </GuideConfigBrowser>
            <slot v-else />
          </main>
        </div>

        <footer class="draft-footer"><slot name="footer" /></footer>
      </div>
      <slot name="overlay" />
    </dialog>
  </Teleport>
</template>

<style scoped>
.guide-draft-dialog {
  --draft-ink: var(--fc-ink, #202938);
  --draft-muted: var(--fc-muted, #606c7d);
  --draft-bg: var(--fc-bg, #f5f7fa);
  --draft-surface: var(--fc-surface, #fff);
  --draft-line: var(--fc-border, #dfe5ee);
  --draft-accent: var(--fc-accent, #315edb);
  --draft-selected: var(--fc-tint, #edf2ff);
  --draft-danger: var(--fc-danger, #b64444);
  --draft-danger-soft: var(--fc-danger-soft, #fff0ef);
  --draft-warning: var(--fc-warning, #8d671f);
  --draft-warning-soft: var(--fc-warning-soft, #fff7df);
  --draft-on-accent: var(--fc-on-accent, #fff);
  box-sizing: border-box;
  width: min(1210px, calc(100vw - 36px));
  max-width: none;
  max-height: none;
  height: min(860px, calc(100dvh - 36px));
  padding: 0;
  border: 1px solid var(--draft-line);
  border-radius: 15px;
  overflow: hidden;
  background: var(--draft-surface);
  color: var(--draft-ink);
  font:
    14px/1.5 system-ui,
    sans-serif;
  box-shadow: 0 24px 80px #10172245;
}
.guide-draft-dialog::backdrop {
  background: rgb(13 21 36 / 48%);
}
.guide-draft-dialog :deep(:where(:not([class^="el-"], [class*=" el-"]))) {
  box-sizing: border-box;
}
.draft-shell {
  height: 100%;
  display: grid;
  grid-template-rows: auto auto minmax(0, 1fr) auto;
}
.draft-header,
.draft-footer,
.draft-tabs {
  padding-inline: 24px;
}
.draft-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-block: 16px 10px;
}
.draft-header h2 {
  font-size: 20px;
  letter-spacing: 0.015em;
  line-height: 1.3;
  margin: 0 auto 0 0;
}
.draft-reference {
  min-width: 0;
  min-height: 0;
  background: var(--draft-bg);
}
@media (min-width: 1260px) {
  .guide-draft-dialog.with-reference {
    width: min(1520px, calc(100vw - 36px));
  }
  .with-reference .draft-panel {
    grid-template-columns: clamp(170px, 14vw, 210px) minmax(0, 1fr) clamp(
        285px,
        23vw,
        360px
      );
  }
  .draft-reference {
    grid-area: 1/3;
    border-inline-start: 1px solid var(--draft-line);
  }
}
@media (max-width: 1259px) {
  .with-reference .draft-panel {
    grid-template-rows: auto minmax(0, 1fr);
  }
  .with-reference .draft-sidebar {
    grid-row: 1/-1;
  }
  .draft-reference {
    border-block-end: 1px solid var(--draft-line);
  }
}
.draft-tabs {
  display: flex;
  gap: 24px;
  border-bottom: 1px solid var(--draft-line);
}
.draft-tabs button {
  border: 0;
  background: none;
  color: var(--draft-muted);
  padding: 10px 5px 12px;
  min-width: 48px;
  font: inherit;
  font-weight: 650;
  cursor: pointer;
  border-bottom: 2px solid transparent;
}
.draft-tabs button[aria-selected="true"] {
  color: var(--draft-accent);
  border-bottom-color: var(--draft-accent);
}
.draft-panel {
  display: grid;
  grid-template-columns: minmax(175px, 215px) minmax(0, 1fr);
  min-height: 0;
}
.draft-sidebar {
  overflow: auto;
  background: var(--draft-bg);
  border-inline-end: 1px solid var(--draft-line);
  padding: 16px 12px;
}
.draft-sidebar :deep(.sidebar-group + .sidebar-group) {
  margin-top: 20px;
}
.draft-sidebar :deep(.sidebar-heading),
.draft-content :deep(.content-heading),
.guide-draft-dialog :deep(.draft-section-heading) {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
}
.draft-sidebar :deep(.sidebar-heading) {
  padding: 0 4px 7px 8px;
}
.draft-sidebar :deep(.sidebar-heading h3) {
  margin: 0;
  font-size: 13px;
  color: var(--draft-muted);
}
.draft-sidebar :deep(.sidebar-items) {
  display: grid;
  gap: 4px;
}
.draft-sidebar :deep(.sidebar-items button) {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 41px;
  width: 100%;
  border: 1px solid transparent;
  border-radius: 7px;
  background: none;
  color: inherit;
  font: inherit;
  text-align: start;
  cursor: pointer;
  padding: 7px 8px;
  overflow-wrap: anywhere;
}
.config-count {
  margin-inline-start: auto;
  flex: none;
  font-variant-numeric: tabular-nums;
}
.draft-sidebar :deep(.sidebar-items small) {
  display: block;
  color: var(--draft-muted);
  font-size: 11px;
}
.draft-sidebar :deep(.sidebar-items button[aria-current="true"]),
.draft-sidebar :deep(.sidebar-items button:hover) {
  border-color: var(--draft-line);
  background: var(--draft-selected);
  color: var(--draft-accent);
}
.draft-sidebar :deep(.sidebar-empty) {
  color: var(--draft-muted);
  font-size: 12px;
  margin: 3px 8px 8px;
}
.draft-content {
  display: grid;
  align-content: start;
  gap: 16px;
  padding: 20px 24px 24px;
  overflow: auto;
  overscroll-behavior: contain;
  scrollbar-gutter: stable;
  min-width: 0;
}
.draft-content :deep(.content-heading h3) {
  margin: 0;
  font-size: 18px;
}
.guide-draft-dialog :deep(.draft-button) {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 34px;
  padding: 5px 11px;
  border: 1px solid var(--draft-line);
  border-radius: 7px;
  background: var(--draft-surface);
  color: var(--draft-ink);
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}
.guide-draft-dialog :deep(.draft-button:hover:not(:disabled)) {
  background: var(--draft-selected);
  color: var(--draft-accent);
}
.guide-draft-dialog :deep(.draft-danger) {
  color: var(--draft-danger);
}
.guide-draft-dialog :deep(.draft-danger:hover:not(:disabled)) {
  background: var(--draft-danger-soft);
  color: var(--draft-danger);
}
.guide-draft-dialog :deep(.draft-button:disabled) {
  opacity: 0.5;
  cursor: default;
}
.guide-draft-dialog :deep(.draft-button svg) {
  width: 15px;
  height: 15px;
  flex-shrink: 0;
}
.guide-draft-dialog :deep(.draft-button.icon-only) {
  width: 34px;
  padding: 0;
}
.guide-draft-dialog :deep(.draft-field) {
  display: grid;
  gap: 6px;
  min-width: 0;
  font-weight: 560;
}
.guide-draft-dialog
  :deep(
    :is(input:not([type="checkbox"]), select, textarea):where(
      :not([class^="el-"], [class*=" el-"])
    )
  ) {
  width: 100%;
  min-width: 0;
  min-height: 36px;
  border: 1px solid var(--draft-line);
  border-radius: 7px;
  background-color: var(--draft-surface);
  color: var(--draft-ink);
  font: inherit;
  font-weight: 400;
  padding: 7px 9px;
  padding-inline-start: var(--draft-input-start, 9px);
}
.guide-draft-dialog
  :deep(textarea:where(:not([class^="el-"], [class*=" el-"]))) {
  resize: vertical;
}
.guide-draft-dialog
  :deep(
    :is(input, textarea):where(
        :not([class^="el-"], [class*=" el-"])
      )::placeholder
  ) {
  color: var(--draft-muted);
  opacity: 1;
}
.guide-draft-dialog
  :deep(:focus-visible:where(:not([class^="el-"], [class*=" el-"]))) {
  outline: 2px solid var(--draft-accent);
  outline-offset: 1px;
}
.guide-draft-dialog :deep(.draft-section) {
  display: grid;
  gap: 12px;
}
.guide-draft-dialog :deep(.draft-section-heading h3) {
  margin: 0;
  font-size: 15px;
}
.guide-draft-dialog :deep(.draft-card) {
  display: grid;
  gap: 12px;
  padding: 13px;
  border: 1px solid var(--draft-line);
  border-radius: 9px;
}
.guide-draft-dialog :deep(.draft-empty) {
  margin: 0;
  color: var(--draft-muted);
}
.draft-content :deep(.draft-empty-panel) {
  padding: 20px 0;
  text-align: center;
}
.guide-draft-dialog :deep(.draft-warning) {
  background: var(--draft-warning-soft);
  color: var(--draft-warning);
  border-radius: 7px;
  padding: 8px;
}
.draft-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding-block: 12px;
  gap: 12px;
  border-top: 1px solid var(--draft-line);
}
.draft-footer :deep(.footer-actions) {
  margin-inline-start: auto;
  display: flex;
  justify-content: end;
  flex-shrink: 0;
  gap: 8px;
}
.draft-footer :deep(.draft-button.primary) {
  background: var(--draft-accent);
  border-color: var(--draft-accent);
  color: var(--draft-on-accent);
  padding-inline: 16px;
}
.draft-footer :deep(.draft-button.primary:hover:not(:disabled)) {
  background: color-mix(in srgb, var(--draft-accent) 86%, var(--draft-ink));
  color: var(--draft-on-accent);
}
.draft-footer :deep(.draft-error) {
  color: var(--draft-danger);
  font-size: 13px;
  max-height: 68px;
  overflow: auto;
  overflow-wrap: anywhere;
  margin: 0;
}
@media (max-width: 700px) {
  .guide-draft-dialog {
    width: calc(100vw - 12px);
    height: calc(100dvh - 12px);
  }
  .with-reference .draft-panel {
    grid-template-rows: auto auto minmax(0, 1fr);
  }
  .with-reference .draft-sidebar {
    grid-row: auto;
  }
  .draft-header {
    gap: 6px;
    padding-block: 10px 4px;
  }
  .draft-header h2 {
    font-size: 17px;
  }
  .draft-header .reference-toggle {
    padding-inline: 7px;
  }
  .draft-header,
  .draft-footer,
  .draft-tabs {
    padding-inline: 13px;
  }
  .draft-panel {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto minmax(0, 1fr);
  }
  .draft-sidebar {
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: minmax(0, 1fr);
    border-inline-end: 0;
    border-bottom: 1px solid var(--draft-line);
    padding: 7px 10px;
    gap: 8px;
  }
  .draft-sidebar :deep(.sidebar-group) {
    min-width: 0;
  }
  .draft-sidebar :deep(.sidebar-group + .sidebar-group) {
    margin-top: 0;
  }
  .draft-sidebar :deep(.sidebar-heading) {
    padding: 0 0 2px 3px;
  }
  .draft-sidebar :deep(.sidebar-items) {
    display: flex;
    overflow-x: auto;
  }
  .draft-sidebar :deep(.sidebar-items button) {
    width: auto;
    max-width: 100%;
    flex: none;
    min-height: 33px;
    padding: 3px 6px;
  }
  .draft-content {
    gap: 12px;
    padding: 12px;
  }
  .draft-footer:has(> .draft-error) {
    align-items: stretch;
    flex-direction: column;
  }
}
@media (min-width: 701px) {
  .draft-panel.no-sidebar {
    grid-template-columns: minmax(0, 1fr);
  }
}
@media (min-width: 1260px) {
  .with-reference .draft-panel.no-sidebar {
    grid-template-columns: minmax(0, 1fr) clamp(285px, 23vw, 360px);
  }
  .with-reference .no-sidebar .draft-reference {
    grid-area: 1/2;
  }
}
@media (max-width: 700px) {
  .draft-panel.no-sidebar {
    grid-template-rows: minmax(0, 1fr);
  }
  .with-reference .draft-panel.no-sidebar {
    grid-template-rows: auto minmax(0, 1fr);
  }
}
</style>
