<script setup lang="ts">
import { computed } from "vue";
import GuideDraftChoices from "./GuideDraftChoices.vue";
import { guideHeroKey } from "@/utils/guideLab/draft";
import type {
  GuideOnmyoji,
  guideEditorAssets,
} from "@/utils/guideLab/draftEditor";

const props = defineProps<{
  assets: ReturnType<typeof guideEditorAssets>;
  taken: Set<string>;
  fixedMaster?: boolean;
}>();
const master = defineModel<GuideOnmyoji>({ required: true });
const masterChoice = computed({
  get: () => (master.value.name ? [master.value.name] : []),
  set: (choices: string[]) => {
    const next = choices[0] ?? "";
    if (guideHeroKey(next) !== guideHeroKey(master.value.name)) {
      master.value.skills = [];
      master.value.when = "";
    }
    master.value.name = next;
  },
});
const masters = computed(() =>
  props.assets.masters.filter(
    (item) => !props.taken.has(guideHeroKey(item.name)),
  ),
);
const skills = computed(() =>
  props.assets.skills.filter(
    (skill) =>
      guideHeroKey(skill.onmyojiName ?? "") === guideHeroKey(master.value.name),
  ),
);
</script>

<template>
  <section class="draft-card master-config">
    <div v-if="!fixedMaster" class="draft-field">
      <strong>阴阳师</strong>
      <GuideDraftChoices
        selection-only
        v-model="masterChoice"
        label="技能所属阴阳师"
        :options="masters"
        :limit="1"
        empty-label="选择阴阳师"
      />
    </div>
    <div class="draft-field">
      <strong>携带技能</strong>
      <GuideDraftChoices
        selection-only
        v-model="master.skills"
        label="携带技能"
        :options="skills"
        empty-label="添加技能"
      />
    </div>
  </section>
</template>

<style scoped>
.master-config div.draft-field {
  max-width: 320px;
}
</style>
