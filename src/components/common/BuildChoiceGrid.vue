<script setup lang="ts">
import { resolveAssetUrl } from "@/utils/assetUrl";
import type { BuildChoice } from "@/utils/buildChoices";
defineProps<{
  items: (BuildChoice & {
    variant?: number;
    status?: "当前" | "本手已选";
  })[];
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
      :disabled="build.status === '本手已选'"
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
      </span>
      <strong class="build-name"
        >{{ build.name }}<span v-if="build.variant"> {{ build.variant }}</span>
        <small v-if="build.status">{{ build.status }}</small>
      </strong>
      <span v-if="build.summary" class="build-summary">{{
        build.summary
      }}</span>
      <span
        v-if="build.suits?.length"
        class="build-suits"
        :class="{ 'build-suits-badge': build.suits.length === 1 }"
        aria-hidden="true"
      >
        <span
          v-for="({ suit, pair, separator }, index) in build.suits"
          :key="index"
          class="build-suit-item"
        >
          <span v-if="separator" class="build-suit-separator">{{
            separator
          }}</span>
          <span class="build-suit-stack" :class="{ 'build-suit-paired': pair }">
            <template
              v-for="icon in pair ? [pair, suit] : [suit]"
              :key="
                (icon === suit ? 'suit:' : 'pair:') + (icon.avatar ?? icon.name)
              "
            >
              <img
                v-if="icon.avatar"
                class="build-suit"
                crossorigin="anonymous"
                :src="String(resolveAssetUrl(icon.avatar))"
                :title="icon.name"
                alt=""
                loading="lazy"
                @load="
                  ($event.currentTarget as HTMLImageElement).classList.add(
                    'loaded',
                  )
                "
                @error="
                  ($event.currentTarget as HTMLImageElement).hidden = true
                "
              />
              <span
                v-else
                class="build-suit build-suit-unknown"
                :title="icon.name"
                >?</span
              >
            </template>
          </span>
        </span>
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
  --build-portrait-size: 48px;
  --build-suit-size: 23px;
  display: grid;
  grid-template:
    "portrait name"
    "portrait suits"
    "portrait summary" / auto minmax(0, 1fr);
  column-gap: 12px;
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
.build-card:disabled {
  cursor: not-allowed;
  opacity: 0.58;
}
.build-name small {
  margin-left: 6px;
  color: var(--el-text-color-secondary);
  font-weight: normal;
}
.build-card[aria-pressed="true"] small {
  color: var(--el-color-primary);
}
.build-card:enabled:hover,
.build-card[aria-pressed="true"],
.build-card:focus-visible {
  border-color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
}
.build-portrait {
  grid-area: portrait;
  position: relative;
  width: var(--build-portrait-size);
  height: var(--build-portrait-size);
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
.build-hero {
  position: absolute;
  border-radius: 50%;
  object-fit: cover;
  inset: 0;
  width: 100%;
  height: 100%;
}
.build-suits {
  grid-area: suits;
  min-width: 0;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 3px;
}
.build-suits:not(.build-suits-badge) {
  margin-top: 3px;
}
.build-suits-badge {
  grid-area: portrait;
  place-self: center;
  transform: translate(
      calc(var(--build-portrait-size) / 2 + 4px),
      calc(var(--build-portrait-size) / 2 + 3px)
    )
    translate(-50%, -50%);
}
.build-suit-item {
  display: flex;
  align-items: center;
  gap: 3px;
}
.build-suit-separator {
  color: var(--el-text-color-secondary);
  font-size: 13px;
  font-weight: 600;
}
.build-suit-stack {
  position: relative;
  width: var(--build-suit-size);
  height: var(--build-suit-size);
}
.build-suit-paired {
  width: calc(var(--build-suit-size) * 1.8);
}
img.build-suit:not(.loaded) {
  opacity: 0;
}
.build-suit {
  position: absolute;
  box-sizing: border-box;
  top: 0;
  left: 0;
  width: var(--build-suit-size);
  height: var(--build-suit-size);
  border-radius: 50%;
  object-fit: cover;
  background: var(--el-bg-color);
  border: 2px solid var(--el-bg-color);
}
.build-suit-paired .build-suit:first-child {
  inset: auto 0 0 auto;
}
.build-suit-unknown {
  display: grid;
  place-items: center;
  font-size: 11px;
  background: var(--el-fill-color-light);
}
.build-name,
.build-summary {
  overflow-wrap: anywhere;
}
.build-name {
  grid-area: name;
  font-size: 14px;
}
.build-summary {
  grid-area: summary;
  margin-top: 3px;
  color: var(--el-color-primary);
  font-size: 13px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
</style>
