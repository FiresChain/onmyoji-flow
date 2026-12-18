<script setup lang="ts">
import { resolveAssetUrl } from "@/utils/assetUrl";
import type { BuildChoice } from "@/utils/buildChoices";
defineProps<{
  items: BuildChoice[];
  currentBuild?: string;
  showPosition?: boolean;
  editable?: boolean;
}>();
const emit = defineEmits<{ pick: [key: string]; edit: [key: string] }>();
function pick(event: MouseEvent, key: string, editable?: boolean) {
  if (
    editable &&
    (event.detail === 0 || (event as PointerEvent).pointerType === "touch")
  )
    emit("edit", key);
  else emit("pick", key);
}
</script>
<template>
  <div class="build-grid">
    <button
      v-for="build in items"
      :key="build.key"
      type="button"
      class="build-card"
      :aria-pressed="currentBuild === build.key"
      :aria-haspopup="editable ? 'dialog' : undefined"
      :title="editable ? '双击编辑' : undefined"
      @click="pick($event, build.key, editable)"
      @dblclick="editable && emit('edit', build.key)"
    >
      <span class="build-portrait" aria-hidden="true">
        {{ build.name[0] }}
        <span
          v-if="showPosition && build.position"
          class="build-position"
          :title="'展示顺序 ' + build.position"
          >{{ build.position }}</span
        >
        <img
          v-if="build.avatar"
          class="build-hero"
          crossorigin="anonymous"
          :src="String(resolveAssetUrl(build.avatar))"
          alt=""
          loading="lazy"
          @error="($event.currentTarget as HTMLImageElement).hidden = true"
        />
        <img
          v-if="build.suitAvatar"
          class="build-suit"
          crossorigin="anonymous"
          @load="
            ($event.currentTarget as HTMLImageElement).classList.add('loaded')
          "
          :src="String(resolveAssetUrl(build.suitAvatar))"
          alt=""
          loading="lazy"
          @error="($event.currentTarget as HTMLImageElement).hidden = true"
        />
      </span>
      <span class="build-copy">
        <strong>{{ build.name }}</strong>
        <span v-if="build.summary" class="build-summary">{{
          build.summary
        }}</span>
      </span>
    </button>
  </div>
</template>
<style scoped>
.build-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 215px), 1fr));
  gap: 10px;
  max-height: min(540px, 56dvh);
  overflow: auto;
  overscroll-behavior: contain;
  padding: 3px;
}
.build-card {
  display: flex;
  gap: 12px;
  align-items: center;
  text-align: left;
  padding: 12px;
  min-width: 0;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color);
  border-radius: 9px;
  font: inherit;
  color: var(--el-text-color-primary);
  cursor: pointer;
}
.build-card:hover,
.build-card[aria-pressed="true"],
.build-card:focus-visible {
  border-color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
}
.build-portrait {
  position: relative;
  width: 48px;
  height: 48px;
  flex: none;
  border-radius: 50%;
  background: var(--el-fill-color-light);
  display: grid;
  place-items: center;
}
.build-position {
  position: absolute;
  inset: -3px auto auto -4px;
  z-index: 1;
  min-width: 18px;
  padding-inline: 3px;
  border-radius: 10px;
  text-align: center;
  font-size: 11px;
  font-weight: 600;
  line-height: 16px;
  background: var(--el-fill-color-light);
  border: 1px solid var(--el-border-color);
  color: var(--el-text-color-regular);
}
.build-portrait img {
  position: absolute;
  border-radius: 50%;
  object-fit: cover;
}
.build-hero {
  inset: 0;
  width: 100%;
  height: 100%;
}
.build-suit:not(.loaded) {
  opacity: 0;
}
.build-suit {
  width: 23px;
  height: 23px;
  bottom: -3px;
  right: -4px;
  background: var(--el-bg-color);
  border: 2px solid var(--el-bg-color);
}
.build-copy {
  display: grid;
  min-width: 0;
  gap: 3px;
  overflow-wrap: anywhere;
}
.build-copy strong {
  font-size: 14px;
}
.build-summary {
  color: var(--el-color-primary);
  font-size: 13px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
</style>
