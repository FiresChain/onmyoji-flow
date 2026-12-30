<script setup lang="ts">
import { computed } from "vue";
import type { GameWorkspace } from "@/components/composables/useGameWorkspace";
import GuideDraftChoices from "@/components/guideLab/GuideDraftChoices.vue";
import GuideDraftPortrait from "@/components/guideLab/GuideDraftPortrait.vue";
import { getGameEquipment, referenceKey } from "@/utils/gameEquipment";
import { getGameLineup } from "@/utils/gameEdits";
import { guideEditorAssets } from "@/utils/guideLab/draftEditor";

const props = defineProps<{ editor: GameWorkspace }>();
const { picker, builds, request } = props.editor;
// The linked portrait and name use the same selector as the draft editor.
const choice = computed(() => {
  const captured = picker.value;
  if (!captured) return;
  const { previous, origin } = captured;
  const view = getGameLineup(previous, origin);
  const slot = origin.slot;
  if (!view || slot === undefined) return;
  const assets = guideEditorAssets();
  const configs = slot && view.canEditAlternatives ? builds.value : undefined;
  const picks = (view.hands[slot] ?? []).map((pick, candidate) => {
    if (pick.buildKey || !configs?.length) return pick;
    // Automatically matched equipment has no explicit reference in the draft.
    const source = getGameEquipment(
      previous,
      { ...origin, candidate },
      view,
    )?.source;
    return source ? { ...pick, buildKey: referenceKey(source) } : pick;
  });
  return {
    previous,
    origin,
    name: slot ? `第 ${slot} 手` : "阴阳师",
    options: slot ? assets.heroes : assets.masters,
    builds: configs,
    catalogOnly: view.kind !== "text",
    panel: {
      picks,
      alternatives: view.canEditAlternatives,
    },
  };
});
</script>
<template>
  <el-dialog
    v-if="
      choice &&
      choice.origin.candidate === undefined &&
      choice.panel.picks.length > 1
    "
    :model-value="true"
    class="onmyoji-flow-dialog"
    :title="`${choice.name} · 选择要更换的式神`"
    width="min(380px, calc(100vw - 32px))"
    append-to-body
    @update:model-value="!$event && (picker = undefined)"
  >
    <button
      v-for="(pick, candidate) in choice.panel.picks"
      :key="candidate"
      type="button"
      class="hand-option"
      @click="editor.openPicker({ ...choice.origin, candidate })"
    >
      <GuideDraftPortrait
        :name="pick.name"
        :avatar="pick.avatar"
        :options="choice.options"
      />
      <span
        >{{ pick.name
        }}<small v-if="pick.summary">{{ pick.summary }}</small></span
      >
      <small>{{ candidate ? "候选 " + (candidate + 1) : "首选" }}</small>
    </button>
  </el-dialog>
  <GuideDraftChoices
    v-else-if="choice"
    :label="choice.name"
    :options="choice.options"
    :builds="choice.builds"
    :catalog-only="choice.catalogOnly"
    :panel="choice.panel"
    :picker-index="choice.origin.candidate ?? 0"
    @action="
      (_, action) => choice && request(action, choice.origin, choice.previous)
    "
    @close="picker = undefined"
  />
</template>
<style scoped>
.hand-option {
  display: grid;
  grid-template-columns: auto 1fr auto;
  width: 100%;
  padding: 8px;
  align-items: center;
  gap: 10px;
  color: var(--el-text-color-primary);
  background: transparent;
  border: 0;
  border-radius: var(--flow-radius, 5px);
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.hand-option:is(:hover, :focus-visible) {
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
}
.hand-option small {
  display: block;
  font-size: var(--flow-small, 12px);
  color: var(--el-text-color-secondary);
}
</style>
