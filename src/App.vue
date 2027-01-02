<script setup lang="ts">
import { rememberCanvasSettings } from "@/ts/useCanvasSettings";
import { EventType } from "@logicflow/core";
import { isRegularTheme } from "@/configs/originals";
import { isPvpTheme } from "@/configs/pvpThemes";
import { cloneTemplateValue } from "@/utils/teamTemplate";
import { createCanvasClipboard } from "@/utils/canvasClipboard";
import { measureSectionEvent } from "@/utils/longSectionCanvas";
import Toolbar from "./components/Toolbar.vue";
import ComponentsPanel from "./components/flow/ComponentsPanel.vue";
import {
  computed,
  provide,
  defineAsyncComponent,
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
  ArrowLeft,
  ArrowUp,
  Close,
  Link,
  Picture,
  Document,
  ArrowRight,
  Cpu,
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
import WorkspaceLayerTree from "@/components/flow/WorkspaceLayerTree.vue";
import { useGameWorkspace } from "@/components/composables/useGameWorkspace";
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
import { renderSavedGraph } from "@/utils/renderSavedGraph";
import { restoreCanvasTransform } from "@/components/composables/useToolbarCanvasRefresh";
import FormationAssetPicker from "@/components/common/FormationAssetPicker.vue";
import GameInspector from "@/components/flow/GameInspector.vue";
import GameMemberPicker from "@/components/flow/GameMemberPicker.vue";
import { describeLayerBinding } from "@/utils/layerBinding";
import type { ElementBinding } from "@/types/gameWorkspace";
import { useEditorProblems, type EditorProblem } from "@/ts/useEditorProblems";

import { getAssetDataSource } from "@/configs/assetCatalog";
import type { GuideDraft } from "@/utils/guideLab/draft";
import { createGuideProject } from "@/utils/guideLab/guideProject";
import { placeLongContent } from "@/utils/longContent";
import { buildDojoGraph } from "@/utils/dojoGraph";
import { projectFromGuide } from "@/utils/dojoProject";
import { appendGuideDraft } from "@/utils/guideLab/appendGuide";
import { useWorkspaceEditors } from "@/components/composables/useWorkspaceEditors";
import { focusImportedCards } from "@/components/composables/useToolbarImportExportCommands";
import {
  createGuideCredentials,
  guideCredentialsKey,
} from "@/utils/guideLab/credentials";
provide(guideCredentialsKey, createGuideCredentials());
const GuideAssistant = defineAsyncComponent(
  () => import("./components/guideLab/GuideAssistant.vue"),
);
const DojoGuideEditor = defineAsyncComponent(
  () => import("./components/templates/DojoGuideEditor.vue"),
);
const TeamEntryEditor = defineAsyncComponent(
  () => import("./components/templates/TeamEntryEditor.vue"),
);
const heroNames = computed(() =>
  getAssetDataSource("shikigami", "zh").map((item) => item.name),
);
const logicFlowScope = provideLogicFlowScope(createLogicFlowScope());
const filesStore = useFilesStore();
const feedback = useEditorProblems(filesStore);
const { showMessage } = feedback;
filesStore.bindLogicFlowScope(logicFlowScope, showMessage);
const toolbar = ref<InstanceType<typeof Toolbar>>();
provide(
  "flow-design-tab",
  computed(() => toolbar.value?.isDesignTab() ?? false),
);
const editor = ref<InstanceType<typeof FlowEditor>>();
const workspaceBody = ref<HTMLElement>();
const problemStatus = ref<HTMLElement>();
const floatingProperties = ref(false);
const overlayOpen = ref(false);
let propertiesObserver: ResizeObserver | undefined;
function toggleProperties() {
  if (floatingProperties.value) {
    if (overlayOpen.value) hideProperties();
    else openProperties();
    return;
  }
  propertiesCollapsed.value = !propertiesCollapsed.value;
  if (propertiesCollapsed.value) hideProperties();
}
function openProperties() {
  sidebar.closeDrawer();
  overlayOpen.value = true;
}
function hideProperties() {
  overlayOpen.value = false;
}
// Only a docked inspector changes the viewport used to centre a node.
function revealDockedProperties() {
  if (floatingProperties.value || !propertiesCollapsed.value) return false;
  propertiesCollapsed.value = false;
  return true;
}
function showInspector() {
  revealDockedProperties();
  openProperties();
}
const inspectField = (nodeId: string) => {
  revealDockedProperties();
  openProperties();
  games.focusLayer(nodeId);
};
const shelves = [
  { key: "teams", label: "阵容", icon: FolderOpened },
  { key: "components", label: "组件", icon: Grid },
  { key: "layers", label: "图层", icon: CopyDocument },
  { key: "ai", label: "AI", icon: Cpu },
] as const;
const sidebar = useWorkspaceSidebar();
const {
  drawer,
  propertiesCollapsed,
  shelf,
  presets,
  sidebarOpen,
  width: sidebarWidth,
  dragging,
  split,
  splitting,
} = sidebar;
const propertiesOpen = computed(() =>
  floatingProperties.value ? overlayOpen.value : !propertiesCollapsed.value,
);
const aiMounted = ref(shelf.value === "ai");
watch(shelf, (key) => {
  if (key === "ai") aiMounted.value = true;
  if (key === "layers" && !initializingWorkspace.value) filesStore.updateTab();
});
function openAI() {
  if (location.hash === "#ai") sidebar.selectShelf("ai");
}
function addGuide(draft: GuideDraft, theme: string, original?: string) {
  if (busy.value) throw new Error("导入中，请稍后重试");
  const first = draft.matchups[0]?.condition;
  const name =
    draft.title ||
    (draft.matchups.length === 1 &&
    first &&
    first !== "通用" &&
    first.length < 24
      ? first
      : draft.matchups.length
        ? "阵容攻略"
        : draft.builds.length
          ? "御魂配置"
          : draft.onmyoji.length
            ? "阴阳师技能"
            : "阵容攻略");
  const guide = createGuideProject({ ...draft, title: name }, theme);
  const { pendingLongContent, ...output } = workspace.content.newProject(
    projectFromGuide(guide),
  );
  const { graph } = buildDojoGraph(output);
  if (pendingLongContent)
    placeLongContent(graph, pendingLongContent, output.theme);
  const paper = graph.nodes.find((n) => n.id.startsWith("linkedPaper_long_"));
  const id = filesStore.addGraphTab(graph, name, output);
  editors.rememberOriginal(original);
  if (!drawer.value) sidebar.selectShelf("teams");
  closePanels();
  nextTick(() => {
    const lf = getLogicFlowInstance(logicFlowScope);
    if (!lf || filesStore.activeFileId !== id || !paper) return;
    focusImportedCards(lf, {
      left: 0,
      top: 0,
      right: paper.properties.style.width,
      bottom: Math.min(1400, paper.properties.style.height),
    });
    filesStore.updateTab(id);
  });
}
const pasteChoices = useTeamPasteChoices();
const emit = defineEmits<{ "workspace-ready": [] }>();
const initializingWorkspace = ref(true);
function closePanels() {
  hideProperties();
  sidebar.closeDrawer();
}

const workspace = useDojoWorkspace({
  store: filesStore,
  scope: logicFlowScope,
  pasteChoices,
  showTree: () => {
    if (!initializingWorkspace.value && shelf.value)
      sidebar.selectShelf("teams");
  },
  focusCanvas: closePanels,
});
const {
  roots,
  project,
  selected,
  busy,
  progress,
  summary,
  layers,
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
} = workspace;
function chooseTheme(id: string) {
  if (project.value.layout === "dojo") {
    if (isPvpTheme(id)) configure({ theme: id, customTemplate: undefined });
    return;
  }
  const personal = toolbar.value?.userTemplates.find((item) => item.id === id);
  if (personal && project.value.layout === "portrait")
    applyTemplate(personal, true);
  else if (isRegularTheme(id))
    configure({ theme: id, customTemplate: undefined });
}
function appendGuide(draft: GuideDraft, original?: string) {
  const previous = project.value;
  workspace.saveDojo(previous, appendGuideDraft(previous, draft));
  editors.rememberOriginal(original, true);
  if (!drawer.value) sidebar.selectShelf("teams");
  closePanels();
}

const problems = computed(() => [
  ...workspace.qrProblems.value,
  ...feedback.problems.value,
]);
function locateProblem(issue: EditorProblem) {
  if (issue.action === "backup") {
    filesStore.exportSavedWorkspace();
    return;
  }
  editor.value?.focusProblem(issue.nodeId, issue.entryId);
}
const editors = useWorkspaceEditors(workspace);
const games = useGameWorkspace(
  workspace,
  logicFlowScope,
  (id) => editor.value?.inspectNode(id),
  showInspector,
);

const { replaceMember, suitPicker } = games;
const inspectedLayer = computed(() => {
  const node = games.selectedNode.value;
  if (!node || !games.available.value || toolbar.value?.isDesignTab()) return;
  return describeLayerBinding(
    project.value,
    node,
    games.targets.value,
    games.view.value,
    games.activeConfig.value,
  );
});
const elementBinding = computed<ElementBinding | undefined>(() => {
  const layer = inspectedLayer.value;
  const node = games.selectedNode.value;
  if (!layer?.path.length || !node || layer.id !== node.id) return;
  const id = node.id;
  const binding = { id };
  if (node.type !== "assetSelector") return binding;
  if (replaceMember.value?.id === id)
    return { ...binding, assetAction: replaceMember.value };
  const linkedSuit =
    node.properties.assetLibrary === "yuhun" ||
    node.properties.selectedAsset?.library === "yuhun";
  if (!linkedSuit) return binding;
  return {
    ...binding,
    assetAction: {
      label: "选择御魂",
      pick: () => {
        if (games.layer.value === id && games.chooseSuit() === false)
          openSelectedEditor(true);
      },
    },
  };
});
function openSelectedEditor(focusMember = false) {
  const target = games.target.value,
    view = games.view.value;
  const index =
    view?.lines.findIndex((row) => row.id === target?.lineupId) ?? -1;
  void editors.open(filesStore.activeFileId, target?.entryId, {
    lineup: index >= 0 ? index : undefined,
    slot: view?.kind === "regular" && !focusMember ? null : target?.slot,
  });
}
// A desktop document may reopen zoomed past the phone's edges. Fit a wide
// selected field into the visible space without changing its actual size.
function revealOnPhone() {
  if (!drawer.value || !overlayOpen.value || !workspaceBody.value) return;
  const panel =
    workspaceBody.value.querySelector<HTMLElement>(".property-panel");
  const flow = getLogicFlowInstance(logicFlowScope);
  const model = flow?.getNodeModelById(games.layer.value);
  if (!panel || !flow || !model) return;
  const host = workspaceBody.value.getBoundingClientRect();
  const top = host.top + 56,
    bottom = panel.getBoundingClientRect().top - 16;
  if (bottom <= top) return;
  const width = host.width - 28;
  if (width <= 0) return;
  const scale = flow.getTransform().SCALE_X;
  if (games.available.value && model.width * scale > width)
    flow.zoom(width / model.width, [model.x, model.y]);
  const tr = flow.getTransform();
  const x = tr.TRANSLATE_X + tr.SCALE_X * model.x;
  const y = host.top + tr.TRANSLATE_Y + tr.SCALE_Y * model.y;
  const halfX = Math.min(tr.SCALE_X * model.width, width) / 2;
  const halfY = Math.min(tr.SCALE_Y * model.height, bottom - top) / 2;
  const dx =
    x - halfX < 10 || x + halfX > host.width - 10
      ? Math.round(host.width / 2 - x)
      : 0;
  const dy =
    y - halfY < top || y + halfY > bottom
      ? Math.round((top + bottom) / 2 - y)
      : 0;
  if (dx || dy) flow.translate(dx, dy);
}
watch(
  [drawer, overlayOpen, games.layer],
  () => {
    if (drawer.value && overlayOpen.value)
      window.requestAnimationFrame(revealOnPhone);
  },
  { flush: "post" },
);
function measurePhoneKeyboard() {
  const viewport = window.visualViewport;
  if (!viewport || !workspaceBody.value) return;
  const inset =
    drawer.value && viewport.scale === 1
      ? Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop)
      : 0;
  workspaceBody.value.style.setProperty("--phone-keyboard", inset + "px");
  if (drawer.value && overlayOpen.value) {
    window.requestAnimationFrame(() => {
      revealOnPhone();
      const field = document.activeElement;
      if (field instanceof HTMLElement && field.closest(".property-panel"))
        field.scrollIntoView({ block: "nearest" });
    });
  }
}
onMounted(() => {
  measurePhoneKeyboard();
  window.visualViewport?.addEventListener("resize", measurePhoneKeyboard);
});
onBeforeUnmount(() =>
  window.visualViewport?.removeEventListener("resize", measurePhoneKeyboard),
);
function rendered() {
  if (
    !getLogicFlowInstance(logicFlowScope)?.getNodeModelById(games.layer.value)
  )
    hideProperties();
}
const { selection: editing, error: editorError } = editors;
watch(
  [sidebarOpen, propertiesCollapsed],
  ([open]) => {
    if (!open) pasteNew.value = false;
    editor.value?.resizeCanvas();
  },
  { flush: "post" },
);
function showShelf(key: (typeof shelves)[number]["key"]) {
  pasteNew.value = false;
  if (drawer.value) hideProperties();
  sidebar.toggleShelf(key);
}
function showPresets() {
  if (drawer.value) hideProperties();
  sidebar.togglePresets();
}
async function locateSection(
  section: Parameters<typeof workspace.locateSection>[0],
  mode?: "preview",
) {
  // Expanding a section should keep the preset drawer and inspector state intact.
  if (mode === "preview") {
    const id = workspace.locateSection(section);
    if (id) games.focusLayer(id);
    return;
  }
  if (revealDockedProperties()) await nextTick();
  const id = workspace.locateSection(section);
  if (id) inspectField(id);
}
async function locateLayer(id: string) {
  if (revealDockedProperties()) await nextTick();
  const lf = getLogicFlowInstance(logicFlowScope);
  const layer = lf?.getNodeModelById(id);
  if (!lf || !layer) return;
  const owner =
    layer.properties?.meta?.dojoEntryId ?? layer.properties?.meta?.teamCardId;
  if (owner) selected.value = owner;
  inspectField(id);
  const tr = lf.getTransform();
  const x = tr.SCALE_X * layer.x + tr.TRANSLATE_X,
    y = tr.SCALE_Y * layer.y + tr.TRANSLATE_Y;
  const halfWidth = (tr.SCALE_X * layer.width) / 2,
    halfHeight = (tr.SCALE_Y * layer.height) / 2;
  if (
    x - halfWidth < 0 ||
    x + halfWidth > lf.graphModel.width ||
    y - halfHeight < 48 ||
    y + halfHeight > lf.graphModel.height
  )
    lf.focusOn(id);
  lf.graphModel.eventCenter.emit(measureSectionEvent, { id });
}
async function locateExportIssue(fileId: string, nodeId: string) {
  await activate(fileId);
  await nextTick();
  if (filesStore.activeFileId === fileId) editor.value?.focusProblem(nodeId);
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
    return;
  }
  const inputs = pastedTeamInputs(event.clipboardData);
  if (!inputs.length) return;
  event.preventDefault();
  void pasteInputs(filesStore.activeFileId, undefined, inputs);
}

onMounted(async () => {
  // Reserve 360px for the canvas next to the default 280px inspector.
  const body = workspaceBody.value;
  if (body) {
    const measure = () => {
      floatingProperties.value = drawer.value || body.clientWidth < 640;
    };
    measure();
    propertiesObserver = new ResizeObserver(measure);
    propertiesObserver.observe(body);
  }
  const lf = getLogicFlowInstance(logicFlowScope);
  // Canvas gestures select and position layers. Content is edited in the inspector.
  lf?.updateEditConfig({ textEdit: false });
  lf?.on(EventType.NODE_CLICK, showInspector);
  lf?.on(EventType.BLANK_CLICK, hideProperties);
  lf?.on(EventType.GRAPH_RENDERED, rendered);
  rememberCanvasSettings(logicFlowScope);
  // 初始化自动保存功能
  await filesStore.initializeWithPrompt();
  if (!filesStore.visibleFiles.length) create(false);
  initializingWorkspace.value = false;
  void nextTick(() => emit("workspace-ready"));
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
  openAI();
  window.addEventListener("hashchange", openAI);
});
onBeforeUnmount(() => {
  propertiesObserver?.disconnect();
  const lf = getLogicFlowInstance(logicFlowScope);
  lf?.off(EventType.NODE_CLICK, showInspector);
  lf?.off(EventType.BLANK_CLICK, hideProperties);
  lf?.off(EventType.GRAPH_RENDERED, rendered);
  document.removeEventListener("paste", onWorkspacePaste);
  window.removeEventListener("hashchange", openAI);
});

const tabOpened = new WeakSet<object>();
// Import may replace both the file list and active ID in one tick. Render
// only once, after the tabs have switched, without writing into the old tab.
watch(
  [() => filesStore.activeFileId, () => filesStore.fileList],
  ([id]) => {
    hideProperties();
    const lf = getLogicFlowInstance(logicFlowScope);
    const tab = filesStore.getTab(id);
    if (!lf || !tab?.graphRawData) return;
    try {
      // Retain the saved artwork until the author explicitly edits its layout.
      const graph = normalizeGraphData(cloneTemplateValue(tab.graphRawData));
      renderSavedGraph(lf, graph);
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
      filesStore.markCanvasRendered(id);
      workspace.history.open(tab);
    } catch (error) {
      filesStore.canvasRenderFailed();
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
    :inert="busy || initializingWorkspace || undefined"
    :aria-busy="busy || initializingWorkspace"
  >
    <!-- 工具栏 -->
    <Toolbar
      ref="toolbar"
      :content="workspace.content"
      :project="project"
      @choose-theme="chooseTheme"
      @use-template="applyTemplate"
      @content-applied="locateSection($event, 'preview')"
      @locate-export-issue="locateExportIssue"
    />
    <!-- 侧边栏和工作区 -->
    <div
      class="main-content"
      :class="{
        'properties-collapsed': !propertiesOpen,
        'properties-overlay': floatingProperties,
      }"
      @keydown.esc="closePanels"
    >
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
              @edit="editors.open"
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
          </div>
          <GuideAssistant
            v-if="aiMounted"
            v-show="shelf === 'ai'"
            :heroes="heroNames"
            :add-guide="addGuide"
            :append-guide="project.layout === 'dojo' ? appendGuide : undefined"
            @settings="toolbar?.openAISettings($event)"
            :busy="busy"
          />
          <ComponentsPanel
            managed-width
            v-show="shelf === 'components'"
            :preview-team-template="toolbar?.previewTeamTemplate"
            @located="inspectField"
          />
          <WorkspaceLayerTree
            v-show="shelf === 'layers'"
            :scope="workspace.current.value"
            :nodes="shelf === 'layers' ? layers : []"
            :project="project"
            :targets="shelf === 'layers' ? games.targets.value : undefined"
            :active="games.layer.value"
            @locate="locateLayer"
            @refresh="filesStore.updateTab()"
          />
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
            :templates="toolbar?.userTemplates"
            @content-settings="toolbar?.openContentSettings($event)"
            @use-custom="applyTemplate($event, true)"
            :project="project"
            :result="summary"
            :paste-choices="pasteChoices"
            :has-legacy-cards="
              roots
                .find((root) => root.id === filesStore.activeFileId)
                ?.entries.some((e) => !e.managed && !e.focusItem)
            "
            :disabled="busy || !filesStore.activeFileId"
            @change="configure"
            @locate-section="locateSection"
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
        <div id="main-container" ref="workspaceBody" @copy="onCanvasCopy">
          <FlowEditor
            canvas-settings-in-toolbar
            :history-controls="workspace.history.controls"
            :binding="elementBinding"
            :text-overflows="workspace.textOverflows.value"
            :problem-scope="workspace.current.value"
            :problems="problems"
            :problem-status="problemStatus"
            @open-problems="(drawer || floatingProperties) && closePanels()"
            @locate-problem="locateProblem"
            @clear-problems="feedback.clear"
            @inspect-overflow="editor?.focusProblem($event)"
            :preview-team-template="toolbar?.previewTeamTemplate"
            ref="editor"
            height="100%"
            :enable-label="false"
          >
            <template #property-toggle>
              <button
                v-if="!propertiesOpen && !drawer"
                type="button"
                class="open-inspector"
                aria-label="展开属性"
                title="展开属性"
                @click="showInspector"
              >
                <el-icon><ArrowLeft /></el-icon>
              </button>
            </template>
            <template #property-header>
              <div
                v-if="inspectedLayer && !drawer"
                class="inspected-layer"
                :title="
                  [inspectedLayer.label, inspectedLayer.value]
                    .filter(Boolean)
                    .join(' · ')
                "
              >
                <el-icon
                  ><Document
                    v-if="inspectedLayer.type === 'textNode'" /><Picture
                    v-else-if="
                      inspectedLayer.type === 'assetSelector' ||
                      inspectedLayer.type === 'imageNode'
                    " /><Grid v-else
                /></el-icon>
                <span
                  >{{ inspectedLayer.label
                  }}<template v-if="inspectedLayer.value">
                    · {{ inspectedLayer.value }}</template
                  ></span
                >
              </div>
              <button
                type="button"
                class="close-inspector"
                aria-label="收起属性"
                title="收起属性"
                @click="toggleProperties"
              >
                <el-icon><Close /></el-icon>
              </button>
            </template>
            <template v-if="inspectedLayer" #property-binding>
              <div class="layer-binding">
                <span>绑定</span>
                <button
                  v-if="inspectedLayer.path.length"
                  type="button"
                  class="binding-path"
                  aria-haspopup="dialog"
                  :title="'解除绑定 · ' + inspectedLayer.path.join(' / ')"
                  :aria-label="
                    '解除绑定 ' +
                    inspectedLayer.label +
                    '，' +
                    inspectedLayer.path.join(' / ')
                  "
                  @click="
                    games.detachContent(inspectedLayer.id, inspectedLayer.label)
                  "
                >
                  <el-icon><Link /></el-icon>
                  <template v-for="(part, i) in inspectedLayer.path" :key="i">
                    <el-icon v-if="i" class="binding-separator"
                      ><ArrowRight
                    /></el-icon>
                    <span class="binding-step">{{ part }}</span>
                  </template>
                  <span class="unbind-label">解绑</span>
                </button>
                <span v-else class="no-binding">未绑定</span>
              </div>
            </template>
            <template
              v-if="elementBinding && games.hasContentEditor.value"
              #game-panel
            >
              <GameInspector
                :key="filesStore.activeFileId"
                :editor="games"
                @open-editor="openSelectedEditor"
              />
            </template>
          </FlowEditor>
        </div>
      </div>
    </div>
    <footer class="problem-status-host">
      <div ref="problemStatus" class="problem-status-target" />
      <button
        v-if="drawer && !propertiesOpen && !sidebarOpen"
        type="button"
        class="mobile-inspector-toggle"
        aria-label="展开属性"
        @click="showInspector"
      >
        属性<el-icon><ArrowUp /></el-icon>
      </button>
    </footer>
    <GameMemberPicker :editor="games" />
    <FormationAssetPicker
      v-if="suitPicker"
      library="yuhun"
      :items="suitPicker.options.items"
      :current="suitPicker.current"
      @select="suitPicker?.apply($event)"
      @close="suitPicker = undefined"
    />
    <DialogManager />
  </div>
  <TeamImportMask
    v-if="busy && !pasteChoices.prompt.value"
    :progress="progress"
    @cancel="cancel"
  />
  <TeamPasteDialog :choices="pasteChoices" />
  <DojoGuideEditor
    v-if="editing?.kind === 'dojo'"
    :project="editing.project"
    :focus-item="editing.focusItem"
    :focus-entry-id="editing.focusEntryId"
    :focus-lineup="editing.lineup"
    :focus-slot="editing.slot"
    :original="editing.original"
    :error="editorError"
    @close="editors.close"
    @apply="editors.applyDojo"
  />
  <TeamEntryEditor
    v-else-if="editing?.kind === 'team'"
    :entry="editing.entry"
    :initial-slot="editing.slot"
    :error="editorError"
    @close="editors.close"
    @apply="editors.applyTeam"
  />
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
  --flow-status-height: 24px;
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

.problem-status-host {
  display: flex;
  flex: none;
  min-width: 0;
}
.problem-status-target {
  flex: 1;
  min-width: 0;
}
.mobile-inspector-toggle {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 0 13px;
  border: 0;
  border-top: 1px solid var(--fc-border, var(--el-border-color-light));
  background: var(--fc-bg, var(--el-bg-color-page));
  color: var(--el-color-primary);
  font: inherit;
  font-size: var(--flow-text, 13px);
  cursor: pointer;
}
.mobile-inspector-toggle:is(:hover, :focus-visible) {
  background: var(--el-color-primary-light-9);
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
  max-width: calc(100cqw - 360px);
  min-height: 0;
  overflow-y: auto;
}
.properties-collapsed :deep(.property-panel) {
  display: none;
}
.inspected-layer,
.binding-path,
.layer-binding {
  display: flex;
  align-items: center;
  min-width: 0;
  font-size: var(--flow-small, 12px);
}
.inspected-layer {
  border-left: 1px solid var(--el-border-color);
  margin-inline: 10px auto;
  padding: 0 6px 0 10px;
  gap: 5px;
  color: var(--el-text-color-regular);
}
.inspected-layer span,
.binding-step {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  min-width: 0;
}
.inspected-layer .el-icon,
.binding-path .el-icon {
  flex: none;
  font-size: 14px;
}
.layer-binding {
  flex: none;
  gap: 10px;
  padding: 0 12px 9px;
  color: var(--el-text-color-regular);
  border-bottom: 1px solid var(--el-border-color-lighter);
}
.layer-binding > span:first-child {
  flex: none;
  font-size: var(--flow-text, 13px);
}
.binding-path {
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
  border: 1px solid transparent;
  border-radius: 5px;
  padding: 0 7px;
  cursor: pointer;
  gap: 5px;
  flex: 1;
  height: var(--flow-control, 28px);
  text-align: left;
  font-family: inherit;
}
.binding-path .binding-separator {
  font-size: 10px;
  opacity: 0.55;
}
.binding-step:nth-last-child(2) {
  flex-shrink: 0;
  max-width: 60%;
}
.binding-step:nth-child(2) {
  flex-shrink: 2;
}
.unbind-label {
  margin-left: auto;
  padding-left: 6px;
  border-left: 1px solid var(--el-color-primary-light-7);
  flex: none;
}
.binding-path:is(:hover, :focus-visible) {
  border-color: var(--el-color-primary-light-5);
  outline: none;
}
.no-binding {
  color: var(--el-text-color-secondary);
  line-height: var(--flow-control, 28px);
}
.open-inspector {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--el-text-color-regular);
  background: transparent;
  border: 0;
  border-radius: var(--flow-radius, 5px);
  font: inherit;
  font-size: var(--flow-small, 12px);
  padding: 5px 8px;
  cursor: pointer;
}
.open-inspector:hover {
  color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
}
.open-inspector {
  align-self: flex-start;
  flex: none;
  margin: 9px 4px;
  padding: 8px 4px;
  font-size: 15px;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-light);
  pointer-events: auto;
}
.close-inspector {
  cursor: pointer;
  display: grid;
  place-items: center;
  background: transparent;
  color: var(--el-text-color-secondary);
  border: 0;
  border-radius: 4px;
  margin-left: auto;
  width: 28px;
  height: 28px;
  font-size: 15px;
}
.close-inspector:hover {
  background: var(--el-fill-color-light);
  color: var(--el-color-primary);
}
.properties-overlay :deep(.property-dock) {
  display: flex;
  position: absolute;
  inset: 0 0 0 auto;
  z-index: 102;
  pointer-events: none;
}
.properties-overlay :deep(.property-panel) {
  max-width: min(85vw, 100cqw);
  height: auto !important;
  box-shadow: 0 4px 14px #1c31421f;
  pointer-events: auto;
}
@media (max-width: 1120px) {
  .demo-tabs :deep(.el-tabs__item) {
    padding-inline: 12px !important;
  }
}

@media (max-width: 719px) {
  .container {
    --flow-status-height: 34px;
  }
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
  .source-panel {
    max-width: calc(100vw - 60px);
  }
}

.flow-rail {
  flex: 0 0 48px;
  background: var(--el-bg-color-page);
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-height: 0;
  overflow-y: auto;
  scrollbar-width: none;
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
@media (max-width: 719px) {
  .properties-overlay #main-container {
    container-type: normal;
  }
  .properties-overlay:not(.properties-collapsed) :deep(.property-dock) {
    position: fixed;
    --sheet-bottom: max(var(--phone-keyboard, 0px), var(--flow-status-height));
    inset: auto 0 var(--sheet-bottom) 0;
    height: min(54dvh, calc(100% - var(--sheet-bottom) - 94px));
    z-index: 103;
  }
  .properties-overlay :deep(.property-panel) {
    width: 100% !important;
    max-width: 100%;
    margin: 0;
    border-radius: 12px 12px 0 0;
    box-shadow: 0 -3px 14px #1c31421f;
  }
  .properties-overlay :deep(.property-panel .resize-handle) {
    display: none;
  }
  .properties-overlay :deep(.property-panel .panel-header) {
    height: 38px;
    padding-right: 6px;
  }
  .properties-overlay .close-inspector {
    height: 34px;
    width: 34px;
    margin-left: auto;
  }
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
.source-panel {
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
