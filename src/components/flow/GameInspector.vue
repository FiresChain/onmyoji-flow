<script setup lang="ts">
import { computed } from "vue";
import type { GameWorkspace } from "@/components/composables/useGameWorkspace";
import type { GameTarget } from "@/types/gameWorkspace";
import { guideEditorAssets } from "@/utils/guideLab/draftEditor";
import GuideDraftPortrait from "@/components/guideLab/GuideDraftPortrait.vue";
import GameEquipment from "./GameEquipment.vue";

const props = defineProps<{ editor: GameWorkspace }>();
const emit = defineEmits<{ openEditor: [] }>();
const { project, target, view, inConfiguration, save } = props.editor;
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
const showMember = computed(
  () => !!current.value && (regularEquipment.value || inConfiguration.value),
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
</script>
<template>
  <div v-if="view && target && local" class="game-inspector embedded">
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
        v-if="!showMember"
        size="small"
        class="flow-action"
        @click="emit('openEditor')"
      >
        {{ teamAction }}
      </el-button>
    </div>
    <GameEquipment
      v-if="showMember"
      :configuration="inConfiguration"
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
</style>
