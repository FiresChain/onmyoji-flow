<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
} from "vue";

const props = defineProps<{ src: string; alt: string; fitPage: boolean }>();

type ZoomMode = "width" | "page" | "actual" | "custom";

const PADDING = 12;
const MIN_SCALE = 0.001;
const MAX_SCALE = 4;
const viewport = ref<HTMLDivElement | null>(null);
const image = ref<HTMLImageElement | null>(null);
const viewportSize = ref({ width: 0, height: 0 });
const imageSize = ref<{ width: number; height: number }>();
const zoomMode = ref<ZoomMode>(props.fitPage ? "page" : "width");
const customScale = ref(1);
let observer: ResizeObserver | undefined;

const scale = computed(() => {
  if (zoomMode.value === "custom") return customScale.value;
  if (zoomMode.value === "actual" || !imageSize.value) return 1;

  const { width, height } = viewportSize.value;
  const fitWidth = Math.max(1, width - PADDING * 2) / imageSize.value.width;
  const fitHeight = Math.max(1, height - PADDING * 2) / imageSize.value.height;
  return Math.min(1, fitWidth, zoomMode.value === "page" ? fitHeight : 1);
});
const percent = computed(() => Math.round(scale.value * 1000) / 10);
const imageWidth = computed(() =>
  imageSize.value ? `${imageSize.value.width * scale.value}px` : undefined,
);

function measureViewport() {
  if (!viewport.value) return;
  const { clientWidth, clientHeight } = viewport.value;
  viewportSize.value = { width: clientWidth, height: clientHeight };
}

function loadImage(event: Event) {
  const target = event.currentTarget as HTMLImageElement;
  if (target !== image.value || !target.naturalWidth || !target.naturalHeight)
    return;
  measureViewport();
  imageSize.value = {
    width: target.naturalWidth,
    height: target.naturalHeight,
  };
}

async function setZoom(mode: ZoomMode, requestedScale = scale.value) {
  const panel = viewport.value;
  const picture = image.value;
  if (!panel || !picture || !imageSize.value) return;

  const bounds = panel.getBoundingClientRect();
  const before = picture.getBoundingClientRect();
  // Keep the point under the viewport center stationary as the image resizes.
  const centerX = bounds.left + panel.clientLeft + panel.clientWidth / 2;
  const centerY = bounds.top + panel.clientTop + panel.clientHeight / 2;

  zoomMode.value = mode;
  customScale.value = Math.min(MAX_SCALE, Math.max(MIN_SCALE, requestedScale));
  await nextTick();
  if (picture !== image.value || !before.width || !before.height) return;

  const after = picture.getBoundingClientRect();
  const x = (centerX - before.left) / before.width;
  const y = (centerY - before.top) / before.height;
  panel.scrollLeft +=
    after.left +
    after.width * x -
    bounds.left -
    panel.clientLeft -
    panel.clientWidth / 2;
  panel.scrollTop +=
    after.top +
    after.height * y -
    bounds.top -
    panel.clientTop -
    panel.clientHeight / 2;
}

watch(
  () => props.fitPage,
  (fitPage) => {
    zoomMode.value = fitPage ? "page" : "width";
  },
);
watch(
  () => props.src,
  () => (imageSize.value = undefined),
);
watch(
  [() => props.src, () => props.fitPage],
  () => {
    if (!viewport.value) return;
    viewport.value.scrollLeft = 0;
    viewport.value.scrollTop = 0;
  },
  { flush: "post" },
);

onMounted(() => {
  measureViewport();
  if (viewport.value && typeof ResizeObserver !== "undefined") {
    observer = new ResizeObserver(measureViewport);
    observer.observe(viewport.value);
  }
});

onBeforeUnmount(() => observer?.disconnect());
</script>

<template>
  <div class="snapshot-viewport">
    <div class="snapshot-toolbar">
      <slot name="toolbar" />
      <div class="snapshot-zoom" role="group" aria-label="预览缩放">
        <div class="zoom-step">
          <el-button
            size="small"
            aria-label="缩小"
            :disabled="!imageSize || scale <= MIN_SCALE"
            @click="setZoom('custom', scale / 1.25)"
          >
            −
          </el-button>
          <output aria-label="缩放比例">{{
            imageSize ? `${percent}%` : "—"
          }}</output>
          <el-button
            size="small"
            aria-label="放大"
            :disabled="!imageSize || scale >= MAX_SCALE"
            @click="setZoom('custom', scale * 1.25)"
          >
            +
          </el-button>
        </div>
        <el-button
          size="small"
          :disabled="!imageSize"
          :aria-pressed="zoomMode === 'width'"
          @click="setZoom('width')"
        >
          适应宽度
        </el-button>
        <el-button
          size="small"
          :disabled="!imageSize"
          :aria-pressed="zoomMode === 'page'"
          @click="setZoom('page')"
        >
          适应窗口
        </el-button>
        <el-button
          size="small"
          :disabled="!imageSize"
          :aria-pressed="zoomMode === 'actual'"
          @click="setZoom('actual')"
        >
          原尺寸
        </el-button>
      </div>
    </div>
    <div
      ref="viewport"
      class="snapshot-scroll"
      role="region"
      aria-label="导出图像，可滚动预览"
      tabindex="0"
    >
      <div class="snapshot-image-area" :style="{ padding: `${PADDING}px` }">
        <img
          v-if="src"
          :key="src"
          ref="image"
          :src="src"
          :alt="alt"
          :style="{ width: imageWidth }"
          draggable="false"
          @load="loadImage"
        />
      </div>
    </div>
  </div>
</template>

<style scoped>
.snapshot-viewport {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  gap: 8px;
}

.snapshot-toolbar,
.snapshot-zoom,
.zoom-step {
  display: flex;
  align-items: center;
  gap: 6px;
}

.snapshot-toolbar,
.snapshot-zoom {
  flex-wrap: wrap;
}

.snapshot-zoom {
  justify-content: flex-end;
  margin-inline-start: auto;
  max-width: 100%;
}

.snapshot-zoom .el-button {
  margin-inline-start: 0;
}

.snapshot-zoom .el-button[aria-pressed="true"]:not(:disabled) {
  color: var(--el-color-primary);
  border-color: var(--el-color-primary-light-5);
  background: var(--el-color-primary-light-9);
}

.zoom-step output {
  min-width: 6ch;
  color: var(--el-text-color-regular);
  font-variant-numeric: tabular-nums;
  text-align: center;
}

.snapshot-scroll {
  flex: 1;
  min-height: 0;
  overflow: auto;
  overflow-anchor: none;
  overscroll-behavior: contain;
  scrollbar-gutter: stable;
  background: var(--el-fill-color-light, #f5f7fa);
  border-radius: 6px;
}

.snapshot-scroll:focus-visible {
  outline: 2px solid var(--el-color-primary);
  outline-offset: -2px;
}

.snapshot-image-area {
  display: flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  width: max-content;
  min-width: 100%;
  min-height: 100%;
}

.snapshot-image-area img {
  display: block;
  flex: none;
  max-width: none;
  height: auto;
}

@media (pointer: coarse) {
  .snapshot-zoom .el-button {
    min-width: 44px;
    min-height: 44px;
  }
}

@media (max-width: 480px) {
  .snapshot-zoom,
  .zoom-step {
    gap: 3px;
  }
  .snapshot-zoom {
    justify-content: center;
    margin-inline: auto;
  }
  .snapshot-zoom .el-button {
    padding-inline: 3px;
  }
  .zoom-step output {
    min-width: 5ch;
    font-size: 12px;
  }
}

@media (max-width: 340px) {
  .zoom-step {
    flex-basis: 100%;
    justify-content: center;
  }
}
</style>
