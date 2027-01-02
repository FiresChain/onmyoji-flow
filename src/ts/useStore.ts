import { portableJSON } from "@/utils/portableArt";
import { defineStore } from "pinia";
import { ref, computed, markRaw, onScopeDispose } from "vue";
import type { DojoProject } from "@/types/dojo";
import type { TeamOutput } from "@/types/guideDocument";
import {
  restoreTeamOutput,
  teamOutputFor,
  workspaceProject,
} from "@/utils/guideDocument";
import { createDojoSources } from "@/utils/dojoSources";
import { hasProjectContent } from "@/utils/dojoProject";
import { downloadWorkspace, useWorkspaceStorage } from "./workspaceStorage";
import { useGlobalMessage } from "./useGlobalMessage";
import { getLogicFlowInstance, type LogicFlowScope } from "./useLogicFlow";
import {
  CURRENT_SCHEMA_VERSION,
  formatRootDocumentValidationErrors,
  migrateToV1,
  type GraphDocument,
  RootDocument,
  validateRootDocumentV1,
} from "./schema";
import { normalizeGraphRawDataSchema } from "@/utils/graphSchema";

const DEFAULT_FIRST_TAB_NAME = "画布 1";
const DEFAULT_TAB_NAME_PATTERN = /^(?:File|画布|道馆|攻略) [1-9]\d*$/;

type PersistedRoot = RootDocument;

interface FlowFile {
  teamOutput?: TeamOutput;
  id: string; // stable identity, do not rely on name for selection
  label: string;
  name: string;
  isDefaultName: boolean;
  visible: boolean;
  type: string;
  graphRawData?: object;
  transform?: {
    SCALE_X: number;
    SCALE_Y: number;
    TRANSLATE_X: number;
    TRANSLATE_Y: number;
  };
}

function getDefaultState() {
  const id =
    "f_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  return {
    fileList: [
      {
        id: id,
        label: DEFAULT_FIRST_TAB_NAME,
        name: DEFAULT_FIRST_TAB_NAME,
        isDefaultName: true,
        visible: true,
        type: "FLOW",
        graphRawData: {
          nodes: [],
          edges: [],
        },
        transform: {
          SCALE_X: 1,
          SCALE_Y: 1,
          TRANSLATE_X: 0,
          TRANSLATE_Y: 0,
        },
      },
    ],
    // legacy: kept for compatibility, actual selection uses activeFileId
    activeFile: DEFAULT_FIRST_TAB_NAME,
    activeFileId: id,
  } as any;
}

// Old schema-less documents pass through the graph migrator, which only
// knows graph fields. Keep the original rows for the separate team migration.
function workspaceInput(data: any) {
  const sources = Array.isArray(data) ? data : data?.fileList;
  if (!Array.isArray(sources) || !sources.length) throw Error("工作区缺少画布");
  if (
    data?.schemaVersion != null &&
    data.schemaVersion !== CURRENT_SCHEMA_VERSION
  )
    throw Error("无法识别工作区版本");
  for (const file of sources) {
    if (!file || typeof file !== "object" || Array.isArray(file))
      throw Error("画布数据无效");
    const graph = file.graphRawData;
    if (
      graph != null &&
      (typeof graph !== "object" ||
        Array.isArray(graph) ||
        (graph.nodes !== undefined && !Array.isArray(graph.nodes)) ||
        (graph.edges !== undefined && !Array.isArray(graph.edges)))
    )
      throw Error("画布节点或连线无效");
  }
  const root: PersistedRoot =
    data?.schemaVersion != null ? data : migrateToV1(data);
  return { root, sources };
}

export const useFilesStore = defineStore("files", () => {
  let { showMessage } = useGlobalMessage();
  const storage = useWorkspaceStorage();
  const teamSources = markRaw(createDojoSources());
  let rendered:
    | {
        id: string;
        owner: NonNullable<ReturnType<typeof getLogicFlowInstance>>;
        graph: string;
        transform: string;
      }
    | undefined;
  let autosave: ReturnType<typeof setInterval> | undefined;
  onScopeDispose(() => {
    clearInterval(autosave);
    if (autosave !== undefined) {
      window.removeEventListener("pagehide", flushWorkspace);
      document.removeEventListener("visibilitychange", handleVisibility);
    }
  });

  const boundLogicFlowScope = ref<LogicFlowScope | null>(null);

  const bindLogicFlowScope = (
    scope?: LogicFlowScope,
    report?: typeof showMessage,
  ) => {
    if (report) showMessage = report;
    boundLogicFlowScope.value = scope ?? null;
  };

  // Helper: generate stable ids
  const genId = () =>
    "f_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  // 文件列表状态（以 id 作为主键）
  const fileList = ref<FlowFile[]>([]);
  // Only names assigned by this session's first import follow canvas history.
  const autoNamed = new WeakSet<FlowFile>();
  const activeFileId = ref<string>("");

  // 计算属性：获取可见的文件
  const visibleFiles = computed(() => {
    return fileList.value.filter((file) => file.visible);
  });

  // 根据传入列表补全缺省字段并补齐 id
  const normalizeList = (
    list: any[],
    sources = list,
    protectLocal = false,
  ): FlowFile[] => {
    return (list || []).map((f: any, i: number) => {
      const name = f?.name ?? f?.label ?? `画布 ${i + 1}`;
      const label = f?.label ?? name;
      const type = f?.type ?? "FLOW";
      const graphRawData = normalizeGraphRawDataSchema(f?.graphRawData);
      const source = sources[i];
      const raw = source?.teamOutput ?? source?.dojo;
      const teamOutput = restoreTeamOutput(
        raw,
        source?.guideOutput,
        graphRawData.nodes.some(
          (node) =>
            typeof node?.id === "string" &&
            node.id.startsWith("guide_") &&
            node.id.includes("_cover_"),
        ),
      );
      if (!teamOutput && (raw != null || source?.guideOutput != null)) {
        if (!protectLocal) throw Error("阵容或攻略数据无法完整读取");
        storage.protect("部分阵容或攻略未能完整读取，已保留原存档。");
      }
      if (teamOutput)
        teamSources.restoreHidden(
          workspaceProject(teamOutput),
          source?.qrImages ?? (protectLocal ? source?.localQr : undefined),
          graphRawData,
        );
      // Old files did not record renames. Infer defaults only for blank canvases.
      const legacyBlank =
        !graphRawData.nodes.length &&
        !graphRawData.edges.length &&
        !hasProjectContent(workspaceProject(teamOutput));
      const isDefaultName =
        type === "FLOW" &&
        name === label &&
        DEFAULT_TAB_NAME_PATTERN.test(name) &&
        (typeof f?.isDefaultName === "boolean" ? f.isDefaultName : legacyBlank);
      return {
        id: f?.id || genId(),
        name,
        label,
        isDefaultName,
        visible: f?.visible ?? true,
        type,
        graphRawData,
        ...(teamOutput ? { teamOutput: markRaw(teamOutput) } : {}),
        transform: f?.transform ?? {
          SCALE_X: 1,
          SCALE_Y: 1,
          TRANSLATE_X: 0,
          TRANSLATE_Y: 0,
        },
      };
    });
  };

  const findById = (id?: string) => fileList.value.find((f) => f.id === id);
  const findByName = (name?: string) =>
    fileList.value.find((f) => f.name === name);
  const resolveFileId = (fileKey?: string) => {
    if (!fileKey) return "";
    return findById(fileKey)?.id || findByName(fileKey)?.id || "";
  };
  const resolvePreferredActiveId = (
    normalized: FlowFile[],
    raw: { activeFileId?: string; activeFile?: string },
  ) => {
    if (
      raw.activeFileId &&
      normalized.some((file) => file.id === raw.activeFileId)
    ) {
      return raw.activeFileId;
    }
    if (raw.activeFile) {
      const matched = normalized.find((file) => file.name === raw.activeFile);
      if (matched) {
        return matched.id;
      }
    }
    return normalized[0]?.id || "";
  };
  const resolveActiveNameById = (normalized: FlowFile[], activeId?: string) =>
    normalized.find((file) => file.id === activeId)?.name ||
    normalized[0]?.name ||
    DEFAULT_FIRST_TAB_NAME;
  const validateRootDocumentOrThrow = (
    root: PersistedRoot,
    context: string,
  ) => {
    const validation = validateRootDocumentV1(root);
    if (validation.valid) return;
    throw new Error(
      `[${context}] ${formatRootDocumentValidationErrors(validation.errors)}`,
    );
  };

  // 初始化/恢复专用入口：仅用于装载默认值或持久化状态，不触发运行时切换副作用
  const setActiveFileForBootstrap = (nextActiveId?: string) => {
    if (nextActiveId && findById(nextActiveId)) {
      activeFileId.value = nextActiveId;
      return;
    }
    activeFileId.value = fileList.value[0]?.id || "";
  };

  // 导入数据（兼容旧格式 activeFile/name）
  const prepareImport = (data: any) => {
    const { root, sources } = workspaceInput(data);
    const normalized = normalizeList(root.fileList, sources);
    const resolvedActiveId = resolvePreferredActiveId(normalized, {
      activeFileId: (data as any).activeFileId ?? root.activeFileId,
      activeFile: (data as any).activeFile ?? root.activeFile,
    });
    validateRootDocumentOrThrow(
      {
        schemaVersion: root.schemaVersion || CURRENT_SCHEMA_VERSION,
        fileList: normalized as any,
        activeFile: resolveActiveNameById(normalized, resolvedActiveId),
        activeFileId: resolvedActiveId || undefined,
      },
      "import",
    );

    function importData() {
      // 导入装载属于初始化路径，不经过运行时切换入口
      storage.cancel();
      rendered = undefined;
      fileList.value = normalized;
      setActiveFileForBootstrap(resolvedActiveId);
      persistState();
      showMessage("success", "数据导入成功");
    }
    return importData;
  };
  const importImmediately = (data: unknown) => {
    try {
      prepareImport(data)();
      return true;
    } catch (error) {
      console.error("Failed to import file", error);
      showMessage("error", "数据导入失败");
      return false;
    }
  };

  // Downloads and previews embed built-in graphics after taking this snapshot.
  function workspaceDocument(): PersistedRoot {
    const files = fileList.value.map((file) => {
      if (!file.teamOutput) return file;
      const qrImages = teamSources.hiddenImages(
        workspaceProject(file.teamOutput),
        file.graphRawData as GraphDocument,
      );
      return qrImages ? { ...file, qrImages } : file;
    });
    return {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      fileList: files as PersistedRoot["fileList"],
      activeFileId: activeFileId.value || undefined,
      activeFile: resolveActiveNameById(fileList.value, activeFileId.value),
    };
  }

  const exportData = async () => {
    try {
      syncLogicFlowDataToStore(activeFileId.value, { requireReadable: true });
      const payload = workspaceDocument();
      validateRootDocumentOrThrow(payload, "export");
      const text = portableJSON(payload);
      const receipt = `已请求浏览器下载工作区 JSON。当前画布「${payload.activeFile}」，共 ${payload.fileList.length} 个画布，格式 v${payload.schemaVersion}。`;
      persistState();
      downloadWorkspace(
        typeof text === "string" ? text : await text,
        "onmyoji-flow-files.json",
      );
      showMessage("success", receipt);
    } catch (error) {
      console.error("导出数据失败:", error);
      showMessage("error", "数据导出失败");
    }
  };

  // 启动自动恢复；如有保存的数据则直接恢复；否则用默认
  const initializeWithPrompt = async () => {
    rendered = undefined;
    const saved = storage.read();
    const raw = saved instanceof Promise ? await saved : saved;
    if (raw === undefined) return;
    const defaultState = getDefaultState();
    if (raw !== null) {
      try {
        const savedStateRaw = JSON.parse(raw);
        const { root, sources } = workspaceInput(savedStateRaw);
        const normalized = normalizeList(root.fileList, sources, true);
        const resolvedActiveId = resolvePreferredActiveId(normalized, {
          activeFileId:
            (savedStateRaw as any).activeFileId ?? root.activeFileId,
          activeFile: (savedStateRaw as any).activeFile ?? root.activeFile,
        });
        validateRootDocumentOrThrow(
          {
            schemaVersion: root.schemaVersion || CURRENT_SCHEMA_VERSION,
            fileList: normalized as any,
            activeFile: resolveActiveNameById(normalized, resolvedActiveId),
            activeFileId: resolvedActiveId || undefined,
          },
          "restore",
        );

        fileList.value = normalized;
        setActiveFileForBootstrap(resolvedActiveId);
        if (storage.hasRecovery()) persistState();
        if (!storage.saveWarning.value)
          showMessage("success", "已恢复上次工作区");
        return;
      } catch (error) {
        storage.protect("无法完整读取工作区，已保留原存档并打开临时画布。");
      }
    }

    // 无保存数据：使用默认
    fileList.value = normalizeList(defaultState.fileList);
    setActiveFileForBootstrap(defaultState.activeFileId);
  };

  // 提供重置接口：清空本地并回到默认
  const resetWorkspace = () => {
    if (!storage.reset()) return;
    rendered = undefined;
    const def = getDefaultState();
    fileList.value = normalizeList(def.fileList);
    setActiveFileForBootstrap(def.activeFileId);
    showMessage("success", "已重置工作区");
  };

  // Compare against the rendered graph, not the original JSON. LogicFlow
  // materializes default styles on opening, which are not user edits.
  const markCanvasRendered = (id: string) => {
    if (id !== activeFileId.value) return;
    const owner = getLogicFlowInstance(boundLogicFlowScope.value ?? undefined);
    const snapshot = owner && readCanvas(owner);
    rendered = snapshot
      ? {
          id,
          owner,
          graph: JSON.stringify(snapshot.graphRawData),
          transform: JSON.stringify(snapshot.transform),
        }
      : undefined;
  };
  const canvasRenderFailed = () => {
    rendered = undefined;
    storage.protect("画布渲染失败，已保留原存档。");
  };
  function saveLiveChanges() {
    if (!rendered || rendered.id !== activeFileId.value) return;
    if (syncLogicFlowDataToStore(rendered.id)) persistState();
  }
  function flushWorkspace() {
    // Plain canvas edits can still be in LogicFlow. A rename or a completed
    // undo can instead be queued in storage with no further graph changes.
    saveLiveChanges();
    storage.flush();
  }
  function handleVisibility() {
    if (document.hidden) flushWorkspace();
  }
  const setupAutoSave = () => {
    clearInterval(autosave);
    autosave = setInterval(saveLiveChanges, 30000);
    window.addEventListener("pagehide", flushWorkspace);
    document.addEventListener("visibilitychange", handleVisibility);
  };

  const persistState = () => {
    storage.save(() => {
      const state = workspaceDocument();
      const validation = validateRootDocumentV1(state);
      if (!validation.valid) {
        storage.protect("工作区数据未通过校验，已保留原存档。");
        return;
      }
      return JSON.stringify(state);
    });
  };

  // 更新指定 Tab - 内存操作即时，localStorage 操作防抖
  const updateTab = (fileId?: string) => {
    try {
      const targetId = fileId || activeFileId.value;

      // 先同步 LogicFlow 数据到内存
      syncLogicFlowDataToStore(targetId);

      // 再保存到 localStorage（带防抖）
      persistState();
    } catch (error) {
      console.error("更新 Tab 失败:", error);
      showMessage("error", "数据更新失败");
    }
  };

  // 获取当前 Tab 数据（优先按 id，兼容按 name）
  const getTab = (fileKey?: string) => {
    const targetId = fileKey || activeFileId.value;
    return findById(targetId) || findByName(fileKey || "");
  };

  type SwitchActiveFileOptions = {
    saveSourceFileId?: string;
    persistAfterSwitch?: boolean;
    allowEmptyTarget?: boolean;
  };

  // 运行时切换入口：运行时路径只能通过这里写 activeFileId
  const switchActiveFile = (
    nextActiveId: string,
    options: SwitchActiveFileOptions = {},
  ) => {
    const {
      saveSourceFileId,
      persistAfterSwitch = false,
      allowEmptyTarget = false,
    } = options;
    if (!nextActiveId && !allowEmptyTarget) return false;
    if (nextActiveId && !findById(nextActiveId)) return false;
    if (activeFileId.value === nextActiveId) {
      if (persistAfterSwitch) {
        persistState();
      }
      return false;
    }

    activeFileId.value = nextActiveId;

    if (saveSourceFileId && findById(saveSourceFileId)) {
      updateTab(saveSourceFileId);
      return true;
    }

    if (persistAfterSwitch || !!saveSourceFileId) {
      persistState();
    }
    return true;
  };

  const nextDefaultTabName = () => {
    const usedNames = new Set(
      fileList.value.flatMap(({ name, label }) => [name, label]),
    );
    let index = 1;
    while (usedNames.has(`画布 ${index}`)) index++;
    return `画布 ${index}`;
  };

  // 添加新文件
  const addTab = () => {
    // 添加文件前先保存
    updateTab();

    requestAnimationFrame(() => {
      const newFileName = nextDefaultTabName();
      const newFile: FlowFile = {
        id: genId(),
        label: newFileName,
        name: newFileName,
        isDefaultName: true,
        visible: true,
        type: "FLOW",
        graphRawData: {
          nodes: [],
          edges: [],
        },
        transform: {
          SCALE_X: 1,
          SCALE_Y: 1,
          TRANSLATE_X: 0,
          TRANSLATE_Y: 0,
        },
      };
      fileList.value.push(newFile);
      switchActiveFile(newFile.id);
    });
  };

  // Open a drawing as a new file without replacing the workspace.
  const addGraphTab = (
    graphRawData: object,
    name?: string,
    teamOutput?: DojoProject,
  ): string => {
    const id = genId();
    const tabName = name ?? nextDefaultTabName();
    const file: FlowFile = {
      id,
      name: tabName,
      label: tabName,
      isDefaultName: name === undefined,
      type: "FLOW",
      visible: true,
      graphRawData: normalizeGraphRawDataSchema(graphRawData),
      ...(teamOutput ? { teamOutput: markRaw(teamOutputFor(teamOutput)) } : {}),
      transform: { SCALE_X: 1, SCALE_Y: 1, TRANSLATE_X: 0, TRANSLATE_Y: 0 },
    };
    validateRootDocumentOrThrow(
      {
        schemaVersion: CURRENT_SCHEMA_VERSION,
        fileList: [file] as any,
        activeFile: tabName,
        activeFileId: id,
      },
      "template",
    );
    updateTab();
    fileList.value.push(file);
    switchActiveFile(id, { persistAfterSwitch: true });
    return id;
  };

  // 关闭文件标签
  const removeTab = (fileId: string | undefined) => {
    if (!fileId) return;

    const index = fileList.value.findIndex((file) => file.id === fileId);
    if (index === -1) return;

    fileList.value.splice(index, 1);

    // 如果关闭的是当前活动文件，则切换到其他文件
    if (activeFileId.value === fileId) {
      const fallbackId = fileList.value[Math.max(0, index - 1)]?.id || "";
      switchActiveFile(fallbackId, { allowEmptyTarget: true });
    }

    persistState();
  };

  // 兼容旧组件 API：通过 id/name 设置活动文件
  const setActiveFile = (fileKey: string) => {
    const targetId = resolveFileId(fileKey);
    if (!targetId) return;
    const previousId = activeFileId.value;
    if (previousId === targetId) return;
    switchActiveFile(targetId, {
      saveSourceFileId: previousId || undefined,
      persistAfterSwitch: !previousId,
    });
  };

  // 兼容旧组件 API：通过 id/name 设置可见性
  const setVisible = (fileKey: string, visible: boolean) => {
    const targetId = resolveFileId(fileKey);
    if (!targetId) return;
    const file = findById(targetId);
    if (!file) return;
    const isTargetActive = activeFileId.value === targetId;
    file.visible = visible;

    // 非活动文件仅更新元数据并持久化，避免把当前画布数据串写到目标文件
    if (!isTargetActive) {
      persistState();
      return;
    }

    if (!visible) {
      // 隐藏当前活动文件时，先将画布数据显式写回来源文件，再切换 activeFileId
      const fallback =
        visibleFiles.value.find((item) => item.id !== targetId) ||
        fileList.value.find((item) => item.id !== targetId);
      switchActiveFile(fallback?.id || "", {
        saveSourceFileId: targetId,
        allowEmptyTarget: true,
      });
      return;
    }

    updateTab(targetId);
  };

  // 兼容旧组件 API：通过 id/name 删除文件
  const deleteFile = (fileKey: string) => {
    const targetId = resolveFileId(fileKey);
    if (!targetId) return;
    removeTab(targetId);
    // 删除文件后只持久化元数据，避免将当前画布误写到新的活动文件
    persistState();
  };

  // 兼容旧组件 API：通过 id/name 重命名文件
  const renameFile = (fileKey: string, newName: string) => {
    const targetId = resolveFileId(fileKey);
    const nextName = newName?.trim();
    if (!targetId || !nextName) return;
    const file = findById(targetId);
    if (!file) return;
    const isTargetActive = activeFileId.value === targetId;
    file.name = nextName;
    file.label = nextName;
    file.isDefaultName = false;
    autoNamed.delete(file);

    // 非活动文件仅更新元数据并持久化，避免把当前画布数据串写到目标文件
    if (!isTargetActive) {
      persistState();
      return;
    }
    updateTab(targetId);
  };

  const nameFromFirstTeam = (fileId: string, title: string) => {
    const file = findById(fileId);
    const nextName = title.trim();
    if (!file?.isDefaultName || !nextName) return;
    autoNamed.add(file);
    file.name = nextName;
    file.label = nextName;
    file.isDefaultName = false;
  };

  function restoreAutomaticName(
    file: FlowFile,
    title: Pick<FlowFile, "name" | "label" | "isDefaultName">,
  ) {
    if (autoNamed.has(file)) Object.assign(file, title);
  }

  function readCanvas(
    lf: NonNullable<ReturnType<typeof getLogicFlowInstance>>,
  ) {
    try {
      const graph = lf.getGraphRawData();
      if (!graph) return;
      const nodes = (graph.nodes ?? []).map((node: any) => ({
        ...node,
        zIndex: lf.getNodeModelById(node.id)?.zIndex ?? node.zIndex ?? 1,
      }));
      return {
        graphRawData: normalizeGraphRawDataSchema({ ...graph, nodes }),
        transform: lf.getTransform(),
      };
    } catch (error) {
      console.warn("同步画布数据失败:", error);
    }
  }

  function syncLogicFlowDataToStore(
    fileId?: string,
    { requireReadable = false } = {},
  ) {
    const file = findById(fileId || activeFileId.value);
    if (!file) return false;
    // Rapid tab switches may skip a post-render watcher altogether. Only
    // the tab actually rendered in the shared editor owns its live graph.
    if ((autosave !== undefined || rendered) && rendered?.id !== file.id)
      return false;
    // A remounted editor can have the same active tab but a fresh, empty
    // graph. It cannot be a save source until it has rendered this drawing.
    const owner = getLogicFlowInstance(boundLogicFlowScope.value ?? undefined);
    if (!owner || (rendered && rendered.owner !== owner)) return false;
    const canvas = readCanvas(owner);
    if (!canvas) {
      if (requireReadable) throw new Error("无法读取当前画布");
      return false;
    }
    if (!rendered) {
      // Embedded editors manage their rendering outside the app tab watcher.
      Object.assign(file, canvas);
      return true;
    }
    const graph = JSON.stringify(canvas.graphRawData);
    const transform = JSON.stringify(canvas.transform);
    if (graph === rendered.graph && transform === rendered.transform)
      return false;
    // A viewport change alone must not replace an older graph with the
    // renderer's normalized (potentially incomplete) view of it.
    if (graph !== rendered.graph) file.graphRawData = canvas.graphRawData;
    if (transform !== rendered.transform) file.transform = canvas.transform;
    rendered = { id: file.id, owner, graph, transform };
    return true;
  }

  return {
    teamSources,
    prepareImport,
    importData: importImmediately,
    workspaceDocument,
    exportData,

    initializeWithPrompt,
    resetWorkspace,
    setupAutoSave,
    markCanvasRendered,
    canvasRenderFailed,
    saveWarning: storage.saveWarning,
    exportSavedWorkspace: storage.exportSavedWorkspace,
    hasSavedWorkspaceBackup: storage.hasSavedWorkspaceBackup,

    addTab,
    addGraphTab,
    removeTab,
    updateTab,
    getTab,
    setActiveFile,
    setVisible,
    deleteFile,
    renameFile,
    nameFromFirstTeam,
    restoreAutomaticName,
    bindLogicFlowScope,

    fileList,
    activeFileId,
    visibleFiles,
  };
});
