<script setup lang="ts">
import { ref } from "vue";
import type { DojoBuildChoice } from "@/utils/buildChoices";
import type { TeamEntryDraft } from "@/utils/teamEntryEdit";
import TeamEntryFields from "./TeamEntryFields.vue";

defineProps<{
  draft: TeamEntryDraft;
  builds: DojoBuildChoice[];
  masters: string[];
}>();
const open = ref(false);
const slot = ref<number | null>();
function onToggle(event: Event) {
  open.value = (event.currentTarget as HTMLDetailsElement).open;
}
</script>

<template>
  <details class="equipment" @toggle="onToggle">
    <summary>本队御魂与技能</summary>
    <template v-if="open">
      <TeamEntryFields
        :draft="draft"
        :builds="builds"
        role="battle"
        dojo
        hide-metadata
        :initial-slot="slot"
        @select="slot = $event"
      />
      <template v-if="slot === 0">
        <section
          v-for="(name, index) in masters.slice(1)"
          :key="index + ':' + name"
        >
          <strong>{{ name }}</strong>
          <TeamEntryFields
            :draft="draft"
            role="battle"
            dojo
            fixed-slot
            :initial-slot="0"
            :master-index="index + 1"
          />
        </section>
      </template>
    </template>
  </details>
</template>

<style scoped>
.equipment {
  min-width: 0;
}
summary {
  cursor: pointer;
  color: var(--draft-muted);
  font-size: 13px;
}
details[open] summary,
strong {
  margin-bottom: 12px;
}
strong {
  display: block;
  margin-top: 14px;
}
</style>
