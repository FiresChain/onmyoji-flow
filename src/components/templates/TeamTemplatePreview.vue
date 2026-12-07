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
let lf: LogicFlow | null = null;
let observer: ResizeObserver | null = null;
const syncSelection = () => {
  if (!lf || !props.selectedNodeId) return;
  lf.selectElementById(props.selectedNodeId);
};
const render = async () => {
  await nextTick();
  if (!lf) return;
  try {
    error.value = "";
    const graph = cloneTemplateValue(props.graph);
    graph.nodes.forEach((node) => {
      node.properties = normalizePropertiesWithStyle(node.properties);
      node.width = node.properties.style.width;
      node.height = node.properties.style.height;
    });
    lf.render({
      nodes: graph.nodes.map((node) => ({
        ...node,
        x: node.x ?? 0,
        y: node.y ?? 0,
      })),
      edges: graph.edges,
    });
    graph.nodes.forEach((node) => {
      const model = lf!.getNodeModelById(node.id) as any;
      if (!model) return;
      model.width = node.width;
      model.height = node.height;
      model.visible =
        node.type !== "dynamic-group" &&
        node.properties.meta?.visible !== false;
      model.setZIndex?.(node.zIndex ?? 1);
    });
    await nextTick();
    lf?.fitView(28, 28);
    syncSelection();
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : "模板预览失败";
  }
};
onMounted(() => {
  if (!host.value) return;
  lf = new LogicFlow({
    container: host.value,
    grid: false,
    isSilentMode: true,
    keyboard: { enabled: false },
    plugins: resolveFlowPlugins("render-only"),
    stopScrollGraph: true,
  });
  registerFlowNodes(lf);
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
watch(() => props.graph, render, { deep: true });
watch(() => props.selectedNodeId, syncSelection);
onBeforeUnmount(() => {
  observer?.disconnect();
  destroyLogicFlowInstance(scope);
  lf = null;
});
</script>

<template>
  <div class="template-preview" aria-label="阵容模板预览">
    <div ref="host" class="template-preview-canvas"></div>
    <el-alert v-if="error" :title="error" type="error" :closable="false" />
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
</style>
