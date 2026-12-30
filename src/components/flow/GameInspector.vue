<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import GameConfigBrowser from "./GameConfigBrowser.vue";
import { readContentText } from "@/utils/contentText";
import { contentTextSource } from "@/utils/guideContentText";
import type { GameWorkspace } from "@/components/composables/useGameWorkspace";
import type { GameTarget } from "@/types/gameWorkspace";
import { guideEditorAssets } from "@/utils/guideLab/draftEditor";
import GuideDraftPortrait from "@/components/guideLab/GuideDraftPortrait.vue";
import GameEquipment from "./GameEquipment.vue";

const props = defineProps<{ editor: GameWorkspace }>();
const emit = defineEmits<{ openEditor: [] }>();
const {
  project,
  target,
  view,
  inConfiguration,
  save,
  fieldNode,
  directContent,
} = props.editor;
const assets = computed(() => guideEditorAssets());
const hasLineup = computed(() => !!view.value?.lines.length);
const activeLine = computed(
  () => target.value?.lineupId ?? view.value?.lines[0]?.id,
);
const hands = computed(() => view.value?.hands ?? []);
const slot = computed(() => {
  if (target.value?.slot !== undefined) return target.value.slot;
  const first = hands.value.findIndex((row, i) => i > 0 && row.length);
  return first > 0 ? first : 0;
});
const index = computed(() => target.value?.candidate ?? 0);
const current = computed(() => hands.value[slot.value]?.[index.value]);
const equipmentSelected = computed(() => {
  const field = target.value?.field;
  return field === "gear" || field === "build" || field === "skill";
});
const regularNote = computed(
  () => view.value?.kind === "regular" && target.value?.field === "operations",
);
const regularEquipment = computed(
  () =>
    view.value?.kind === "regular" &&
    target.value?.slot !== undefined &&
    !!current.value &&
    (!!props.editor.selectedNode.value || equipmentSelected.value),
);
const gear = ref<InstanceType<typeof GameEquipment>>();
const candidate = computed(() => {
  const item = target.value;
  if (
    !hasLineup.value ||
    inConfiguration.value ||
    !item?.slot ||
    !current.value
  )
    return false;
  if (item.candidate === undefined && hands.value[item.slot]?.length > 1)
    return false;
  return (
    item.field === "portrait" ||
    item.field === "name" ||
    item.field === "gear" ||
    item.field === "build"
  );
});
async function editConfig(next: GameTarget) {
  if (!props.editor.locateConfig(next)) return;
  await nextTick();
  if (!gear.value?.editConfiguration()) emit("openEditor");
}
const showMember = computed(
  () =>
    !!current.value &&
    (regularEquipment.value || inConfiguration.value || candidate.value),
);
const teamAction = computed(() =>
  project.value.layout === "dojo" ? "完整攻略" : "队伍配置",
);
const local = computed<GameTarget | undefined>(
  () =>
    target.value && {
      ...target.value,
      lineupId: activeLine.value,
      slot: slot.value,
      candidate: index.value,
    },
);
function commitText(event: KeyboardEvent) {
  if (event.isComposing || event.keyCode === 229) return;
  event.preventDefault();
  (event.target as HTMLElement).blur();
}
function changeText(field: "label" | "condition" | "operations", event: Event) {
  const input = event.target as HTMLInputElement | HTMLTextAreaElement;
  const previous = view.value?.[field] ?? "";
  if (!target.value || previous === input.value) return;
  const ok = props.editor.edit(
    { type: "text", field, value: input.value },
    {
      ...target.value,
      lineupId: activeLine.value,
      field,
      slot: undefined,
      candidate: undefined,
    },
  );
  input.value = ok ? (view.value?.[field] ?? "") : previous;
}
const copySource = computed(
  () => fieldNode.value && contentTextSource(project.value, fieldNode.value),
);
const copyLabel = computed(
  () =>
    copySource.value?.label ||
    fieldNode.value?.properties.meta?.name ||
    "文字内容",
);
const copyValue = computed(() =>
  readContentText(fieldNode.value?.properties.text),
);
const copyDraft = ref("");
watch(
  [() => fieldNode.value?.id, copyValue],
  ([, value]) => {
    copyDraft.value = value;
  },
  { immediate: true },
);
function commitCopy() {
  const node = fieldNode.value;
  if (node && copyDraft.value !== copyValue.value)
    props.editor.updateText(node, copyDraft.value);
}
</script>
<template>
  <div class="game-inspector embedded">
    <section
      v-if="directContent && fieldNode"
      :key="fieldNode.id"
      class="content-field"
    >
      <label class="writing">
        {{ copyLabel }}
        <textarea
          v-model="copyDraft"
          name="copy"
          :rows="
            Math.min(14, Math.max(4, Math.ceil(copyValue.length / 17) + 2))
          "
          @change="commitCopy"
          @blur="commitCopy"
          @keydown.ctrl.enter="commitText"
          @keydown.meta.enter="commitText"
        />
      </label>
    </section>
    <template v-else-if="view && target && local">
      <div class="editor-heading">
        <div v-if="showMember && current" class="hand-title">
          <GuideDraftPortrait
            :name="current.name"
            :avatar="current.avatar"
            :options="slot ? assets.heroes : assets.masters"
          />
          <strong>{{ current.name }}</strong>
          <span v-if="!inConfiguration">{{
            slot ? "第 " + slot + " 手" : "阴阳师"
          }}</span>
        </div>
        <strong v-else>{{
          regularNote
            ? view.label || "阵容"
            : inConfiguration
              ? "配置"
              : hasLineup
                ? "我方阵容"
                : "阵容"
        }}</strong>
        <el-button
          v-if="!showMember || candidate"
          size="small"
          class="flow-action"
          @click="emit('openEditor')"
        >
          {{ teamAction }}
        </el-button>
      </div>
      <GameEquipment
        v-if="showMember"
        ref="gear"
        :candidate="candidate"
        :configuration="inConfiguration"
        @select="editor.locateConfig"
        :project="project"
        :view="view"
        :target="local"
        :save="save"
      >
        <template #actions="{ edit }">
          <div class="related-actions">
            <el-button class="flow-action" size="small" @click="edit">
              {{ slot ? "御魂配置" : "技能配置" }}
            </el-button>
            <el-button
              class="flow-action"
              size="small"
              @click="emit('openEditor')"
              >{{ teamAction }}</el-button
            >
          </div>
        </template>
      </GameEquipment>
      <GameConfigBrowser
        v-if="inConfiguration"
        :rows="editor.configRows.value"
        :active="editor.activeConfig.value?.key"
        @select="editor.locateConfig"
        @edit="editConfig"
      />
      <template v-if="!inConfiguration && !showMember">
        <label v-if="target.field === 'condition'" class="writing"
          >适用条件
          <input
            name="condition"
            :value="view.condition"
            maxlength="1000"
            @change="changeText('condition', $event)"
            @keydown.enter="commitText"
          />
        </label>
        <label v-if="target.field === 'label'" class="writing"
          >阵容名称
          <input
            name="label"
            :value="view.label"
            maxlength="1000"
            @change="changeText('label', $event)"
            @keydown.enter="commitText"
          />
        </label>
        <label class="writing">
          {{ view.kind === "regular" ? "阵容说明" : "文字说明" }}
          <textarea
            name="operations"
            :rows="regularNote ? 5 : 3"
            :placeholder="
              view.kind === 'regular'
                ? '补充操作顺序或注意事项'
                : '补充翻牌思路、操作顺序或注意事项'
            "
            :value="view.operations"
            @change="changeText('operations', $event)"
            @blur="changeText('operations', $event)"
            @keydown.ctrl.enter="commitText"
            @keydown.meta.enter="commitText"
          />
        </label>
        <small v-if="view.lines.length > 1" class="muted">{{
          view.kind === "text"
            ? "适用条件和文字说明由本局所有阵容共用。"
            : "适用条件和文字说明只修改当前阵容。"
        }}</small>
      </template>
    </template>
  </div>
</template>
<style scoped>
.game-inspector {
  --draft-ink: var(--fc-ink, var(--el-text-color-primary));
  --draft-muted: var(--fc-muted, #606c7d);
  --draft-bg: var(--fc-bg, #f5f7fa);
  --draft-surface: var(--fc-surface, #fff);
  --draft-line: var(--fc-border, #dfe5ee);
  --draft-accent: var(--fc-accent, var(--el-color-primary));
  --draft-selected: var(--fc-tint, var(--el-color-primary-light-9));
  --draft-danger: var(--fc-danger, #b64444);
  --draft-danger-soft: var(--fc-danger-soft, #fff0ef);
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 12px;
  align-content: start;
  padding: 12px 14px 18px;
  min-height: 0;
  flex: 1;
  overflow: auto;
  scrollbar-width: thin;
  overscroll-behavior: contain;
  color: var(--draft-ink);
  font-size: var(--flow-text, 13px);
}
.game-inspector.embedded {
  padding: 0;
  overflow: visible;
  gap: 8px;
}
.related-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
.related-actions .el-button {
  margin: 0;
}
.editor-heading {
  display: flex;
  align-items: center;
  gap: 7px;
  justify-content: space-between;
}
.hand-title {
  display: flex;
  align-items: center;
  gap: 9px;
  --draft-portrait-size: 34px;
}
.hand-title span:not(.draft-portrait) {
  color: var(--draft-muted);
  font-size: 12px;
}
.editor-heading strong {
  overflow-wrap: anywhere;
  font-size: var(--flow-heading, 14px);
}
input,
textarea {
  min-width: 0;
  box-sizing: border-box;
  color: inherit;
  font: inherit;
  line-height: 1.5;
  background: var(--draft-surface);
  border: 1px solid var(--draft-line);
  border-radius: var(--flow-radius, 6px);
  padding: 6px 8px;
  width: 100%;
  font-weight: 400;
}
input:focus,
textarea:focus {
  outline: 1px solid var(--draft-accent);
}
.writing {
  display: grid;
  gap: 5px;
  font-weight: 600;
}
.writing textarea {
  resize: vertical;
  line-height: 1.65;
}
.muted {
  color: var(--draft-muted);
  line-height: 1.6;
  margin: 0;
  font-size: var(--flow-small, 12px);
}
</style>
