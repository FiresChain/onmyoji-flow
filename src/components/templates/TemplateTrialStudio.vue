<script setup lang="ts">
import { computed, nextTick, ref, shallowRef, watch } from "vue";
import type { GraphDocument, GraphNode } from "@/ts/schema";
import type { GuidePresentation, TeamTemplateData } from "@/types/teamTemplate";
import type { TrialFieldPatch } from "@/types/templateTrial";
import {
  patchTrialNode,
  readTrialNode,
  restoreTrialNode,
  syncTrialNode,
  trialEntries,
  trialPeers,
  type TrialSnapshot,
} from "@/utils/trialFields";
import { teamFieldForBinding } from "@/utils/templateFieldAuthoring";
import {
  guideCapabilities,
  resolvePresentation,
} from "@/utils/guidePresentation";
import TeamSlotFields from "./TeamSlotFields.vue";
import TeamSlotStrip from "./TeamSlotStrip.vue";
import TrialAliasEditor from "./TrialAliasEditor.vue";
import TrialFieldEditor from "./TrialFieldEditor.vue";

const props = defineProps<{
  draft: GraphDocument;
  graph?: GraphDocument | null;
  data?: TeamTemplateData;
  origins: ReadonlyMap<string, string>;
  preferences: GuidePresentation;
  initialNodeId?: string;
}>();
const emit = defineEmits<{
  "update:draft": [graph: GraphDocument];
  inspect: [sourceId: string];
  locate: [slot: number | null, field: string];
  "update:preferences": [value: GuidePresentation];
}>();
const showPreview = ref(false);
const activeSlot = ref<number | null>(null);
const selected = ref("");
const tab = ref<"fields" | "rules">("fields");
const side = ref<HTMLElement>();
const changed = shallowRef(new Map<string, TrialSnapshot>());
const lastSync = shallowRef<Map<string, TrialSnapshot>>();
const presentation = computed(() =>
  resolvePresentation(props.draft, props.preferences),
);
const entries = computed(() =>
  props.graph && props.data
    ? trialEntries(
        props.draft,
        props.graph,
        props.data,
        props.origins,
        presentation.value,
      )
    : [],
);
const active = computed(() =>
  entries.value.find((e) => e.id === selected.value),
);
const related = computed(() =>
  entries.value.find((e) => e.id === active.value?.relatedId),
);
const selectedEntry = computed(() => {
  const row = active.value;
  if (!row || !related.value || row.sourceId) return row;
  return {
    ...row,
    value: related.value.value,
    reason: "来自" + related.value.label,
  };
});
const source = computed(() =>
  props.draft.nodes.find((n) => n.id === active.value?.sourceId),
);
const peers = computed(() =>
  active.value ? trialPeers(entries.value, active.value, props.draft) : [],
);
const hasTeam = computed(() => !!props.data && !!props.graph);
const editing = computed(() => hasTeam.value && tab.value === "fields");
const highlighted = computed(() =>
  editing.value
    ? related.value?.previewId ||
      (active.value?.visible ? active.value.previewId : undefined)
    : undefined,
);
const panelTitle = computed(() =>
  activeSlot.value === null
    ? "整队"
    : props.data?.members[activeSlot.value]?.main?.name ||
      "槽位 " + activeSlot.value,
);
const status = ref("");
const capabilities = computed(() => guideCapabilities(props.draft));
const aliasKind = computed(() => {
  const b = source.value?.properties.templateBinding;
  if (
    !capabilities.value.rules ||
    presentation.value.mode === "original" ||
    !active.value?.slot ||
    !active.value.visible
  )
    return;
  const format = b?.kind === "display" ? b.format : undefined;
  if (format === "original") return;
  if (
    active.value.field === "name" &&
    (format || presentation.value.names === "short")
  )
    return "heroes";
  if (active.value.field === "sets") return "suits";
});
const isSuitIcon = computed(
  () => active.value?.field.startsWith("yuhun-") && capabilities.value.suits,
);
const suitChoices = [
  ["both", "图文"],
  ["icons", "仅图标"],
  ["text", "仅文字"],
] as const;
const partner = computed(() => {
  const field = active.value?.field;
  if (!field || activeSlot.value === null) return;
  const jumpTo =
    field === "main"
      ? "name"
      : field.startsWith("yuhun-")
        ? "sets"
        : field.startsWith("skill-")
          ? "skills"
          : undefined;
  if (jumpTo)
    return entries.value.find(
      (e) => e.slot === activeSlot.value && e.field === jumpTo,
    );
});
const initial = props.initialNodeId;
const target = initial
  ? props.draft.nodes.find((n) => n.id === initial)
  : undefined;
const field = teamFieldForBinding(target?.properties.templateBinding);
const preferred =
  target &&
  (entries.value.find((e) => e.sourceId === target.id) ??
    (field &&
      entries.value.find(
        (e) => e.field === field.field.id && e.slot === field.slot,
      )));
if (preferred) {
  activeSlot.value = preferred.slot;
  selected.value = preferred.id;
} else if (entries.value.some((e) => e.slot === 1)) activeSlot.value = 1;
watch(
  () => props.data?.members.length,
  (len) => {
    if (
      len !== undefined &&
      activeSlot.value !== null &&
      activeSlot.value >= len
    ) {
      activeSlot.value = null;
      selected.value = "";
    }
  },
);
watch(
  () => props.graph,
  () => {
    if (props.graph && !active.value) selected.value = "";
  },
);
watch(
  () => [selected.value, tab.value, activeSlot.value],
  () => {
    if (side.value) side.value.scrollTop = 0;
    status.value = "";
  },
  { flush: "post" },
);
function pickSlot(slot: number | null) {
  showPreview.value = false;
  const sameField = active.value?.field;
  tab.value = "fields";
  const other = entries.value.filter(
    (e) => e.slot === slot && e.field === sameField,
  );
  selected.value =
    slot !== activeSlot.value && other.length === 1 ? other[0].id : "";
  activeSlot.value = slot;
  if (active.value?.sourceId) emit("inspect", active.value.sourceId);
}
function select(id: string) {
  const row = entries.value.find((e) => e.id === id);
  if (!row) return;
  showPreview.value = false;
  selected.value = row.id;
  activeSlot.value = row.slot;
  tab.value = "fields";
  if (row.sourceId) emit("inspect", row.sourceId);
}
function selectPreview(nodeId: string) {
  const row = entries.value.find((e) => e.previewId === nodeId);
  if (row) {
    select(row.id);
    nextTick(() => side.value?.scrollIntoView?.({ block: "nearest" }));
  } else {
    selected.value = "";
    status.value = "";
    if (props.graph && nodeId)
      nextTick(() => {
        status.value = "固定内容可在「返回编辑」里调整。";
      });
  }
}
function write(ids: Set<string>, change: (node: GraphNode) => void) {
  const saved = new Map(changed.value);
  const nodes = props.draft.nodes.map((node) => {
    if (!ids.has(node.id)) return node;
    const copy = {
      ...node,
      properties: { ...node.properties, style: { ...node.properties.style } },
    };
    const before = readTrialNode(node);
    change(copy);
    const original = saved.get(node.id) ?? before;
    if (JSON.stringify(readTrialNode(copy)) === JSON.stringify(original))
      saved.delete(node.id);
    else saved.set(node.id, original);
    return copy;
  });
  changed.value = saved;
  emit("update:draft", { ...props.draft, nodes });
}
function edit(patch: TrialFieldPatch) {
  if (!active.value?.editable || !source.value) return;
  lastSync.value = undefined;
  write(new Set([source.value.id]), (n) => patchTrialNode(n, patch));
}
function applyToPeers() {
  const from = source.value;
  if (!from || !peers.value.length) return;
  const records = new Map(peers.value.map((n) => [n.id, readTrialNode(n)]));
  write(new Set(records.keys()), (n) => syncTrialNode(from, n));
  lastSync.value = records;
  if (side.value) side.value.scrollTop = 0;
}
function undo(records: Map<string, TrialSnapshot>) {
  write(new Set(records.keys()), (n) =>
    restoreTrialNode(n, records.get(n.id)!),
  );
  lastSync.value = undefined;
}
function reset() {
  const id = source.value?.id;
  const snapshot = id && changed.value.get(id);
  if (id && snapshot) undo(new Map([[id, snapshot]]));
}
defineExpose({ selectPreview });
</script>

<template>
  <section class="trial-studio" aria-label="试套编辑">
    <TeamSlotStrip
      v-if="data"
      :data="data"
      :model-value="activeSlot"
      @update:model-value="pickSlot"
    />
    <div
      class="trial-workspace"
      :class="{
        'no-output': !hasTeam || !$slots.preview,
        'show-card': showPreview,
      }"
    >
      <div class="trial-output" v-if="hasTeam && $slots.preview">
        <slot
          name="preview"
          :selected-node-id="highlighted"
          :select="selectPreview"
        />
      </div>
      <div class="trial-panel">
        <div
          class="studio-switch"
          :class="{ 'studio-mobile-controls': $slots.preview }"
          v-if="hasTeam"
        >
          <button
            type="button"
            :aria-pressed="editing && !showPreview"
            @click="
              tab = 'fields';
              showPreview = false;
            "
          >
            {{ panelTitle }} · 字段
          </button>
          <button
            type="button"
            :aria-pressed="!editing && !showPreview"
            @click="
              tab = 'rules';
              showPreview = false;
            "
          >
            模板规则
          </button>
          <button
            v-if="$slots.preview"
            type="button"
            class="studio-preview-toggle"
            :aria-pressed="showPreview"
            @click="showPreview = true"
          >
            看成图
          </button>
        </div>
        <div class="trial-editor-scroll" ref="side">
          <div v-show="!editing"><slot name="settings" /></div>
          <template v-if="editing && data">
            <p v-if="status" class="studio-feedback" role="status">
              {{ status }}
            </p>
            <div v-if="lastSync" class="studio-feedback" role="status">
              <span>已同步 {{ lastSync.size }} 处</span>
              <button type="button" @click="undo(lastSync)">撤销同步</button>
            </div>
            <TrialFieldEditor
              v-if="active && selectedEntry"
              :key="active.id"
              :entry="selectedEntry"
              :node="source"
              :mode="presentation.mode"
              :repeat="active.linked > 1"
              :can-sync="peers.length"
              :can-reset="!!source && changed.has(source.id)"
              @back="selected = ''"
              @change="edit"
              @sync="applyToPeers"
              @reset="reset"
            >
              <template #context>
                <fieldset v-if="isSuitIcon" class="suit-choices">
                  <legend>全队御魂展示</legend>
                  <div>
                    <button
                      type="button"
                      v-for="[mode, label] in suitChoices"
                      :key="mode"
                      :aria-pressed="presentation.suits === mode"
                      @click="
                        emit('update:preferences', {
                          ...preferences,
                          suits: mode,
                        })
                      "
                    >
                      {{ label }}
                    </button>
                  </div>
                  <small>缺图或有多种候选时保留文字。</small>
                </fieldset>
                <button
                  v-if="partner"
                  type="button"
                  class="studio-action"
                  @click="select(partner.id)"
                >
                  查看{{ partner.label }}
                </button>
              </template>
              <template #alias>
                <TrialAliasEditor
                  v-if="aliasKind"
                  :source="active.original"
                  :kind="aliasKind"
                  :preferences="preferences"
                  @apply="emit('update:preferences', $event)"
                />
              </template>
            </TrialFieldEditor>
            <TeamSlotFields
              v-else
              :data="data"
              :slot="activeSlot"
              :entries="entries"
              :selected-id="selected"
              @select="select"
            />
            <button
              v-if="active && related"
              type="button"
              class="studio-action"
              @click="select(related.id)"
            >
              查看{{ related.label }}
            </button>
            <button
              v-else-if="active && !source && $slots.preview"
              type="button"
              class="studio-action"
              @click="emit('locate', active.slot, active.field)"
            >
              去绑定{{ active.label }}
            </button>
          </template>
        </div>
      </div>
    </div>
  </section>
</template>
<style scoped>
.trial-studio {
  --trial-border: var(--el-border-color-lighter, #e3e8ee);
  --trial-active: var(--el-color-primary, #315fc9);
  container-type: inline-size;
  min-width: 0;
}
.trial-workspace {
  display: grid;
  grid-template-columns: minmax(0, 1fr) clamp(338px, 35%, 450px);
  gap: 14px;
  margin-top: 12px;
  min-width: 0;
  --trial-height: clamp(350px, calc(100dvh - 452px), 702px);
}
.trial-workspace.no-output {
  grid-template-columns: minmax(0, 1fr);
}
.trial-output,
.trial-panel {
  min-width: 0;
}
.trial-panel {
  border: 1px solid var(--trial-border);
  border-radius: 8px;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  min-height: 0;
}
.trial-workspace:not(.no-output) .trial-panel {
  height: var(--trial-height);
}
.studio-switch {
  display: grid;
  grid-template-columns: 1fr 1fr;
  border-bottom: 1px solid var(--trial-border);
  background: var(--el-fill-color-lighter, #f6f8fb);
}
.studio-switch button,
.studio-feedback button {
  background: transparent;
  color: var(--el-text-color-regular, #39495a);
  border: none;
  cursor: pointer;
  font-size: 14px;
  font-weight: 600;
}
.studio-switch button {
  min-width: 0;
  padding: 8px 6px;
  min-height: 42px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  border-bottom: 2px solid transparent;
}
.studio-switch button[aria-pressed="true"] {
  color: var(--trial-active);
  border-color: var(--trial-active);
  background: var(--el-bg-color, #fff);
}
.trial-editor-scroll {
  padding: 12px;
  min-height: 0;
  overflow: auto;
  overscroll-behavior: contain;
}
.no-output .trial-editor-scroll {
  overflow: visible;
}
.studio-feedback {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 5px 8px;
  background: var(--el-color-primary-light-9, #edf4ff);
  border-radius: 5px;
  color: var(--el-text-color-regular, #39495a);
  font-size: 13px;
  margin: 0 0 8px;
}
.studio-feedback button {
  color: var(--trial-active);
  min-height: 34px;
}
.trial-output :deep(.template-preview) {
  display: flex;
  flex-direction: column;
  height: var(--trial-height);
  box-sizing: border-box;
}
.trial-output :deep(.template-preview .template-preview-canvas) {
  flex: 1;
  min-height: 0;
  height: auto;
}
.suit-choices {
  margin: 0;
  padding: 0;
  min-width: 0;
  border: 0;
  font-size: 13px;
}
.suit-choices legend {
  font-weight: 600;
}
.suit-choices div {
  display: flex;
  gap: 4px;
  margin: 6px 0 4px;
}
.suit-choices button {
  flex: 1;
  padding: 9px 4px;
  background: var(--el-fill-color-light, #f1f5fa);
  color: inherit;
  cursor: pointer;
  border-radius: 5px;
  border: 1px solid transparent;
  font: inherit;
}
.suit-choices button[aria-pressed="true"] {
  color: var(--trial-active);
  background: white;
  border-color: currentColor;
}
.suit-choices small {
  font-size: 12px;
  color: var(--el-text-color-regular, #546470);
}
.studio-action {
  font: inherit;
  font-size: 13px;
  border: 1px solid var(--trial-border);
  background: var(--el-fill-color-lighter, #f6f8fb);
  color: var(--trial-active);
  padding: 9px 15px;
  border-radius: 6px;
  margin-top: 10px;
  cursor: pointer;
}
.studio-preview-toggle {
  display: none;
}
@container (max-width:760px) {
  .trial-workspace:not(.show-card) .trial-output {
    display: none;
  }
  .trial-workspace.show-card .trial-output {
    order: 2;
  }
  .trial-workspace.show-card .trial-editor-scroll {
    display: none;
  }
  .studio-switch.studio-mobile-controls {
    grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr) minmax(0, 0.8fr);
  }
  .studio-preview-toggle {
    display: block;
  }
  .trial-panel .studio-switch {
    flex: none;
  }

  .trial-workspace {
    grid-template-columns: minmax(0, 1fr);
    gap: 10px;
    --trial-height: clamp(320px, 54dvh, 535px);
  }
  .trial-workspace:not(.no-output) .trial-panel {
    height: auto;
  }
  .trial-editor-scroll {
    overflow: visible;
    padding: 10px;
    overscroll-behavior: auto;
  }
  .trial-output :deep(.template-preview) {
    min-height: 0;
  }
  .studio-switch button {
    min-height: 44px;
    font-size: 13px;
  }
}
</style>
