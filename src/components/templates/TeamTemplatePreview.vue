<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import LogicFlow, { EventType } from "@logicflow/core";
import type { GraphDocument } from "@/ts/schema";
import { normalizePropertiesWithStyle } from "@/ts/nodeStyle";
import {
  createLogicFlowScope,
  destroyLogicFlowInstance,
  provideLogicFlowScope,
  setLogicFlowInstance,
} from "@/ts/useLogicFlow";
import { registerFlowNodes, resolveFlowPlugins } from "@/flowRuntime";
import { cloneTemplateValue } from "@/utils/teamTemplate";

const props = defineProps<{
  graph: GraphDocument;
  selectedNodeId?: string;
}>();
const emit = defineEmits<{ select: [nodeId: string] }>();
const host = ref<HTMLDivElement | null>(null);
const error = ref("");
const scope = provideLogicFlowScope(createLogicFlowScope());
const detailScope = createLogicFlowScope();
const detailDialog = ref<HTMLDialogElement | null>(null);
const detailTrigger = ref<HTMLButtonElement | null>(null);
const detailViewport = ref<HTMLElement | null>(null);
const detailHost = ref<HTMLDivElement | null>(null);
const detailError = ref("");
const detailOpen = ref(false);
const detailMode = ref<"width" | "fit" | "custom">("width");
const detailScale = ref(1);
const DETAIL_PADDING = 28;
const MIN_SCALE = 0.001;
const MAX_SCALE = 4;
let lf: LogicFlow | null = null;
let detail: LogicFlow | null = null;
let observer: ResizeObserver | null = null;
let detailObserver: ResizeObserver | null = null;
let detailBounds: ReturnType<typeof visibleBounds>;

function createPreview(container: HTMLDivElement, scrollable = false) {
  const instance = new LogicFlow({
    container,
    grid: false,
    isSilentMode: true,
    keyboard: { enabled: false },
    plugins: resolveFlowPlugins("render-only"),
    stopScrollGraph: true,
    ...(scrollable ? { stopZoomGraph: true, stopMoveGraph: true } : {}),
  });
  // A long card in a phone-sized preview may need less than LogicFlow's
  // default 20% minimum to fit.
  instance.setZoomMiniSize?.(scrollable ? MIN_SCALE : 0.025);
  if (scrollable) instance.setZoomMaxSize?.(MAX_SCALE);
  registerFlowNodes(instance);
  return instance;
}

function renderGraph(instance: LogicFlow) {
  const graph = cloneTemplateValue(props.graph);
  graph.nodes.forEach((node) => {
    node.properties = normalizePropertiesWithStyle(node.properties);
    node.width = node.properties.style.width;
    node.height = node.properties.style.height;
  });
  instance.render({
    nodes: graph.nodes.map((node) => ({
      ...node,
      x: node.x ?? 0,
      y: node.y ?? 0,
    })),
    edges: graph.edges,
  });
  graph.nodes.forEach((node) => {
    const model = instance.getNodeModelById(node.id);
    if (!model) return;
    model.width = node.width;
    model.height = node.height;
    model.visible =
      node.type !== "dynamic-group" && node.properties.meta?.visible !== false;
    model.setZIndex?.(node.zIndex ?? 1);
  });
  return graph;
}

function visibleBounds(graph: GraphDocument) {
  let left = Infinity;
  let right = -Infinity;
  let top = Infinity;
  let bottom = -Infinity;
  for (const node of graph.nodes) {
    if (
      node.type === "dynamic-group" ||
      node.properties.meta?.visible === false
    )
      continue;
    const x = node.x ?? 0;
    const y = node.y ?? 0;
    const stroke = Math.max(0, node.properties.style.strokeWidth || 0);
    const halfWidth = (node.width ?? 0) / 2 + stroke;
    const halfHeight = (node.height ?? 0) / 2 + stroke;
    left = Math.min(left, x - halfWidth);
    right = Math.max(right, x + halfWidth);
    top = Math.min(top, y - halfHeight);
    bottom = Math.max(bottom, y + halfHeight);
  }
  if (!Number.isFinite(left)) return;
  return {
    width: Math.max(1, right - left),
    height: Math.max(1, bottom - top),
    x: (left + right) / 2,
    y: (top + bottom) / 2,
  };
}

const syncSelection = () => {
  if (!lf) return;
  if (!props.selectedNodeId) lf.clearSelectElements?.();
  else lf.selectElementById(props.selectedNodeId);
};
const render = async () => {
  await nextTick();
  if (!lf) return;
  try {
    error.value = "";
    renderGraph(lf);
    await nextTick();
    lf?.fitView(28, 28);
    syncSelection();
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : "模板预览失败";
  }
};

function layoutDetail(requestedScale = detailScale.value, resetScroll = false) {
  const viewport = detailViewport.value;
  const canvas = detailHost.value;
  if (!detail || !detailBounds || !viewport || !canvas) return;
  const { clientWidth, clientHeight } = viewport;
  if (!clientWidth || !clientHeight) return;
  const { width, height, x, y } = detailBounds;
  const widthScale = Math.max(1, clientWidth - DETAIL_PADDING) / width;
  const heightScale = Math.max(1, clientHeight - DETAIL_PADDING) / height;
  const nextScale = Math.max(
    MIN_SCALE,
    Math.min(
      MAX_SCALE,
      detailMode.value === "fit"
        ? Math.min(widthScale, heightScale)
        : detailMode.value === "width"
          ? widthScale
          : requestedScale,
    ),
  );
  const centerX = viewport.scrollLeft + (clientWidth - canvas.clientWidth) / 2;
  const centerY = viewport.scrollTop + (clientHeight - canvas.clientHeight) / 2;
  const ratio = nextScale / detailScale.value;
  const nextWidth = Math.max(
    clientWidth,
    Math.ceil(width * nextScale + DETAIL_PADDING),
  );
  const nextHeight = Math.max(
    clientHeight,
    Math.ceil(height * nextScale + DETAIL_PADDING),
  );
  canvas.style.width = `${nextWidth}px`;
  canvas.style.height = `${nextHeight}px`;
  detail.resize(nextWidth, nextHeight);
  detail.zoom(nextScale);
  detail.focusOn({ x, y });
  detailScale.value = nextScale;
  viewport.scrollLeft = resetScroll
    ? 0
    : centerX * ratio + (nextWidth - clientWidth) / 2;
  viewport.scrollTop = resetScroll
    ? 0
    : centerY * ratio + (nextHeight - clientHeight) / 2;
}

function renderDetail(resetScroll = false) {
  if (!detail) return;
  try {
    detailError.value = "";
    detailBounds = visibleBounds(renderGraph(detail));
    layoutDetail(detailScale.value, resetScroll);
  } catch (cause) {
    detailError.value = cause instanceof Error ? cause.message : "大图预览失败";
  }
}

async function openDetail() {
  if (detailOpen.value) return;
  detailOpen.value = true;
  detailMode.value = "width";
  detailScale.value = 1;
  detailError.value = "";
  await nextTick();
  if (!detailDialog.value || !detailHost.value || !detailViewport.value) return;
  detailDialog.value.showModal();
  try {
    detail = createPreview(detailHost.value, true);
    setLogicFlowInstance(detail, detailScope);
    renderDetail(true);
    detailObserver = new ResizeObserver(() => layoutDetail());
    detailObserver.observe(detailViewport.value);
  } catch (cause) {
    detailError.value = cause instanceof Error ? cause.message : "大图预览失败";
  }
}

function releaseDetail() {
  detailObserver?.disconnect();
  detailObserver = null;
  destroyLogicFlowInstance(detailScope);
  detail = null;
  detailBounds = undefined;
}

function handleDetailClosed() {
  if (detailDialog.value?.open || !detailOpen.value) return;
  releaseDetail();
  detailOpen.value = false;
  detailTrigger.value?.focus({ preventScroll: true });
}

function closeDetail() {
  detailDialog.value?.close();
  handleDetailClosed();
}

function setDetailMode(mode: "width" | "fit") {
  detailMode.value = mode;
  layoutDetail(detailScale.value, true);
}

function zoomDetail(factor: number) {
  detailMode.value = "custom";
  layoutDetail(detailScale.value * factor);
}

onMounted(() => {
  if (!host.value) return;
  lf = createPreview(host.value);
  setLogicFlowInstance(lf, scope);
  lf.on(EventType.NODE_CLICK, ({ data }) => {
    if (data?.id) emit("select", data.id);
  });
  render();
  observer = new ResizeObserver(() => {
    if (host.value && lf) {
      lf.resize(host.value.clientWidth, host.value.clientHeight);
      lf.fitView(28, 28);
    }
  });
  observer.observe(host.value);
});
watch(
  () => props.graph,
  () => {
    render();
    renderDetail();
  },
  { deep: true },
);
watch(() => props.selectedNodeId, syncSelection);
onBeforeUnmount(() => {
  observer?.disconnect();
  if (detailDialog.value?.open) detailDialog.value.close();
  releaseDetail();
  destroyLogicFlowInstance(scope);
  lf = null;
});
</script>

<template>
  <div class="template-preview" aria-label="阵容模板预览">
    <div v-if="graph.nodes.length" class="preview-actions">
      <button
        class="flow-action"
        ref="detailTrigger"
        type="button"
        @click="openDetail"
      >
        放大查看
      </button>
    </div>
    <div ref="host" class="template-preview-canvas"></div>
    <el-alert v-if="error" :title="error" type="error" :closable="false" />
    <dialog
      ref="detailDialog"
      class="template-preview-detail"
      aria-label="阵容模板大图预览"
      @cancel.prevent.stop="closeDetail"
      @keydown.esc.prevent.stop="closeDetail"
      @close="handleDetailClosed"
    >
      <template v-if="detailOpen">
        <div class="detail-toolbar">
          <strong>阵容预览</strong>
          <div class="detail-controls" role="group" aria-label="预览缩放">
            <button
              type="button"
              :aria-pressed="detailMode === 'fit'"
              @click="setDetailMode('fit')"
            >
              适应整图
            </button>
            <button
              type="button"
              :aria-pressed="detailMode === 'width'"
              @click="setDetailMode('width')"
            >
              适合宽度
            </button>
            <button
              type="button"
              aria-label="缩小"
              :disabled="detailScale <= MIN_SCALE"
              @click="zoomDetail(0.8)"
            >
              −
            </button>
            <output aria-label="缩放比例"
              >{{ Math.round(detailScale * 100) }}%</output
            >
            <button
              type="button"
              aria-label="放大"
              :disabled="detailScale >= MAX_SCALE"
              @click="zoomDetail(1.25)"
            >
              +
            </button>
          </div>
          <button type="button" autofocus @click="closeDetail">关闭</button>
        </div>
        <div
          ref="detailViewport"
          class="detail-viewport"
          role="region"
          aria-label="预览画布，可滚动查看"
          tabindex="0"
        >
          <div ref="detailHost" class="detail-canvas"></div>
        </div>
        <el-alert
          v-if="detailError"
          :title="detailError"
          type="error"
          :closable="false"
        />
      </template>
    </dialog>
  </div>
</template>

<style scoped>
.template-preview {
  position: relative;
  border: 1px solid #e4e7ed;
  border-radius: 8px;
  overflow: hidden;
  background: #fff;
}
.template-preview-canvas {
  height: 300px;
  width: 100%;
}
.preview-actions {
  display: flex;
  justify-content: flex-end;
  padding: 6px 8px 0;
}
.preview-actions button,
.detail-toolbar button {
  box-sizing: border-box;
  min-height: 32px;
  padding: 4px 9px;
  border: 1px solid var(--el-border-color, #dcdfe6);
  border-radius: 4px;
  background: var(--el-fill-color-blank, #fff);
  color: var(--el-text-color-primary, #303133);
  font: inherit;
  font-size: 13px;
  white-space: nowrap;
  cursor: pointer;
}
.detail-toolbar button[aria-pressed="true"] {
  border-color: var(--el-color-primary-light-5, #a0cfff);
  background: var(--el-color-primary-light-9, #ecf5ff);
  color: var(--el-color-primary, #409eff);
}
.detail-toolbar button:disabled {
  opacity: 0.5;
  cursor: default;
}
.template-preview-detail {
  position: fixed;
  inset: 0;
  box-sizing: border-box;
  width: min(1180px, calc(100vw - 28px));
  max-width: none;
  height: min(900px, calc(100vh - 28px));
  height: min(900px, calc(100dvh - 28px));
  max-height: none;
  margin: auto;
  padding: 0;
  overflow: hidden;
  border: 1px solid var(--el-border-color, #dcdfe6);
  border-radius: 12px;
  background: var(--el-fill-color-blank, #fff);
  color: var(--el-text-color-primary, #303133);
}
.template-preview-detail[open] {
  display: grid;
  grid-template-rows: auto minmax(0, 1fr) auto;
}
.template-preview-detail::backdrop {
  background: rgb(15 23 42 / 50%);
}
.detail-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  padding: 8px 12px;
  border-bottom: 1px solid var(--el-border-color, #dcdfe6);
}
.detail-controls {
  display: flex;
  align-items: center;
  gap: 6px;
}
.detail-controls output {
  min-width: 4ch;
  color: var(--el-text-color-regular, #606266);
  font: inherit;
  font-size: 13px;
  text-align: center;
}
.detail-viewport {
  position: relative;
  overflow: auto;
  overscroll-behavior: contain;
  scrollbar-gutter: stable;
}
.detail-canvas {
  width: 100%;
  height: 100%;
  pointer-events: none;
}
@media (max-width: 640px) {
  .template-preview-detail {
    width: calc(100vw - 12px);
    height: calc(100vh - 12px);
    height: calc(100dvh - 12px);
  }
  .detail-controls {
    order: 1;
    flex-basis: 100%;
  }
  .preview-actions button,
  .detail-toolbar button {
    min-height: 44px;
  }
  .detail-controls button[aria-label] {
    min-width: 44px;
  }
}
</style>
