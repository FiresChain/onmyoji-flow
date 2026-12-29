<script lang="ts">
import type { EditorProblem } from "@/ts/useEditorProblems";

export interface DockProblem extends EditorProblem {
  locate?: () => void;
  actionLabel?: string;
}
</script>

<script setup lang="ts">
import {
  computed,
  getCurrentInstance,
  nextTick,
  onBeforeUnmount,
  ref,
  watch,
} from "vue";
import {
  Aim,
  Close,
  CircleCloseFilled,
  Delete,
  InfoFilled,
  WarningFilled,
} from "@element-plus/icons-vue";
import { useProblemPanelSize } from "./composables/useProblemPanelSize";
import { useSafeI18n } from "@/ts/useSafeI18n";

const props = defineProps<{
  problems: DockProblem[];
  scope?: object;
  statusHost?: HTMLElement;
}>();
const emit = defineEmits<{ clear: []; open: [] }>();
const { t } = useSafeI18n();

const panelId = `flow-problems-${getCurrentInstance()?.uid}`;
const toggle = ref<HTMLButtonElement>();
const filterBar = ref<HTMLElement>();
const open = ref(false);
const resize = useProblemPanelSize(() => !!props.statusHost);
const { dock, status, min, max, height, drag } = resize;
const severityOrder = ["error", "warning", "info"] as const;
const severities = {
  error: { icon: CircleCloseFilled, label: "flowEditor.problems.error" },
  warning: { icon: WarningFilled, label: "flowEditor.problems.warning" },
  info: { icon: InfoFilled, label: "flowEditor.problems.log" },
};
const filters = ["all", ...severityOrder, "ignored"] as const;
const filter = ref<(typeof filters)[number]>("all");
const ignoredByScope = new WeakMap<object, Set<string>>();
const fallbackScope = {};
const ignored = ref(new Set<string>());

watch(
  () => props.scope,
  (scope) => {
    resize.cancel();
    ignored.value = ignoredByScope.get(scope ?? fallbackScope) ?? new Set();
    filter.value = "all";
  },
);

// Announce new messages without interrupting the author or moving the canvas.
const seen = new WeakMap<object, Set<string>>();
const latest = ref<string>();
let expiry: ReturnType<typeof setTimeout> | undefined;
const notice = computed(() =>
  props.problems.find((p) => p.id === latest.value && !ignored.value.has(p.id)),
);
watch(
  [() => props.scope, () => props.problems],
  ([scope, problems], previous) => {
    const key = scope ?? fallbackScope;
    const known = seen.get(key);
    seen.set(key, new Set(problems.map((p) => p.id)));
    if (scope !== previous[0] || !notice.value) latest.value = undefined;
    if (open.value) return;
    const fresh = problems.filter(
      (p) => !known?.has(p.id) && !ignored.value.has(p.id),
    );
    const next = severityOrder
      .map((level) => fresh.find((p) => p.severity === level))
      .find(Boolean);
    if (
      !next ||
      (next.severity === "info" &&
        notice.value &&
        notice.value.severity !== "info")
    )
      return;
    latest.value = next.id;
    clearTimeout(expiry);
    expiry = setTimeout(
      () => {
        latest.value = undefined;
      },
      next.severity === "info" ? 3000 : 5500,
    );
  },
  { immediate: true },
);
onBeforeUnmount(() => clearTimeout(expiry));

const entries = computed(() => {
  const active: Record<EditorProblem["severity"], DockProblem[]> = {
    error: [],
    warning: [],
    info: [],
  };
  const dismissed: DockProblem[] = [];
  for (const problem of props.problems) {
    if (ignored.value.has(problem.id)) dismissed.push(problem);
    // Keep operation failures visible with their severity, but count only live diagnostics.
    else if (problem.id.startsWith("event:")) active.info.push(problem);
    else active[problem.severity].push(problem);
  }
  return { active, dismissed };
});
const counts = computed(() => {
  const { active, dismissed } = entries.value;
  return {
    error: active.error.length,
    warning: active.warning.length,
    info: active.info.length,
    ignored: dismissed.length,
    all: active.error.length + active.warning.length + active.info.length,
  };
});
const summary = computed(() =>
  [
    t("flowEditor.problems.tab"),
    ...(["error", "warning"] as const).map(
      (key) => t(severities[key].label) + " " + counts.value[key],
    ),
  ].join(" · "),
);
const visibleProblems = computed(() => {
  const { active, dismissed } = entries.value;
  if (filter.value === "ignored") return dismissed;
  if (filter.value === "all")
    return severityOrder.flatMap((severity) => active[severity]);
  return active[filter.value];
});
const canClear = computed(() =>
  props.problems.some((problem) => problem.id.startsWith("event:")),
);

function focusFilter() {
  filterBar.value
    ?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')
    ?.focus();
}

function toggleIgnored(id: string) {
  if (ignored.value.has(id)) ignored.value.delete(id);
  else ignored.value.add(id);
  ignoredByScope.set(props.scope ?? fallbackScope, ignored.value);
  focusFilter();
}

function clearHistory() {
  for (const id of ignored.value) {
    if (id.startsWith("event:")) ignored.value.delete(id);
  }
  emit("clear");
  focusFilter();
}

function closePanel() {
  if (!open.value) return;
  resize.cancel();
  open.value = false;
  toggle.value?.focus();
}

async function openPanel() {
  latest.value = undefined;
  filter.value = "all";
  open.value = true;
  emit("open");
  await nextTick();
  focusFilter();
}

function togglePanel() {
  if (open.value) closePanel();
  else void openPanel();
}

defineExpose({ openPanel });
</script>

<template>
  <section
    ref="dock"
    class="problems-dock"
    :aria-label="t('flowEditor.problems.tab')"
    @keydown="!$event.altKey && $event.stopPropagation()"
    @keydown.esc.stop.prevent="drag ? resize.cancel() : closePanel()"
  >
    <div
      v-if="open"
      :id="panelId"
      class="problems-panel"
      :style="{ height: height + 'px' }"
    >
      <div
        class="problem-sash"
        :class="{ dragging: drag }"
        role="separator"
        tabindex="0"
        aria-orientation="horizontal"
        :aria-controls="panelId"
        :aria-label="t('flowEditor.problems.height')"
        :aria-valuemin="min"
        :aria-valuemax="max"
        :aria-valuenow="height"
        :title="t('flowEditor.problems.resize')"
        @pointerdown.prevent="resize.start"
        @pointermove="resize.move"
        @pointerup="resize.finish"
        @pointercancel="resize.finish"
        @lostpointercapture="resize.finish"
        @keydown="resize.keyboard"
        @dblclick="resize.reset"
      />
      <div class="problems-header">
        <strong>{{ t("flowEditor.problems.tab") }}</strong>
        <div
          ref="filterBar"
          class="problem-filters"
          role="group"
          :aria-label="t('flowEditor.problems.filter')"
        >
          <button
            v-for="item of filters"
            :key="item"
            class="dock-button"
            type="button"
            :aria-pressed="filter === item"
            @click="filter = item"
          >
            {{
              t(
                item === "all" || item === "ignored"
                  ? `flowEditor.problems.${item}`
                  : severities[item].label,
              )
            }}
            <span v-if="item !== 'all' && counts[item]" class="filter-count">
              {{ counts[item] }}
            </span>
          </button>
        </div>
        <button
          v-if="canClear"
          class="dock-button icon-button"
          type="button"
          :aria-label="t('flowEditor.problems.clear')"
          :title="t('flowEditor.problems.clear')"
          @click="clearHistory"
        >
          <Delete aria-hidden="true" />
        </button>
        <button
          class="dock-button icon-button"
          type="button"
          :aria-label="t('flowEditor.problems.collapse')"
          :title="t('flowEditor.problems.collapse')"
          @click="closePanel"
        >
          <Close aria-hidden="true" />
        </button>
      </div>

      <ul v-if="visibleProblems.length" class="problems-list">
        <li
          v-for="problem of visibleProblems"
          :key="problem.id"
          class="problem-item"
        >
          <span
            class="severity-icon"
            :class="`severity-${problem.severity}`"
            :title="t(severities[problem.severity].label)"
          >
            <component
              :is="severities[problem.severity].icon"
              aria-hidden="true"
            />
            <span class="visually-hidden">{{
              t(severities[problem.severity].label)
            }}</span>
          </span>
          <div class="problem-content">
            <div class="problem-message">{{ problem.message }}</div>
            <div v-if="problem.hint" class="problem-meta">
              {{ problem.hint }}
            </div>
          </div>
          <div class="problem-actions">
            <button
              v-if="problem.locate"
              class="dock-button locate-button"
              type="button"
              @click="problem.locate()"
            >
              <Aim v-if="!problem.actionLabel" aria-hidden="true" />
              {{ problem.actionLabel || t("flowEditor.problems.locate") }}
            </button>
            <button
              class="dock-button"
              type="button"
              @click="toggleIgnored(problem.id)"
            >
              {{
                t(
                  filter === "ignored"
                    ? "flowEditor.problems.restore"
                    : "flowEditor.problems.ignore",
                )
              }}
            </button>
          </div>
        </li>
      </ul>
      <div v-else class="problems-empty">
        {{ t("flowEditor.problems.empty") }}
      </div>
    </div>
    <Teleport :to="statusHost ?? 'body'" :disabled="!statusHost">
      <div ref="status" class="problem-status">
        <button
          ref="toggle"
          class="problem-toggle"
          type="button"
          :aria-label="summary"
          :title="summary"
          :aria-controls="open ? panelId : undefined"
          :aria-expanded="open"
          @click="togglePanel"
          @keydown.esc.stop.prevent="closePanel"
        >
          <span
            class="status-count"
            :class="{ 'has-error': counts.error }"
            aria-hidden="true"
          >
            <svg viewBox="0 0 16 16">
              <circle cx="8" cy="8" r="6.6" />
              <path d="m5.7 5.7 4.6 4.6m0-4.6-4.6 4.6" />
            </svg>
            {{ counts.error }}
          </span>
          <span
            class="status-count"
            :class="{ 'has-warning': counts.warning }"
            aria-hidden="true"
          >
            <svg viewBox="0 0 16 16">
              <path
                d="M7.1 2.2a1 1 0 0 1 1.8 0l5.9 11a.9.9 0 0 1-.8 1.3H2a.9.9 0 0 1-.8-1.3Z"
              />
              <path d="M8 6v3.4M8 12v.1" />
            </svg>
            {{ counts.warning }}
          </span>
        </button>
        <span class="status-message" role="status" :title="notice?.message">{{
          notice?.message
        }}</span>
      </div>
    </Teleport>
  </section>
</template>

<style scoped>
.problems-dock {
  --dock-surface: var(--el-bg-color-overlay, #fff);
  --dock-border: var(--el-border-color-light, #e4e7ed);
  --dock-muted: var(--el-text-color-secondary, #606266);
  --dock-accent: var(--el-color-primary, #315edb);
  --dock-hover: var(--el-color-primary-light-9, #ecf5ff);
  --dock-control: var(--flow-control, 28px);
  --dock-radius: var(--flow-radius, 5px);
  display: flex;
  flex-direction: column;
  flex: none;
  max-height: 100%;
  min-height: 0;
  container-type: inline-size;
  color: var(--el-text-color-primary, #303133);
  font-size: var(--flow-text, 13px);
}
.problem-status {
  display: flex;
  flex: none;
  align-items: center;
  min-width: 0;
  box-sizing: border-box;
  height: var(--flow-status-height, 24px);
  padding: 0 10px 0 4px;
  border-top: 1px solid var(--fc-border, var(--el-border-color-light));
  background: var(--fc-bg, var(--el-bg-color-page));
  color: var(--fc-muted, var(--el-text-color-secondary));
  font: var(--flow-small, 12px)/1.4 var(--flow-font, sans-serif);
}
.problem-toggle {
  display: inline-flex;
  align-items: center;
  flex: none;
  height: 100%;
  gap: 10px;
  padding: 0 8px;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
}
.problem-toggle:hover,
.problem-toggle[aria-expanded="true"] {
  background: var(--fc-soft, var(--el-fill-color-light));
}
.problem-toggle:focus-visible {
  outline: 1px solid var(--fc-accent, var(--el-color-primary));
  outline-offset: -1px;
}
.status-count {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.status-count svg {
  width: 15px;
  height: 15px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.35;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.has-error {
  color: var(--fc-danger, var(--el-color-danger-dark-2));
}
.has-warning {
  color: var(--fc-warning, var(--el-color-warning-dark-2));
}
.status-message {
  min-width: 0;
  padding-inline-start: 8px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dock-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  min-height: var(--dock-control);
  padding: 0 6px;
  border: 0;
  border-radius: var(--dock-radius);
  background: transparent;
  color: inherit;
  font: inherit;
  white-space: nowrap;
  cursor: pointer;
}
.dock-button:hover,
.dock-button[aria-expanded="true"],
.dock-button[aria-pressed="true"] {
  background: var(--dock-hover);
  color: var(--dock-accent);
}
.dock-button:focus-visible {
  outline: 1px solid var(--dock-accent);
  outline-offset: -1px;
}
.dock-button svg,
.severity-icon svg {
  flex: none;
  width: 14px;
  height: 14px;
}
.dock-button.icon-button {
  width: var(--dock-control);
  padding: 0;
}
.severity-error {
  color: var(--el-color-danger-dark-2, #b52d32);
}
.severity-warning {
  color: var(--el-color-warning-dark-2, #936018);
}
.severity-info {
  color: var(--dock-muted);
}
.problems-panel {
  position: relative;
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  min-height: 0;
  background: var(--dock-surface);
}
.problem-sash {
  position: absolute;
  z-index: 12;
  inset: -5px 0 auto;
  height: 10px;
  cursor: row-resize;
  touch-action: none;
  user-select: none;
}
.problem-sash::before,
.problem-sash::after {
  content: "";
  position: absolute;
  inset: 5px 0 auto;
  height: 1px;
  background: var(--dock-border);
}
.problem-sash::after {
  inset: 4px auto auto 50%;
  transform: translateX(-50%);
  width: 30px;
  height: 3px;
  border-radius: 2px;
  background: var(--el-text-color-placeholder);
}
.problem-sash:focus-visible {
  outline: none;
}
.problem-sash:is(:hover, :focus-visible, .dragging)::before {
  top: 4px;
  height: 2px;
  background: var(--dock-accent);
}
.problem-sash:is(:hover, :focus-visible, .dragging)::after {
  background: var(--dock-accent);
}
.problems-header {
  display: flex;
  flex: none;
  align-items: center;
  padding: 0 8px 0 14px;
  gap: 3px;
  background: var(--el-bg-color-page);
  border-bottom: 1px solid var(--dock-border);
}
.problems-header strong {
  margin-right: 12px;
  color: var(--el-text-color-primary);
  font-size: var(--flow-text, 13px);
  font-weight: 600;
  white-space: nowrap;
}
.problem-filters {
  display: flex;
  flex: 1;
  min-width: 0;
  overflow-x: auto;
  scrollbar-width: none;
  gap: 4px;
}
.problem-filters .dock-button {
  flex: none;
  height: var(--flow-panel-head, 40px);
  padding-inline: 8px;
  font-size: var(--flow-small, 12px);
  border-radius: 0;
  color: var(--dock-muted);
}
.problem-filters .dock-button[aria-pressed="true"] {
  background: transparent;
  box-shadow: inset 0 -2px var(--dock-accent);
  color: var(--dock-accent);
  font-weight: 600;
}
.filter-count {
  min-width: 16px;
  box-sizing: border-box;
  padding-inline: 4px;
  border-radius: 8px;
  background: var(--el-fill-color-light);
  color: inherit;
  font-size: 11px;
  line-height: 16px;
  font-variant-numeric: tabular-nums;
}
[aria-pressed="true"] .filter-count {
  background: var(--dock-hover);
}
.problems-list {
  flex: 1;
  min-height: 0;
  margin: 0;
  padding: 0;
  overflow: auto;
  overscroll-behavior: contain;
  list-style: none;
}
.problem-item {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 2px 9px;
  padding: 6px 9px 6px 14px;
}
.problem-item + .problem-item {
  border-top: 1px solid var(--el-border-color-extra-light);
}
.problem-item:hover,
.problem-item:focus-within {
  background: var(--dock-hover);
}
.severity-icon {
  display: flex;
  align-self: start;
  align-items: center;
  height: 20px;
}
.problem-content {
  min-height: 28px;
  display: flex;
  flex-direction: column;
  justify-content: center;
  overflow-wrap: anywhere;
  line-height: 20px;
}
.problem-item:not(:has(.problem-meta)) .severity-icon {
  align-self: center;
}
.problem-meta,
.problems-empty {
  color: var(--dock-muted);
  font-size: var(--flow-small, 12px);
}
.problems-empty {
  flex: 1;
  display: grid;
  place-items: center;
}
.problem-actions {
  display: flex;
  align-items: center;
  gap: 4px;
  color: var(--dock-muted);
  font-size: var(--flow-small, 12px);
}
.problem-actions .dock-button:hover {
  background: var(--dock-surface);
}
.locate-button {
  color: var(--dock-accent);
}
.visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
@container (max-width: 480px) {
  .problems-header {
    padding-inline: 5px;
    gap: 0;
  }
  .problems-header strong {
    display: none;
  }
  .problem-filters {
    gap: 0;
  }
  .problem-filters .dock-button {
    padding-inline: 5px;
  }

  .problem-item {
    padding: 6px 10px;
    grid-template-columns: auto minmax(0, 1fr);
  }
  .problem-actions {
    grid-column: 2;
    justify-content: flex-end;
  }
}
@media (pointer: coarse) {
  .problem-sash {
    top: -9px;
    height: 18px;
  }
  .problem-sash::before {
    top: 9px;
  }
  .problem-sash::after,
  .problem-sash:is(:hover, :focus-visible, .dragging)::before {
    top: 8px;
  }
}
</style>
