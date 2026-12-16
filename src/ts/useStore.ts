import { defineStore } from "pinia";
import { ref, computed, markRaw } from "vue";
import type { DojoProject } from "@/types/dojo";
import { restoreDojo } from "@/utils/dojoProject";
// import type { Edge, Node, ViewportTransform } from '@vue-flow/core';
import { ElMessageBox } from "element-plus";
import { useGlobalMessage } from "./useGlobalMessage";
import { getLogicFlowInstance, type LogicFlowScope } from "./useLogicFlow";
import {
  CURRENT_SCHEMA_VERSION,
  formatRootDocumentValidationErrors,
  migrateToV1,
  RootDocument,
  validateRootDocumentV1,
} from "./schema";
import { normalizeGraphRawDataSchema } from "@/utils/graphSchema";

const { showMessage } = useGlobalMessage();

// localStorage 防抖定时器
let localStorageDebounceTimer: NodeJS.Timeout | null = null;
const LOCALSTORAGE_DEBOUNCE_DELAY = 1000; // 1秒防抖
const DEFAULT_FIRST_TAB_NAME = "画布 1";
const DEFAULT_TAB_NAME_PATTERN = /^(?:File|画布|道馆) [1-9]\d*$/;

type PersistedRoot = RootDocument;

interface FlowFile {
  teamOutput?: DojoProject;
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

function clearFilesStoreLocalStorage() {
  localStorage.removeItem("filesStore");
}

function loadStateFromLocalStorage() {
  try {
    const data = localStorage.getItem("filesStore");
    return data ? JSON.parse(data) : null;
  } catch (error) {
    console.error("从 localStorage 加载数据失败:", error);
    return null;
  }
}

function saveStateToLocalStorage(state: any) {
  // 清除之前的防抖定时器
  if (localStorageDebounceTimer) {
    clearTimeout(localStorageDebounceTimer);
  }

  // 设置新的防抖定时器
  localStorageDebounceTimer = setTimeout(() => {
    try {
      localStorage.setItem("filesStore", JSON.stringify(state));
      console.log("数据已防抖保存到 localStorage");
    } catch (error) {
      console.error("保存到 localStorage 失败:", error);
      // A long poster may exceed quota. Keep the last successful snapshot intact.
      showMessage(
        "warning",
        "工作区未能自动保存，请通过文件菜单导出 JSON 备份",
      );
    }
  }, LOCALSTORAGE_DEBOUNCE_DELAY);
}

export const useFilesStore = defineStore("files", () => {
  const boundLogicFlowScope = ref<LogicFlowScope | null>(null);

  const bindLogicFlowScope = (scope?: LogicFlowScope) => {
    boundLogicFlowScope.value = scope ?? null;
  };

  // Helper: generate stable ids
  const genId = () =>
    "f_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  // 文件列表状态（以 id 作为主键）
  const fileList = ref<FlowFile[]>([]);
  const activeFileId = ref<string>("");

  // 计算属性：获取可见的文件
  const visibleFiles = computed(() => {
    return fileList.value.filter((file) => file.visible);
  });

  // 根据传入列表补全缺省字段并补齐 id
  const normalizeList = (list: any[]): FlowFile[] => {
    return (list || []).map((f: any, i: number) => {
      const name = f?.name ?? f?.label ?? `画布 ${i + 1}`;
      const label = f?.label ?? name;
      const type = f?.type ?? "FLOW";
      const graphRawData = normalizeGraphRawDataSchema(f?.graphRawData);
      const teamOutput = restoreDojo(f?.teamOutput ?? f?.dojo);
      // Old files did not record renames. Infer defaults only for blank canvases.
      const legacyBlank =
        !graphRawData.nodes.length &&
        !graphRawData.edges.length &&
        !teamOutput?.entries.length;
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
        ...(teamOutput ? { teamOutput } : {}),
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
  const importData = (data: any) => {
    try {
      // 如果已有 schemaVersion，则视为 v1 RootDocument；否则通过迁移器补齐
      const root: PersistedRoot =
        data && typeof data === "object" && (data as any).schemaVersion
          ? (data as PersistedRoot)
          : (migrateToV1(data) as PersistedRoot);

      const normalized = normalizeList(root.fileList || []);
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

      // 导入装载属于初始化路径，不经过运行时切换入口
      fileList.value = normalized;
      setActiveFileForBootstrap(resolvedActiveId);

      showMessage("success", "数据导入成功");
      return true;
    } catch (error) {
      console.error("Failed to import file", error);
      showMessage("error", "数据导入失败");
      return false;
    }
  };

  // 导出数据（同时携带 activeFile 与 activeFileId 以兼容旧版）
  const exportData = () => {
    try {
      const activeName = findById(activeFileId.value)?.name || "";
      const payload: PersistedRoot = {
        schemaVersion: CURRENT_SCHEMA_VERSION,
        fileList: fileList.value as any,
        activeFileId: activeFileId.value || undefined,
        activeFile: activeName || resolveActiveNameById(fileList.value),
      };
      validateRootDocumentOrThrow(payload, "export");
      const dataStr = JSON.stringify(payload, null, 2);
      const blob = new Blob([dataStr], {
        type: "application/json;charset=utf-8",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "onmyoji-flow-files.json";
      link.click();
      URL.revokeObjectURL(url);
      showMessage("success", "数据导出成功");
    } catch (error) {
      console.error("导出数据失败:", error);
      showMessage("error", "数据导出失败");
    }
  };

  // 启动自动恢复；如有保存的数据则直接恢复；否则用默认
  const initializeWithPrompt = () => {
    const savedStateRaw = loadStateFromLocalStorage();
    const defaultState = getDefaultState();

    if (savedStateRaw && (savedStateRaw as any).fileList) {
      try {
        // 若已有 schemaVersion，则视为 v1；否则通过迁移器补齐到 RootDocument 形态
        const root: PersistedRoot = (savedStateRaw as any).schemaVersion
          ? (savedStateRaw as PersistedRoot)
          : (migrateToV1(savedStateRaw) as PersistedRoot);

        const normalized = normalizeList(root.fileList || []);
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
        showMessage("success", "已恢复上次工作区");
        return;
      } catch (error) {
        console.error("恢复本地工作区失败，已回退默认状态:", error);
        clearFilesStoreLocalStorage();
        showMessage("warning", "本地工作区数据损坏，已重置为默认状态");
      }
    }

    // 无保存数据：使用默认
    fileList.value = normalizeList(defaultState.fileList);
    setActiveFileForBootstrap(defaultState.activeFileId);
  };

  // 提供重置接口：清空本地并回到默认
  const resetWorkspace = () => {
    clearFilesStoreLocalStorage();
    const def = getDefaultState();
    fileList.value = normalizeList(def.fileList);
    setActiveFileForBootstrap(def.activeFileId);
    showMessage("success", "已重置工作区");
  };

  // 设置自动更新
  const setupAutoSave = () => {
    console.log("自动更新功能已启动，每30秒更新一次");
    setInterval(() => {
      updateTab(); // 使用统一的更新方法
    }, 30000); // 设置间隔时间为30秒
  };

  const persistState = () => {
    const state: PersistedRoot = {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      fileList: fileList.value as any,
      activeFileId: activeFileId.value || undefined,
      activeFile:
        findById(activeFileId.value)?.name ||
        resolveActiveNameById(fileList.value, activeFileId.value),
    };
    const validation = validateRootDocumentV1(state);
    if (!validation.valid) {
      console.error(
        "持久化状态校验失败:",
        formatRootDocumentValidationErrors(validation.errors),
      );
      return;
    }
    saveStateToLocalStorage(state);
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
      ...(teamOutput ? { teamOutput: markRaw(teamOutput) } : {}),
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
    file.name = nextName;
    file.label = nextName;
    file.isDefaultName = false;
  };

  // 同步 LogicFlow 画布数据到 store 的内部方法
  const syncLogicFlowDataToStore = (fileId?: string) => {
    const logicFlowInstance = getLogicFlowInstance(
      boundLogicFlowScope.value ?? undefined,
    );
    const targetId = fileId || activeFileId.value;

    if (logicFlowInstance && targetId) {
      try {
        // 获取画布最新数据
        const graphData = logicFlowInstance.getGraphRawData();
        const transform = logicFlowInstance.getTransform();

        if (graphData) {
          // 手动添加 zIndex 信息到每个节点
          const enrichedGraphData = {
            ...graphData,
            nodes: (graphData.nodes || []).map((node: any) => {
              const model = logicFlowInstance.getNodeModelById(node.id);
              const zIndex = model?.zIndex ?? node.zIndex ?? 1;
              return {
                ...node,
                zIndex: zIndex,
              };
            }),
          };
          const normalizedGraphData =
            normalizeGraphRawDataSchema(enrichedGraphData);

          // 直接保存原始数据到 GraphRawData
          const file = findById(targetId);
          if (file) {
            file.graphRawData = normalizedGraphData;
            file.transform = transform;
          }
        }
      } catch (error) {
        console.warn("同步画布数据失败:", error);
      }
    }
  };

  return {
    importData,
    exportData,

    initializeWithPrompt,
    resetWorkspace,
    setupAutoSave,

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
    bindLogicFlowScope,

    fileList,
    activeFileId,
    visibleFiles,
  };
});
