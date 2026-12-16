<script setup lang="ts">
import { rememberCanvasSettings } from "@/ts/useCanvasSettings";
import { createCanvasClipboard } from "@/utils/canvasClipboard";
import Toolbar from "./components/Toolbar.vue";
import ComponentsPanel from "./components/flow/ComponentsPanel.vue";
import {
  computed,
  nextTick,
  onMounted,
  onBeforeUnmount,
  ref,
  watch,
} from "vue";
import {
  pastedTeamInputs,
  readTeamCodeClipboard,
} from "@/utils/teamCodeClipboard";
import {
  FolderOpened,
  Grid,
  CopyDocument,
  DocumentCopy,
  Setting,
} from "@element-plus/icons-vue";
import { useWorkspaceSidebar } from "@/components/composables/useWorkspaceSidebar";
import { useDojoWorkspace } from "@/components/composables/useDojoWorkspace";
import { useTeamPasteChoices } from "@/components/composables/useTeamPasteChoices";
import TeamWorkspaceTree from "@/components/flow/TeamWorkspaceTree.vue";
import DojoPresetPanel from "@/components/flow/DojoPresetPanel.vue";
import TeamImportMask from "@/components/flow/TeamImportMask.vue";
import TeamPasteDialog from "@/components/flow/TeamPasteDialog.vue";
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
const panel = ref<"properties" | null>(null);
const inspectField = (nodeId: string) => {
  closePanels();
  editor.value?.inspectNode(nodeId);
};
const shelves = [
  { key: "teams", label: "阵容", icon: FolderOpened },
  { key: "components", label: "组件", icon: Grid },
  { key: "layers", label: "图层", icon: CopyDocument },
] as const;
const sidebar = useWorkspaceSidebar();
const {
  drawer,
  shelf,
  presets,
  sidebarOpen,
  width: sidebarWidth,
  dragging,
  split,
  splitting,
} = sidebar;
const pasteChoices = useTeamPasteChoices();
let initializingWorkspace = true;
function closePanels() {
  panel.value = null;
  sidebar.closeDrawer();
}
watch(drawer, () => {
  panel.value = null;
});

const {
  roots,
  project,
  selected,
  busy,
  progress,
  failures,
  summary,
  layers,
  readLayers,
  create,
  activate,
  transfer,
  modeSwitchDisabledReason,
  switchMode,
  deleteRoot,
  applyTemplate,
  importSources,
  pasteInputs,
  pasteNew,
  move,
  rename,
  remove,
  role,
  cancel,
  configure,
} = useDojoWorkspace({
  store: filesStore,
  scope: logicFlowScope,
  pasteChoices,
  showTree: () => {
    if (!initializingWorkspace && shelf.value) sidebar.selectShelf("teams");
  },
  focusCanvas: closePanels,
});
watch(
  sidebarOpen,
  (open) => {
    if (!open) pasteNew.value = false;
    editor.value?.resizeCanvas();
  },
  { flush: "post" },
);
function showShelf(key: (typeof shelves)[number]["key"]) {
  pasteNew.value = false;
  panel.value = null;
  sidebar.toggleShelf(key);
  if (shelf.value === "layers") {
    filesStore.updateTab();
    readLayers();
  }
}
function showPresets() {
  panel.value = null;
  sidebar.togglePresets();
}
function locateLayer(id: string) {
  const lf = getLogicFlowInstance(logicFlowScope);
  const layer = lf?.getNodeModelById(id);
  if (!lf || !layer) return;
  const owner =
    layer.properties?.meta?.dojoEntryId ?? layer.properties?.meta?.teamCardId;
  if (owner) selected.value = owner;
  lf.clearSelectElements();
  lf.selectElementById(id, false, false);
  lf.focusOn(id);
  inspectField(id);
}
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
    if (targetName) void deleteRoot(targetName);
  } else if (action === "add") {
    create(false);
  }
};

async function pasteFromButton() {
  const id = filesStore.activeFileId;
  if (!id || busy.value) return;
  try {
    const content = await readTeamCodeClipboard();
    if (id === filesStore.activeFileId)
      await pasteInputs(
        id,
        undefined,
        typeof content === "string" ? [content] : content,
      );
  } catch {
    showMessage(
      "warning",
      "未能读取剪贴板，请检查浏览器权限，或直接粘贴图片。",
    );
  }
}

const canvasClipboard = createCanvasClipboard();
function onCanvasCopy(event: ClipboardEvent) {
  const lf = getLogicFlowInstance(logicFlowScope);
  if (
    !lf ||
    event.defaultPrevented ||
    !event.clipboardData ||
    (event.target instanceof Element &&
      event.target.closest(
        "input,textarea,select,[contenteditable],[role=dialog]",
      )) ||
    !window.getSelection()?.isCollapsed
  )
    return;
  if (canvasClipboard.copy(lf, event.clipboardData)) event.preventDefault();
}
function onWorkspacePaste(event: ClipboardEvent) {
  if (
    event.defaultPrevented ||
    !event.clipboardData ||
    busy.value ||
    !filesStore.activeFileId
  )
    return;
  if (
    event.target instanceof Element &&
    event.target.closest(
      "input,textarea,select,[contenteditable],[role=dialog],[role=alertdialog]",
    )
  )
    return;
  if (
    Array.from(document.querySelectorAll(".el-overlay, dialog[open]")).some(
      (el) => el.getClientRects().length,
    )
  )
    return;
  const lf = getLogicFlowInstance(logicFlowScope);
  if (lf?.graphModel.textEditElement) return;
  if (lf && pasteNew.value) {
    const copied = canvasClipboard.forNewCanvas(event.clipboardData);
    if (copied) {
      event.preventDefault();
      const id = filesStore.addGraphTab(copied);
      void nextTick(() => {
        if (filesStore.activeFileId !== id) return;
        lf.fitView?.(56, 32);
        filesStore.updateTab(id);
        closePanels();
      });
      return;
    }
  }
  if (lf && canvasClipboard.paste(lf, event.clipboardData)) {
    event.preventDefault();
    filesStore.updateTab();
    readLayers();
    return;
  }
  const inputs = pastedTeamInputs(event.clipboardData);
  if (!inputs.length) return;
  event.preventDefault();
  void pasteInputs(filesStore.activeFileId, undefined, inputs);
}

onMounted(() => {
  rememberCanvasSettings(logicFlowScope);
  // 初始化自动保存功能
  filesStore.initializeWithPrompt();
  if (!filesStore.visibleFiles.length) create(false);
  initializingWorkspace = false;
  filesStore.setupAutoSave();
  // LogicFlow cancels these keydowns even when its own clipboard is empty.
  // Only the standalone editor takes over via native copy and paste events.
  getLogicFlowInstance(logicFlowScope)?.keyboard.off([
    "cmd+c",
    "ctrl+c",
    "cmd+v",
    "ctrl+v",
  ]);
  document.addEventListener("paste", onWorkspacePaste);
});
onBeforeUnmount(() => document.removeEventListener("paste", onWorkspacePaste));

const tabOpened = new WeakSet<object>();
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
      // A desktop guide can start entirely outside the phone viewport.
      if (drawer.value && !tabOpened.has(tab)) {
        const paper = graph.nodes.find(
          (n: { id?: string; properties?: { meta?: { visible?: boolean } } }) =>
            n.id?.startsWith("linkedPaper_") &&
            n.properties?.meta?.visible !== false,
        );
        const width = lf.graphModel.width;
        const pageWidth = paper?.properties?.style?.width;
        if (
          paper &&
          width > 0 &&
          pageWidth * lf.getTransform().SCALE_X > width
        ) {
          lf.zoom(Math.max(0.2, (width - 24) / pageWidth));
          const tr = lf.getTransform();
          const top = paper.y - paper.properties.style.height / 2;
          lf.translate(
            Math.round(width / 2 - paper.x * tr.SCALE_X) - tr.TRANSLATE_X,
            Math.round(58 - top * tr.SCALE_Y) - tr.TRANSLATE_Y,
          );
        }
      }
      tabOpened.add(tab);
    } catch (error) {
      console.warn("渲染画布数据失败:", error);
      showMessage("error", "画布渲染失败，请检查文件内容");
    }
  },
  { flush: "post" },
);
</script>

<template>
  <div
    class="container onmyoji-flow-app"
    :inert="busy || undefined"
    :aria-busy="busy"
  >
    <!-- 工具栏 -->
    <Toolbar ref="toolbar" @use-template="applyTemplate" />
    <!-- 侧边栏和工作区 -->
    <div class="main-content" :class="panel" @keydown.esc="closePanels">
      <nav class="flow-rail" aria-label="侧栏">
        <button
          v-for="item in shelves"
          :key="item.key"
          type="button"
          :aria-pressed="shelf === item.key"
          :aria-expanded="shelf === item.key"
          aria-controls="flow-tools"
          @click="showShelf(item.key)"
          :title="item.label"
        >
          <el-icon :size="19"><component :is="item.icon" /></el-icon
          >{{ item.label }}
        </button>
        <button
          v-if="drawer"
          type="button"
          :disabled="busy"
          title="粘贴阵容码或图片"
          @click="pasteFromButton"
        >
          <el-icon :size="19"><DocumentCopy /></el-icon>粘贴
        </button>
        <button
          type="button"
          class="preset-button"
          title="出图预设"
          aria-label="出图预设"
          aria-controls="flow-presets"
          :aria-pressed="presets"
          :aria-expanded="presets"
          @click="showPresets"
        >
          <el-icon :size="21"><Setting /></el-icon>
        </button>
      </nav>
      <button
        v-if="drawer && sidebarOpen"
        type="button"
        class="shelf-scrim"
        aria-label="收起侧栏"
        @click="sidebar.closeDrawer"
      ></button>
      <aside
        id="flow-sidebar"
        class="flow-left"
        v-show="sidebarOpen"
        :class="{ 'is-resizing': dragging, 'is-splitting': splitting }"
        :style="{ width: sidebarWidth + 'px', '--tools-share': split }"
      >
        <div id="flow-tools" v-show="shelf" class="shelf-content">
          <div class="source-panel" v-show="shelf === 'teams'">
            <TeamWorkspaceTree
              :roots="roots"
              v-model:paste-new="pasteNew"
              :mode-switch-disabled-reason="modeSwitchDisabledReason"
              :active-id="filesStore.activeFileId"
              :selected-entry-id="selected"
              :busy="busy"
              @activate="activate"
              @transfer="transfer"
              @create="create"
              @rename="rename"
              @move="move"
              @role="role"
              @import="importSources"
              @paste-inputs="pasteInputs"
              @open="toolbar?.openWorkspaceFile()"
              @switch-mode="switchMode"
              @delete-root="deleteRoot"
              @remove="remove"
            />
            <details v-if="failures.length" class="workspace-errors">
              <summary>{{ failures.length }} 张未导入</summary>
              <div v-for="(m, i) in failures" :key="i">{{ m }}</div>
            </details>
          </div>
          <ComponentsPanel
            managed-width
            v-show="shelf === 'components'"
            :preview-team-template="toolbar?.previewTeamTemplate"
            @located="inspectField"
          />
          <section class="workspace-layers" v-if="shelf === 'layers'">
            <header>
              画布图层
              <button
                @click="
                  filesStore.updateTab();
                  readLayers();
                "
              >
                刷新
              </button>
            </header>
            <p v-if="!layers.length">画布为空</p>
            <button
              v-for="node in layers"
              :key="node.id"
              @click="locateLayer(node.id)"
            >
              <el-icon><CopyDocument /></el-icon>{{ node.label
              }}<small v-if="node.manual">手动</small>
            </button>
          </section>
        </div>
        <div
          v-show="shelf && presets"
          class="split-sash"
          role="separator"
          tabindex="0"
          aria-label="工具区高度"
          aria-orientation="horizontal"
          aria-controls="flow-tools"
          :aria-valuemin="sidebar.minSplit"
          :aria-valuemax="sidebar.maxSplit"
          :aria-valuenow="split"
          title="拖动调整上下比例，双击恢复默认"
          @pointerdown.prevent="sidebar.beginSplit"
          @pointermove="sidebar.moveSplit"
          @pointerup="sidebar.finishSplit"
          @pointercancel="sidebar.finishSplit"
          @lostpointercapture="sidebar.finishSplit"
          @keydown="sidebar.keyboardSplit"
          @dblclick="sidebar.resetSplit"
        />
        <div
          id="flow-presets"
          v-show="presets"
          class="preset-scroll"
          :key="filesStore.activeFileId"
        >
          <DojoPresetPanel
            :project="project"
            :result="summary"
            :paste-choices="pasteChoices"
            :has-legacy-cards="
              roots
                .find((root) => root.id === filesStore.activeFileId)
                ?.entries.some((e) => !e.managed)
            "
            :disabled="busy || !filesStore.activeFileId"
            @change="configure"
          />
        </div>
        <div
          v-if="!drawer"
          class="sidebar-sash"
          role="separator"
          tabindex="0"
          aria-label="侧栏宽度"
          aria-orientation="vertical"
          aria-controls="flow-sidebar"
          :aria-valuemin="sidebar.minWidth"
          :aria-valuemax="sidebar.limit.value"
          :aria-valuenow="sidebarWidth"
          title="拖动调整宽度，双击恢复默认"
          @pointerdown.prevent="sidebar.begin"
          @pointermove="sidebar.move"
          @pointerup="sidebar.finish"
          @pointercancel="sidebar.finish"
          @lostpointercapture="sidebar.finish"
          @keydown="sidebar.keyboard"
          @dblclick="sidebar.reset"
        />
      </aside>
      <!-- 工作区 -->
      <div class="workspace" @pointerdown.capture="pasteNew = false">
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
        <div id="main-container" @copy="onCanvasCopy">
          <FlowEditor
            canvas-settings-in-toolbar
            :preview-team-template="toolbar?.previewTeamTemplate"
            ref="editor"
            height="100%"
            :enable-label="false"
          />
          <div v-if="!drawer || !sidebarOpen" class="panel-switches">
            <el-button
              size="small"
              :aria-pressed="panel === 'properties'"
              :type="panel === 'properties' ? 'primary' : 'default'"
              @click="panel = panel === 'properties' ? null : 'properties'"
              >{{ t("flow.property.title") }}</el-button
            >
          </div>
        </div>
      </div>
    </div>
    <DialogManager />
  </div>
  <TeamImportMask
    v-if="busy && !pasteChoices.prompt.value"
    :progress="progress"
    @cancel="cancel"
  />
  <TeamPasteDialog :choices="pasteChoices" />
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
  height: 100dvh;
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
  container-type: inline-size;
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
  overflow: hidden;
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
  .main-content:not(.properties) :deep(.property-panel) {
    display: none;
  }
  .main-content :deep(.property-panel) {
    position: absolute;
    z-index: 102;
    bottom: 32px;
    max-width: 85vw;
    box-shadow: 0 4px 14px #1c31421f;
    right: 0;
    top: 0;
    height: auto !important;
  }
  .demo-tabs :deep(.el-tabs__item) {
    padding-inline: 12px !important;
  }
}

@media (max-width: 719px) {
  .main-content .flow-left {
    position: absolute;
    z-index: 102;
    box-shadow: 0 4px 14px #1c31421f;
    left: 49px;
    top: 48px;
    bottom: 0;
    max-width: calc(100vw - 60px);
  }
  .flow-left :deep(.components-panel) {
    max-width: 100%;
  }
  .source-panel,
  .workspace-layers {
    max-width: calc(100vw - 60px);
  }
}

.flow-rail {
  background: var(--el-bg-color-page);
  display: flex;
  flex-direction: column;
  gap: 6px;
  flex: 0 0 48px;
  border-right: 1px solid var(--el-border-color);
  align-items: center;
  padding-top: 9px;
}
.flow-rail button {
  border: none;
  font: inherit;
  font-size: var(--flow-small);
  color: var(--el-text-color-secondary);
  background: transparent;
  width: 41px;
  height: 52px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 5px;
  border-radius: 6px;
  cursor: pointer;
}
.flow-rail .preset-button {
  margin-top: auto;
  margin-bottom: 6px;
  height: 41px;
  flex-shrink: 0;
}
.flow-rail button:hover,
.flow-rail button[aria-pressed="true"] {
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
}
.flow-left {
  position: relative;
  display: flex;
  flex-direction: column;
  min-height: 0;
  flex: none;
  background: var(--el-bg-color);
  border-right: 1px solid var(--el-border-color);
}
.source-panel,
.workspace-layers {
  width: 100%;
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
}
.shelf-content {
  flex: var(--tools-share) 1 0;
  min-height: 0;
  overflow: hidden;
}
.shelf-content :deep(.components-panel) {
  box-sizing: border-box;
  min-width: 0;
  max-width: 100%;
}
.preset-scroll {
  overflow: auto;
  min-height: 0;
  flex: calc(100 - var(--tools-share)) 1 0;
  scrollbar-gutter: stable;
}
.shelf-scrim {
  position: absolute;
  inset: 48px 0 0 49px;
  background: #26344e24;
  border: 0;
  z-index: 101;
}
.sidebar-sash {
  position: absolute;
  top: 0;
  bottom: 0;
  right: -4px;
  width: 8px;
  cursor: col-resize;
  touch-action: none;
  z-index: 5;
}
.sidebar-sash::after {
  content: "";
  position: absolute;
  inset: 0 3px;
}
.sidebar-sash:hover::after,
.sidebar-sash:focus-visible::after,
.is-resizing .sidebar-sash::after {
  background: var(--el-color-primary);
}
.split-sash {
  position: relative;
  flex: 0 0 10px;
  box-sizing: border-box;
  border-block: 1px solid var(--el-border-color-lighter);
  background: var(--el-fill-color-light);
  cursor: row-resize;
  touch-action: none;
}
.split-sash::after {
  content: "";
  position: absolute;
  top: 50%;
  left: 50%;
  width: 28px;
  height: 2px;
  border-radius: 2px;
  background: var(--el-text-color-placeholder);
  transform: translate(-50%, -50%);
}
.split-sash:hover::after,
.split-sash:focus-visible::after,
.is-splitting .split-sash::after {
  background: var(--el-color-primary);
}
.is-resizing,
.is-splitting {
  user-select: none;
}
.workspace-errors {
  padding: 6px 12px;
  font-size: 12px;
  max-height: 80px;
  overflow: auto;
  color: var(--el-color-warning-dark-2);
}
.workspace-errors summary {
  cursor: pointer;
}
.workspace-layers {
  padding: 0 8px 10px;
  box-sizing: border-box;
  overflow: auto;
  gap: 2px;
}
.workspace-layers header {
  position: sticky;
  top: 0;
  z-index: 1;
  background: var(--el-bg-color);
  min-height: var(--flow-panel-head);
  padding: 0 12px;
  margin: 0 -8px 4px;
  border-bottom: 1px solid var(--el-border-color);
  font-size: var(--flow-heading);
  font-weight: 600;
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.workspace-layers button {
  font: inherit;
  font-size: 13px;
  padding: 7px;
  display: flex;
  align-items: center;
  gap: 8px;
  background: none;
  border: none;
  cursor: pointer;
  color: var(--el-text-color-regular);
  text-align: left;
  border-radius: 5px;
}
.workspace-layers button:hover {
  color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
}
.workspace-layers p {
  margin: 12px auto;
  color: var(--el-text-color-secondary);
}
.workspace-layers small {
  font-size: var(--flow-small);
  margin-left: auto;
  color: var(--el-text-color-secondary);
}

.demo-tabs :deep(.el-tabs__header) {
  height: var(--flow-panel-head);
  box-sizing: border-box;
  margin: 0;
  border-bottom: 1px solid var(--el-border-color);
  --el-tabs-header-height: var(--flow-panel-head);
}
.demo-tabs :deep(.el-tabs__nav) {
  border: none;
  border-radius: 0;
}
.demo-tabs :deep(.el-tabs__item) {
  font-size: var(--flow-text);
  font-weight: 500;
  color: var(--el-text-color-secondary);
  border-left: 0;
  border-right: 1px solid var(--el-border-color);
  max-width: 240px;
  padding-inline: 16px;
}
.demo-tabs :deep(.el-tabs__item.is-active) {
  color: var(--el-color-primary);
  box-shadow: inset 0 2px var(--el-color-primary);
  background: var(--el-bg-color);
  font-weight: 600;
}
.demo-tabs :deep(.el-tabs__item:hover) {
  color: var(--el-color-primary);
}
.demo-tabs :deep(.el-tabs__new-tab) {
  display: grid;
  place-content: center;
  margin: 6px 8px 0;
  width: 26px;
  height: 26px;
  border: 0;
  border-radius: var(--flow-radius);
  color: var(--el-text-color-secondary);
}
.demo-tabs :deep(.el-tabs__new-tab:hover) {
  color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
}
</style>
