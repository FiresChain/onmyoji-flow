<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { resolveAssetUrl } from "@/utils/assetUrl";
import { guideEditorPortrait } from "@/utils/guideLab/draftEditor";
import type { DraftOption } from "@/utils/guideLab/draftEditor";

const props = defineProps<{
  name: string;
  options: DraftOption[];
  avatar?: string;
}>();
const url = computed(() => {
  const path = props.avatar || guideEditorPortrait(props.name, props.options);
  return path ? (resolveAssetUrl(path) as string) : "";
});
const loaded = ref(false);
watch(url, () => (loaded.value = false));
</script>

<template>
  <span class="draft-portrait" aria-hidden="true">
    <img
      v-if="url"
      :key="url"
      :class="{ loaded }"
      crossorigin="anonymous"
      :src="url"
      alt=""
      loading="lazy"
      draggable="false"
      @load="loaded = true"
    />
    <span v-if="!loaded">{{ name.slice(0, 1) || "?" }}</span>
  </span>
</template>

<style scoped>
.draft-portrait {
  display: inline-grid;
  place-items: center;
  flex: none;
  inline-size: var(--draft-portrait-size, 28px);
  aspect-ratio: 1;
  overflow: hidden;
  border-radius: 50%;
  color: var(--draft-accent);
  background: var(--draft-selected);
  font-weight: 650;
}
.draft-portrait > * {
  grid-area: 1/1;
}
img:not(.loaded) {
  opacity: 0;
}
img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
</style>
