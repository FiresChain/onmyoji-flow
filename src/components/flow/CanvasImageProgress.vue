<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from "vue";

const props = defineProps<{ host: HTMLElement | null }>();
const total = ref(0);
const loaded = ref(0);
const failed = ref(0);
let frame = 0;
let observer: MutationObserver | undefined;
let host: HTMLElement | null;

function images() {
  return Array.from(
    host?.querySelectorAll<HTMLImageElement>(
      "img[src],img[data-loading-src]",
    ) ?? [],
  ).filter(
    (image) =>
      image.dataset.loadingSrc || (image.src && !image.src.startsWith("data:")),
  );
}

function measure() {
  frame = 0;
  // A portrait can appear many times. Count each network resource once.
  const resources = new Map<string, HTMLImageElement>();
  for (const image of images())
    resources.set(image.dataset.loadingSrc || image.src, image);
  let ready = 0,
    errors = 0;
  for (const image of resources.values()) {
    if (image.dataset.loadingSrc || !image.complete) continue;
    if (image.naturalWidth) ready++;
    else errors++;
  }
  loaded.value = ready;
  failed.value = errors;
  total.value = resources.size;
}
function schedule() {
  if (!frame) frame = requestAnimationFrame(measure);
}
function retry() {
  for (const image of images()) {
    if (image.complete && !image.naturalWidth) image.src = image.src;
  }
  schedule();
}
onMounted(() => {
  host = props.host;
  if (!host) return;
  observer = new MutationObserver((records) => {
    if (
      records.some(
        (r) =>
          r.type === "attributes" ||
          [...r.addedNodes, ...r.removedNodes].some(
            (node) =>
              node instanceof Element &&
              (node.matches("img") || node.querySelector("img")),
          ),
      )
    )
      schedule();
  });
  observer.observe(host, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ["src", "data-loading-src"],
  });
  host.addEventListener("load", schedule, true);
  host.addEventListener("error", schedule, true);
  schedule();
});
onBeforeUnmount(() => {
  observer?.disconnect();
  host?.removeEventListener("load", schedule, true);
  host?.removeEventListener("error", schedule, true);
  cancelAnimationFrame(frame);
});
</script>
<template>
  <div v-if="total > loaded" class="image-progress" role="status">
    <template v-if="total > loaded + failed">
      画布图片 {{ loaded }} / {{ total }}
      <progress
        :max="total"
        :value="loaded"
        aria-label="画布图片加载进度"
      ></progress>
    </template>
    <template v-else>
      {{ failed }} 张图片加载失败
      <button type="button" @click="retry">重试</button>
    </template>
  </div>
</template>
<style scoped>
.image-progress {
  position: absolute;
  inset-inline-start: var(--canvas-inset);
  inset-block-end: var(--canvas-inset);
  z-index: 10;
  padding: 6px 10px;
  font:
    12px/1.5 system-ui,
    sans-serif;
  font-variant-numeric: tabular-nums;
  border: 1px solid var(--el-border-color-lighter);
  background: var(--el-bg-color-overlay);
  color: var(--el-text-color-regular);
  border-radius: 6px;
  animation: show-progress 0.22s step-end;
}
@keyframes show-progress {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}
progress {
  display: block;
  height: 5px;
  width: 100%;
  accent-color: var(--el-color-primary);
}
button {
  background: none;
  border: 0;
  cursor: pointer;
  color: var(--el-color-primary);
  font: inherit;
}
</style>
