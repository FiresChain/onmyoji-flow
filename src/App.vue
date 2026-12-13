<script setup lang="ts">
import Toolbar from "./components/Toolbar.vue";
import ComponentsPanel from "./components/flow/ComponentsPanel.vue";
import { computed, onMounted, ref, watch } from "vue";
import { useFilesStore } from "@/ts/useStore";
import FlowEditor from "./components/flow/FlowEditor.vue";
import DialogManager from "./components/DialogManager.vue";
import {
  createLogicFlowScope,
  getLogicFlowInstance,
  provideLogicFlowScope,
} from "@/ts/useLogicFlow";
import { migrateGraphData } from "@/utils/nodeMigration";
import { restoreCanvasTransform } from "@/components/composables/useToolbarCanvasRefresh";
import { useSafeI18n } from "@/ts/useSafeI18n";
import { useGlobalMessage } from "@/ts/useGlobalMessage";

const logicFlowScope = provideLogicFlowScope(createLogicFlowScope());
const filesStore = useFilesStore();
filesStore.bindLogicFlowScope(logicFlowScope);
const { showMessage } = useGlobalMessage();
const { t } = useSafeI18n();
const toolbar = ref<InstanceType<typeof Toolbar>>();
const editor = ref<InstanceType<typeof FlowEditor>>();
const panel = ref<"components" | "properties" | null>(null);
const inspectField = (nodeId: string) => {
  panel.value = null;
  editor.value?.inspectNode(nodeId);
};
const togglePanel = (side: "components" | "properties") => {
  panel.value = panel.value === side ? null : side;
};
const activeFileModel = computed({
  get: () => filesStore.activeFileId,
  set: (value: string) => filesStore.setActiveFile(value),
});

const normalizeGraphData = (data: any) => {
  if (
    data &&
    Array.isArray((data as any).nodes) &&
    Array.isArray((data as any).edges)
  ) {
    // 应用数据迁移
    const {
      graphData: migratedData,
      migratedCount,
      migrations,
    } = migrateGraphData(data);

    // 如果有迁移，显示提示信息
    if (migratedCount > 0) {
      console.log(`[数据迁移] 迁移了 ${migratedCount} 个节点:`, migrations);
      showMessage("info", `已自动升级 ${migratedCount} 个节点到新版本`);
    }

    // 清理节点数据，移除可能导致 Label 插件出错的空 _label 数组
    const cleanedData = {
      ...migratedData,
      nodes: migratedData.nodes.map((node: any) => {
        const cleanedNode = { ...node };
        if (
          cleanedNode.properties &&
          Array.isArray(cleanedNode.properties._label) &&
          cleanedNode.properties._label.length === 0
        ) {
          delete cleanedNode.properties._label;
        }
        return cleanedNode;
      }),
    };
    return cleanedData;
  }
  return { nodes: [], edges: [] };
};

const handleTabsEdit = (
  targetName: string | undefined,
  action: "remove" | "add",
) => {
  if (action === "remove") {
    filesStore.removeTab(targetName);
  } else if (action === "add") {
    filesStore.addTab();
  }
};

onMounted(() => {
  // 初始化自动保存功能
  filesStore.initializeWithPrompt();
  filesStore.setupAutoSave();
});

// Import may replace both the file list and active ID in one tick. Render
// only once, after the tabs have switched, without writing into the old tab.
watch(
  [() => filesStore.activeFileId, () => filesStore.fileList],
  ([id]) => {
    panel.value = null;
    const lf = getLogicFlowInstance(logicFlowScope);
    const tab = filesStore.getTab(id);
    if (!lf || !tab?.graphRawData) return;
    try {
      const graph = normalizeGraphData(tab.graphRawData);
      lf.render(graph);
      for (const node of graph.nodes) {
        if (node.zIndex !== undefined)
          lf.getNodeModelById(node.id)?.setZIndex(node.zIndex);
      }
      restoreCanvasTransform(lf, tab.transform);
    } catch (error) {
      console.warn("渲染画布数据失败:", error);
      showMessage("error", "画布渲染失败，请检查文件内容");
    }
  },
  { flush: "post" },
);
</script>

<template>
  <div class="container onmyoji-flow-app">
    <!-- 工具栏 -->
    <Toolbar ref="toolbar" title="onmyoji-flow" username="示例用户" />
    <!-- 侧边栏和工作区 -->
    <div class="main-content" :class="panel" @keydown.esc="panel = null">
      <!-- 侧边栏 -->
      <ComponentsPanel
        :preview-team-template="toolbar?.previewTeamTemplate"
        @located="inspectField"
      />
      <!-- 工作区 -->
      <div class="workspace">
        <el-tabs
          v-model="activeFileModel"
          type="card"
          class="demo-tabs"
          editable
          @edit="handleTabsEdit"
        >
          <el-tab-pane
            v-for="(file, index) in filesStore.visibleFiles"
            :key="`${file.id}-${filesStore.activeFileId}`"
            :label="file.label"
            :name="file.id"
          />
        </el-tabs>
        <div id="main-container">
          <FlowEditor
            :preview-team-template="toolbar?.previewTeamTemplate"
            ref="editor"
            height="100%"
            :enable-label="false"
          />
          <div class="panel-switches">
            <el-button
              size="small"
              :aria-pressed="panel === 'components'"
              :type="panel === 'components' ? 'primary' : 'default'"
              @click="togglePanel('components')"
              >{{ t("flow.components.title") }}</el-button
            >
            <el-button
              size="small"
              :aria-pressed="panel === 'properties'"
              :type="panel === 'properties' ? 'primary' : 'default'"
              @click="togglePanel('properties')"
              >{{ t("flow.property.title") }}</el-button
            >
          </div>
        </div>
      </div>
    </div>
    <DialogManager />
  </div>
</template>

<style scoped>
:global(html),
:global(body),
:global(#app) {
  margin: 0;
  padding: 0;
  height: 100%;
  overflow: hidden;
}

.container {
  display: flex;
  flex-direction: column;
  height: 100vh;
  overflow: hidden;
}

.toolbar {
  height: 48px; /* 与 toolbarHeight 一致 */
  flex-shrink: 0; /* 防止 Toolbar 被压缩 */
  background-color: #fff; /* 添加背景色以便观察 */
  z-index: 1; /* 确保 Toolbar 在上层 */
}

.main-content {
  position: relative;
  z-index: 0;
  display: flex;
  flex: 1;
  min-height: 0;
  overflow: hidden;
  padding-top: 48px; /* toolbar 为 fixed，需要预留顶部空间 */
  box-sizing: border-box;
}

.sidebar {
  width: 230px; /* 侧边栏宽度 */
  background-color: #f0f0f0; /* 背景色 */
  flex-shrink: 0; /* 防止侧边栏被压缩 */
  overflow-y: auto; /* 允许侧边栏内容滚动 */
}

.workspace {
  flex: 1;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

#main-container {
  position: relative;
  flex: 1;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
}

.main-content :deep(.components-panel) {
  height: 100%;
  min-height: 0;
  margin-bottom: 0;
  overflow-y: auto;
}

.main-content :deep(.property-panel) {
  height: 100% !important;
  min-height: 0;
  overflow-y: auto;
}
.panel-switches {
  display: none;
}
@media (max-width: 1120px) {
  .panel-switches {
    display: flex;
    position: absolute;
    z-index: 105;
    bottom: 4px;
    right: 8px;
  }
  .panel-switches :deep(.el-button + .el-button) {
    margin-left: 6px;
  }
  .main-content:not(.components) :deep(.components-panel),
  .main-content:not(.properties) :deep(.property-panel) {
    display: none;
  }
  .main-content :deep(.components-panel),
  .main-content :deep(.property-panel) {
    position: absolute;
    z-index: 102;
    bottom: 32px;
    max-width: 85vw;
    box-shadow: 0 4px 14px #1c31421f;
  }
  .main-content :deep(.components-panel) {
    left: 0;
    top: 103px;
    height: auto;
  }
  .main-content :deep(.property-panel) {
    right: 0;
    top: 0;
    height: auto !important;
  }
  .demo-tabs :deep(.el-tabs__item) {
    padding-inline: 12px !important;
  }
}
</style>
