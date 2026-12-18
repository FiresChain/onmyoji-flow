<script setup lang="ts">
import DojoGuideEditor from "@/components/templates/DojoGuideEditor.vue";
import type { GuideDraft } from "@/utils/guideLab/draft";
import type { GuideDraftItem } from "@/utils/guideLab/draftEditor";
import { emptyDojo } from "@/utils/dojoProject";

defineProps<{
  draft: GuideDraft;
  original?: string;
  focusItem?: GuideDraftItem;
  editing?: boolean;
  error?: string;
  appendAvailable?: boolean;
}>();
const emit = defineEmits<{
  close: [];
  apply: [draft: GuideDraft];
  append: [draft: GuideDraft];
}>();
const project = emptyDojo();
</script>

<template>
  <DojoGuideEditor
    :project="project"
    :input-draft="draft"
    :original="original"
    :focus-item="focusItem"
    :preview="!editing"
    :append-available="appendAvailable"
    :error="error"
    @close="emit('close')"
    @apply-draft="emit('apply', $event)"
    @append-draft="emit('append', $event)"
  />
</template>
