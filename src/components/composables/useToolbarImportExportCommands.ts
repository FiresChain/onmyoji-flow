import { portableJSON } from "@/utils/portableArt";
import { confirmFlowAction } from "@/utils/flowConfirm";
import { useProblemSink } from "@/ts/useEditorProblems";
import { useSnapshotPreview, type CapturedCanvas } from "./useSnapshotPreview";
import type { WatermarkSource } from "./useToolbarDialogState";
import { getLogicFlowInstance, type LogicFlowScope } from "@/ts/useLogicFlow";
import {
  convertTeamCodeToRootDocument,
  decodeTeamCodeFromQrImage,
  fetchTeamCodeImportSource,
} from "@/utils/teamCodeService";
import {
  getCurrentScope,
  nextTick,
  onScopeDispose,
  ref,
  shallowRef,
  watch,
  type Ref,
} from "vue";
import {
  pastedTeamImages,
  readTeamCodeClipboard,
} from "@/utils/teamCodeClipboard";
import { adaptTeamCodeDocument } from "@/utils/teamTemplateImport";
import { createTeamVideoCover } from "@/utils/teamVideoCover";
import { cloneTemplateValue } from "@/utils/teamTemplate";
import { watermarkAuthorName } from "@/utils/longContent";
import { collectTextOverflows } from "@/utils/longSectionCanvas";
import { withSnapshotImageSources } from "@/utils/snapshotImages";
import { renderSavedGraph } from "@/utils/renderSavedGraph";
import {
  setCardTitle,
  stackTeamCards,
  type TeamBatchEntry,
} from "@/utils/teamCardLayout";
import type LogicFlow from "@logicflow/core";
import { EventType } from "@logicflow/core";
import {
  isOutputPaper,
  isVisibleOutputPaper,
  sheetRects,
  renderSheetPages,
  sheetZipFilename,
  exportSheetZip,
  type PageRect,
} from "@/utils/linkedPageExport";
import type { TeamTemplateData } from "@/types/teamTemplate";
import type { GraphDocument, RootDocument } from "@/ts/schema";

type MessageType = "success" | "warning" | "info" | "error";

type ShowMessage = (type: MessageType, message: string) => void;

interface ToolbarFileItem {
  id?: string;
  name?: string;
  [key: string]: unknown;
}

interface ToolbarFilesStoreLike {
  addGraphTab?: (graph: object, name: string) => string;
  updateTab: (id?: string) => void;
  exportData: () => void;
  workspaceDocument: () => RootDocument;
  prepareImport: (data: unknown) => () => void;
  fileList: ToolbarFileItem[];
  activeFileId: string;
}

interface ToolbarImportExportState {
  previewImage: string | null;
  previewVisible: boolean;
  showDataPreviewDialog: boolean;
  previewDataContent: string;
  showImportDialog: boolean;
  importingTeamCode: boolean;
  decodingTeamCodeQr: boolean;
}

interface WatermarkSettings {
  source?: WatermarkSource;
  text: string;
  fontSize: number;
  color: string;
  angle: number;
  rows: number;
  cols: number;
}

type PreparedImport = {
  rootDocument: unknown;
  warnings: string[];
  comparisonData?: TeamTemplateData;
};

interface UseToolbarImportExportCommandsOptions {
  handleMultipleTeamCodeQrFiles?: (files: File[]) => boolean;
  openTeamInNewTab?: Ref<boolean>;
  preferNewTeamTab?: () => boolean;
  prepareTeamCodeImport?: (
    source: Record<string, unknown>,
    code: string,
  ) => PreparedImport | Promise<PreparedImport>;
  teamCodePreviewStyle?: () => unknown;
  videoCover?: () => Parameters<typeof createTeamVideoCover>[1] | undefined;
  state: ToolbarImportExportState;
  filesStore: ToolbarFilesStoreLike;
  logicFlowScope: LogicFlowScope;
  importSource: Ref<"json" | "teamCode">;
  teamCodeInput: Ref<string>;
  teamCodeValidationEnabled?: Ref<boolean>;
  teamCodeQrInputRef: Ref<HTMLInputElement | null>;
  watermark: WatermarkSettings;
  defaultAuthorName?: () => string;
  showMessage: ShowMessage;
  refreshLogicFlowCanvas: (message?: string) => void;
}

type SnapshotResult = string | { data?: string };

const waitForNextPaint = () => {
  return new Promise<void>((resolve) => {
    if (
      typeof window === "undefined" ||
      typeof window.requestAnimationFrame !== "function"
    ) {
      resolve();
      return;
    }
    window.requestAnimationFrame(() => resolve());
  });
};

const withDynamicGroupsHiddenForSnapshot = async <T>(
  logicFlowInstance: any,
  runner: () => Promise<T>,
): Promise<T> => {
  const graphModel = logicFlowInstance?.graphModel;
  const dynamicGroupModels = (graphModel?.nodes ?? []).filter(
    (node: any) => node?.type === "dynamic-group",
  );

  if (!dynamicGroupModels.length) {
    return runner();
  }

  const previousStates = dynamicGroupModels.map((model: any) => ({
    model,
    visible: model.visible,
  }));

  try {
    previousStates.forEach(({ model }) => {
      model.visible = false;
    });
    await waitForNextPaint();
    return await runner();
  } finally {
    previousStates.forEach(({ model, visible }) => {
      model.visible = visible;
    });
    await waitForNextPaint();
  }
};

function paintWatermark(
  ctx: CanvasRenderingContext2D,
  watermark: WatermarkSettings,
) {
  if (!watermark.text) return;
  const canvas = ctx.canvas;
  const rows = Math.max(1, Number(watermark.rows) || 1);
  const cols = Math.max(1, Number(watermark.cols) || 1);
  const angle = (Number(watermark.angle) * Math.PI) / 180;

  ctx.font = `${watermark.fontSize}px sans-serif`;
  ctx.fillStyle = watermark.color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  const rowStep = canvas.height / rows;
  const colStep = canvas.width / cols;

  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const x = (col + 0.5) * colStep;
      const y = (row + 0.5) * rowStep;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.fillText(watermark.text, 0, 0);
      ctx.restore();
    }
  }
}

const addWatermarkToImage = (
  base64: string,
  watermark: WatermarkSettings,
  sheetBounds?: { width: number; height: number },
  pages: PageRect[] = [{ left: 0, top: 0, right: 1, bottom: 1 }],
) => {
  return renderSheetPages(base64, pages, sheetBounds, (ctx) =>
    paintWatermark(ctx, watermark),
  );
};

export function renderWithLayers(lf: LogicFlow, graph: GraphDocument) {
  renderSavedGraph(lf, graph as Parameters<LogicFlow["render"]>[0]);
  for (const node of graph.nodes) {
    if (node.zIndex != null)
      lf.getNodeModelById(node.id)?.setZIndex?.(node.zIndex);
  }
}

export function focusImportedCards(
  lf: LogicFlow,
  box: ReturnType<typeof stackTeamCards>["addedBounds"],
) {
  const width = lf.graphModel?.width,
    height = lf.graphModel?.height;
  if (!width || !height) return;
  const w = box.right - box.left,
    h = box.bottom - box.top;
  const scale = Math.min(
    1,
    Math.max(0.2, Math.min((width - 32) / w, (height - 100) / h)),
  );
  lf.zoom(scale);
  const tr = lf.getTransform();
  lf.translate(
    Math.round((width - w * scale) / 2 - box.left * scale) - tr.TRANSLATE_X,
    Math.round(Math.max(64, (height - h * scale) / 2 + 18) - box.top * scale) -
      tr.TRANSLATE_Y,
  );
}

export function useToolbarImportExportCommands(
  options: UseToolbarImportExportCommandsOptions,
) {
  const {
    state,
    filesStore,
    logicFlowScope,
    importSource,
    teamCodeInput,
    teamCodeValidationEnabled,
    teamCodeQrInputRef,
    watermark,
    showMessage,
    refreshLogicFlowCanvas,
  } = options;

  const teamCodePreview = shallowRef<GraphDocument | null>(null);
  const teamCodePreviewLoading = ref(false);
  const comparisonData = shallowRef<TeamTemplateData | null>(null);
  const readingClipboard = ref(false);
  let importRevision = 0;
  let previewRevision = 0;
  let previewRequested = false;
  let cachedSource:
    | {
        code: string;
        validation: boolean;
        response: Promise<TeamBatchEntry["source"]>;
      }
    | undefined;

  const clearTeamCodePreview = () => {
    previewRevision += 1;
    previewRequested = false;
    teamCodePreview.value = null;
    comparisonData.value = null;
    teamCodePreviewLoading.value = false;
  };

  const resetTeamImport = () => {
    importRevision += 1;
    readingClipboard.value = false;
    cachedSource = undefined;
    clearTeamCodePreview();
    state.importingTeamCode = false;
    state.decodingTeamCodeQr = false;
  };

  watch(
    () => state.showImportDialog && importSource.value === "teamCode",
    (active) => {
      if (active) return;
      resetTeamImport();
      if (!state.showImportDialog) teamCodeInput.value = "";
    },
    { flush: "sync" },
  );
  watch(() => teamCodeInput.value.trim(), clearTeamCodePreview, {
    flush: "sync",
  });
  if (getCurrentScope()) onScopeDispose(resetTeamImport);

  const captureLogicFlowSnapshot = async (
    logicFlowInstance: any,
    retry = false,
  ): Promise<CapturedCanvas | null> => {
    let pageRects: PageRect[] = [];
    let continuousSnapshot = false;
    let coverSnapshot = false;
    if (
      !logicFlowInstance ||
      typeof logicFlowInstance.getSnapshotBase64 !== "function"
    ) {
      showMessage("error", "未找到 LogicFlow 实例，无法截图");
      return null;
    }

    let sheetBounds: DOMRect | undefined;
    let dojoPages = false;
    const captureWatermark = { ...watermark };
    await nextTick();
    await document.fonts?.ready;
    let overflows: CapturedCanvas["overflows"];
    const capture = () =>
      withDynamicGroupsHiddenForSnapshot<SnapshotResult>(
        logicFlowInstance,
        async () => {
          const graph = logicFlowInstance.graphModel;
          const nodes = graph?.nodes ?? [];
          overflows = collectTextOverflows(logicFlowInstance);
          if (captureWatermark.source === "author" && options.defaultAuthorName)
            captureWatermark.text = watermarkAuthorName(
              nodes,
              options.defaultAuthorName(),
            );
          const papers = nodes.filter(isOutputPaper);
          const hasPaper = papers.length > 0;
          const fullBleed =
            hasPaper ||
            nodes.some(
              (node: GraphDocument["nodes"][number]) =>
                node.properties?.templateBinding?.kind === "guide",
            );
          const image = await logicFlowInstance.getSnapshotBase64(
            undefined,
            undefined,
            {
              fileType: "png",
              backgroundColor: "#ffffff",
              partial: false,
              padding: fullBleed ? 0 : 20,
            },
          );
          if (hasPaper) {
            const visiblePapers = papers.filter(isVisibleOutputPaper);
            dojoPages =
              visiblePapers.length > 0 &&
              visiblePapers.every(
                (paper: { id: string }) =>
                  paper.id.startsWith("linkedPaper_") &&
                  !paper.id.startsWith("linkedPaper_long_"),
              );
            continuousSnapshot =
              visiblePapers.length === 1 &&
              visiblePapers[0].id.startsWith("linkedPaper_long_");
            const base = graph.rootEl?.querySelector(".lf-base");
            if (base?.getBBox) {
              sheetBounds = base.getBBox();
              pageRects = sheetRects(visiblePapers, sheetBounds);
              const page = pageRects[0];
              coverSnapshot =
                pageRects.length === 1 &&
                visiblePapers[0].id.startsWith("videoCover_") &&
                page.left === 0 &&
                page.top === 0 &&
                page.right === 1 &&
                page.bottom === 1;
            }
          }
          return image;
        },
      );

    const snapshotResult = await withSnapshotImageSources(
      logicFlowInstance,
      capture,
      retry,
    );
    const base64 =
      typeof snapshotResult === "string"
        ? snapshotResult
        : snapshotResult?.data;
    if (!base64) {
      showMessage("error", "未获取到截图数据");
      return null;
    }

    if (dojoPages && !pageRects.length) throw new Error("无法读取分页边界");
    return {
      images: await addWatermarkToImage(
        base64,
        captureWatermark,
        sheetBounds,
        dojoPages ? pageRects : undefined,
      ),
      paged: dojoPages,
      continuous: continuousSnapshot,
      cover: coverSnapshot,
      overflows,
    };
  };

  const captureGraph = async (graph?: GraphDocument, retry = false) => {
    if (!graph)
      return captureLogicFlowSnapshot(
        getLogicFlowInstance(logicFlowScope),
        retry,
      );
    const { withSnapshotGraph } = await import("@/utils/withSnapshotGraph");
    return withSnapshotGraph(graph, (lf) =>
      captureLogicFlowSnapshot(lf, retry),
    );
  };
  const snapshot = useSnapshotPreview(
    state,
    filesStore,
    captureGraph,
    (message) => showMessage("error", message),
    () => getLogicFlowInstance(logicFlowScope)?.graphModel?.nodes,
    useProblemSink()?.capture,
  );
  const prepareCapture = snapshot.open;
  const downloadPages = async () => {
    if (
      !state.previewImage ||
      snapshot.missingImages.value.length ||
      (!snapshot.multiple.value && snapshot.count.value <= 1)
    )
      return;
    await snapshot.run("打包", async () => {
      const selection = snapshot.chosen.value;
      const entries = await snapshot.archive();
      if (!entries.length || !state.previewVisible) return;
      const archive = await exportSheetZip(entries);
      if (!state.previewVisible || snapshot.chosen.value !== selection) return;
      const link = document.createElement("a");
      const url = URL.createObjectURL(archive);
      link.href = url;
      link.download = sheetZipFilename(selection.map((tab) => tab.name));
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 30000);
    });
  };
  const downloadImage = () => {
    if (
      !state.previewImage ||
      snapshot.busy.value ||
      snapshot.missingImages.value.length
    )
      return;
    const link = document.createElement("a");
    link.href = state.previewImage;
    link.download = snapshot.imageFilename.value;
    link.click();
    if (snapshot.count.value <= 1) state.previewVisible = false;
  };
  const handleClose = (done: () => void) => {
    snapshot.clear();
    done();
  };

  const handleExport = async () => {
    const { fileList, activeFileId } = filesStore;
    const flow = getLogicFlowInstance(logicFlowScope);
    const surface = ".onmyoji-flow-app, .yys-editor-embed";
    const editor = flow?.container?.closest(surface);
    const focused = editor?.ownerDocument.activeElement;
    const hasFocusedEditor =
      focused instanceof HTMLElement &&
      focused.closest(surface) === editor &&
      focused.matches(
        "input, textarea, select, [contenteditable]:not([contenteditable=false])",
      );
    const editingCanvasText = flow?.graphModel?.textEditElement;
    if (hasFocusedEditor || editingCanvasText) {
      if (hasFocusedEditor) focused.blur();
      // LogicFlow's inline text and label tools commit on a canvas click.
      if (editingCanvasText)
        flow.graphModel.eventCenter.emit(EventType.BLANK_CLICK, {});
      // Read after blur/composition and canvas edit handlers finish this turn.
      await nextTick();
      if (
        filesStore.fileList !== fileList ||
        filesStore.activeFileId !== activeFileId
      ) {
        showMessage("warning", "工作区或画布已切换，请重新导出 JSON");
        return;
      }
    }
    await filesStore.exportData();
  };

  const handlePreviewData = () => {
    filesStore.updateTab();

    setTimeout(async () => {
      try {
        const text = portableJSON(filesStore.workspaceDocument());
        state.previewDataContent = typeof text === "string" ? text : await text;
        state.showDataPreviewDialog = true;
      } catch (error) {
        console.error("生成预览数据失败:", error);
        showMessage("error", "数据预览失败");
      }
    }, 100);
  };

  const copyDataToClipboard = async () => {
    try {
      await navigator.clipboard.writeText(state.previewDataContent);
      showMessage("success", "已复制到剪贴板");
    } catch (error) {
      console.error("复制失败:", error);
      showMessage("error", "复制失败");
    }
  };

  const openImportDialog = () => {
    resetTeamImport();
    importSource.value = "json";
    teamCodeInput.value = "";
    if (teamCodeValidationEnabled) {
      teamCodeValidationEnabled.value = false;
    }
    if (options.openTeamInNewTab && options.preferNewTeamTab)
      options.openTeamInNewTab.value = options.preferNewTeamTab();
    state.showImportDialog = true;
  };

  const handleJsonImport = () => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json";
    input.onchange = (event) => {
      const target = event.target as HTMLInputElement;
      const file = target.files?.[0];
      if (file) {
        const reader = new FileReader();
        const originalList = filesStore.fileList;
        reader.onerror = () => showMessage("error", "工作区文件读取失败");
        reader.onload = async (loadEvent) => {
          try {
            const readerTarget = loadEvent.target as FileReader;
            const applyImport = filesStore.prepareImport(
              JSON.parse(readerTarget.result as string),
            );
            const hasContent = (graph?: unknown) => {
              const drawing = graph as GraphDocument | undefined;
              return !!(drawing?.nodes?.length || drawing?.edges?.length);
            };
            if (originalList !== filesStore.fileList) return;
            const live = getLogicFlowInstance(logicFlowScope)?.graphModel;
            if (
              originalList.length > 1 ||
              originalList.some(
                (tab) => tab.teamOutput || hasContent(tab.graphRawData),
              ) ||
              hasContent(live)
            ) {
              try {
                await confirmFlowAction({
                  title: "替换当前工作区？",
                  message: "导入会替换当前所有画布和撤销记录。",
                  action: "替换并导入",
                  cancel: "取消",
                  destructive: true,
                });
              } catch {
                return;
              }
              if (originalList !== filesStore.fileList) return;
            }
            applyImport();
            refreshLogicFlowCanvas("LogicFlow 画布已重新渲染（导入数据）");
          } catch (error) {
            console.error("Failed to import file", error);
            showMessage("error", "文件格式错误");
          }
        };
        reader.readAsText(file);
      }
      target.value = "";
    };
    input.click();
  };

  const triggerJsonFileImport = () => {
    state.showImportDialog = false;
    handleJsonImport();
  };

  const triggerTeamCodeQrImport = () => {
    teamCodeQrInputRef.value?.click();
  };

  const loadTeamCode = (code: string) => {
    const validation = !!teamCodeValidationEnabled?.value;
    if (cachedSource?.code === code && cachedSource.validation === validation)
      return cachedSource.response;
    const load = options.prepareTeamCodeImport
      ? fetchTeamCodeImportSource
      : convertTeamCodeToRootDocument;
    const response = validation
      ? load(code, { formationValidation: true })
      : load(code);
    cachedSource = { code, validation, response };
    void response.catch(() => {
      if (cachedSource?.response === response) cachedSource = undefined;
    });
    return response;
  };

  const prepareCard = async ({ source, code, title }: TeamBatchEntry) => {
    const cover = options.videoCover?.();
    if (cover) {
      const { data } = adaptTeamCodeDocument(source, code);
      return {
        graph: createTeamVideoCover(data, {
          ...cover,
          title: title?.trim() || cover.title,
        }),
        name:
          title?.trim() || cover.title?.trim() || data.teamName || "阵容封面",
        warnings: [] as string[],
        comparisonData: undefined,
      };
    }
    const prepared = await options.prepareTeamCodeImport?.(source, code);
    const doc = (prepared?.rootDocument ?? source) as RootDocument;
    const file = doc?.fileList?.[0];
    if (!file?.graphRawData || doc.fileList.length !== 1)
      throw new Error("阵容码需对应一张有效画布，原工作区已保留");
    return {
      graph: file.graphRawData as GraphDocument,
      name: file.name || file.label || "官方阵容码",
      warnings: prepared?.warnings ?? [],
      comparisonData: prepared?.comparisonData,
    };
  };

  const handleTeamCodePreview = async () => {
    if (
      !state.showImportDialog ||
      importSource.value !== "teamCode" ||
      state.importingTeamCode
    )
      return;
    const code = teamCodeInput.value.trim();
    if (!code) {
      showMessage("warning", "请先粘贴阵容码");
      return;
    }
    const revision = ++previewRevision;
    previewRequested = true;
    teamCodePreview.value = null;
    comparisonData.value = null;
    teamCodePreviewLoading.value = true;
    try {
      const source = await loadTeamCode(code);
      if (revision !== previewRevision) return;
      const card = await prepareCard({ source, code });
      if (revision === previewRevision) {
        teamCodePreview.value = card.graph;
        comparisonData.value = card.comparisonData ?? null;
      }
    } catch (error) {
      if (revision !== previewRevision) return;
      previewRequested = false;
      const message = error instanceof Error ? error.message : "阵容码预览失败";
      showMessage("error", message);
    } finally {
      if (revision === previewRevision) teamCodePreviewLoading.value = false;
    }
  };

  watch(
    [
      () => teamCodeValidationEnabled?.value,
      () => options.teamCodePreviewStyle?.(),
    ],
    () => {
      if (previewRequested) void handleTeamCodePreview();
    },
    { flush: "sync" },
  );

  // Finish every card before touching the current graph. Edits made since the
  // last autosave belong to the live editor, not the old copy in the tab.
  const applyCards = async (
    entries: TeamBatchEntry[],
    activeId: string,
    newTab: boolean,
    isCurrent: () => boolean,
  ) => {
    const cards: GraphDocument[] = [];
    const warnings = new Set<string>();
    let name = "";
    for (const entry of entries) {
      if (!isCurrent()) return false;
      const {
        graph: card,
        name: cardName,
        warnings: cardWarnings,
      } = await prepareCard(entry);
      name ||= cardName;
      const title = entry.title;
      if (!options.videoCover?.() && title?.trim()) {
        const edited = cloneTemplateValue(card);
        setCardTitle(edited, title.trim());
        cards.push(edited);
      } else cards.push(card);
      cardWarnings.forEach((w) => warnings.add(w));
    }
    return placeCards(cards, name, warnings, activeId, newTab, isCurrent);
  };

  const placeCards = async (
    cards: GraphDocument[],
    name: string,
    warnings: Set<string>,
    activeId: string,
    newTab: boolean,
    isCurrent: () => boolean,
    linked = false,
  ) => {
    if (!isCurrent()) return false;
    if (filesStore.activeFileId !== activeId)
      throw new Error("画布已经切换，请在目标画布重新导入");
    const lf = getLogicFlowInstance(logicFlowScope);
    const current: GraphDocument = { nodes: [], edges: [] };
    if (!newTab) {
      if (!lf) throw new Error("画布尚未就绪，请稍后重试");
      const raw = lf.getGraphRawData();
      current.nodes = raw.nodes.map((n) => ({
        ...n,
        zIndex: lf.getNodeModelById(n.id!)?.zIndex ?? n.zIndex,
      })) as GraphDocument["nodes"];
      current.edges = raw.edges;
    }
    const { graph, addedBounds } = stackTeamCards(
      current,
      cards,
      linked ? 0 : 24,
    );
    if (newTab) {
      if (!filesStore.addGraphTab) throw new Error("当前编辑器不支持新标签");
      filesStore.addGraphTab(
        graph,
        !linked && cards.length > 1
          ? name + " · " + cards.length + " 队"
          : name,
      );
      await nextTick();
      if (!isCurrent()) return true;
    } else if (lf) {
      try {
        renderWithLayers(lf, graph);
      } catch (error) {
        renderWithLayers(lf, current);
        throw error;
      }
    }
    if (lf) {
      const firstPaper = linked && cards[0].nodes[0];
      focusImportedCards(
        lf,
        firstPaper
          ? {
              ...addedBounds,
              bottom: addedBounds.top + firstPaper.properties.style.height,
            }
          : addedBounds,
      );
    }
    filesStore.updateTab();
    teamCodeInput.value = "";
    state.showImportDialog = false;
    showMessage(
      "success",
      linked
        ? `已生成 ${cards.length} 页，可在「导出图片」下载长图或分图`
        : cards.length === 1
          ? "阵容码导入成功"
          : `已生成 ${cards.length} 张阵容卡`,
    );
    warnings.forEach((w) => showMessage("warning", w));
    return true;
  };

  const runImport = async (
    load: () =>
      | Promise<TeamBatchEntry[]>
      | { pages: GraphDocument[]; title: string },
  ): Promise<boolean> => {
    if (state.importingTeamCode || state.decodingTeamCodeQr) return false;
    if (teamCodePreviewLoading.value) clearTeamCodePreview();
    const revision = importRevision;
    const isCurrent = () => revision === importRevision;
    const activeId = filesStore.activeFileId;
    const newTab = !!options.openTeamInNewTab?.value;
    state.importingTeamCode = true;
    try {
      const prepared = await load();
      if (!Array.isArray(prepared))
        return await placeCards(
          prepared.pages,
          prepared.title,
          new Set(),
          activeId,
          newTab,
          isCurrent,
          true,
        );
      return await applyCards(prepared, activeId, newTab, isCurrent);
    } catch (error) {
      if (!isCurrent()) return false;
      const message = error instanceof Error ? error.message : "阵容码导入失败";
      showMessage("error", message);
      return false;
    } finally {
      if (isCurrent()) state.importingTeamCode = false;
    }
  };

  const handleLinkedImport = (pages: GraphDocument[], title: string) =>
    runImport(() => ({ pages, title }));
  const handleTeamBatchImport = (entries: TeamBatchEntry[]) =>
    runImport(async () => entries);
  const handleTeamCodeImport = async () => {
    const code = teamCodeInput.value.trim();
    if (!code) {
      showMessage("warning", "请先粘贴阵容码");
      return;
    }
    await runImport(async () => [{ code, source: await loadTeamCode(code) }]);
  };

  const canPaste = () =>
    state.showImportDialog &&
    importSource.value === "teamCode" &&
    !state.importingTeamCode &&
    !state.decodingTeamCodeQr;

  const fillTeamCode = async (source: File[] | "clipboard") => {
    if (state.importingTeamCode || state.decodingTeamCodeQr) return;
    const revision = importRevision;
    const previous = teamCodeInput.value;
    const isCurrent = () =>
      revision === importRevision && teamCodeInput.value === previous;
    try {
      if (source === "clipboard") {
        state.decodingTeamCodeQr = true;
        readingClipboard.value = true;
        const input = await readTeamCodeClipboard();
        if (!isCurrent()) return;
        if (typeof input === "string") {
          teamCodeInput.value = input;
          showMessage("success", "已从剪贴板填入阵容码");
          return;
        }
        // Hand multiple images to the same batch preview as the file picker.
        state.decodingTeamCodeQr = false;
        source = input;
      }
      if (!source.length || options.handleMultipleTeamCodeQrFiles?.(source))
        return;
      state.decodingTeamCodeQr = true;
      const decodedTeamCode = await decodeTeamCodeFromQrImage(source[0]);
      if (!isCurrent()) return;
      teamCodeInput.value = decodedTeamCode;
      showMessage("success", "二维码识别成功，已填入阵容码");
    } catch (error) {
      if (!isCurrent()) return;
      showMessage(
        "error",
        error instanceof Error ? error.message : "二维码识别失败",
      );
    } finally {
      if (revision === importRevision) {
        state.decodingTeamCodeQr = false;
        readingClipboard.value = false;
      }
    }
  };

  const handleTeamCodeQrImport = async (event: Event) => {
    const input = event.target as HTMLInputElement | null;
    const files = Array.from(input?.files ?? []);
    if (input) input.value = "";
    await fillTeamCode(files);
  };

  const handleTeamCodePaste = async (event: ClipboardEvent) => {
    if (!canPaste() || event.defaultPrevented || !event.clipboardData) return;
    const images = pastedTeamImages(event.clipboardData);
    if (!images.length) return;
    event.preventDefault();
    await fillTeamCode(images);
  };

  const pasteTeamCodeFromClipboard = async () => {
    if (canPaste()) await fillTeamCode("clipboard");
  };

  return {
    handleExport,
    handlePreviewData,
    copyDataToClipboard,
    openImportDialog,
    triggerJsonFileImport,
    triggerTeamCodeQrImport,
    handleTeamCodeImport,
    handleTeamCodePreview,
    clearTeamCodePreview,
    teamCodePreview,
    comparisonData,
    teamCodePreviewLoading,
    handleTeamBatchImport,
    handleLinkedImport,
    handleTeamCodeQrImport,
    handleTeamCodePaste,
    pasteTeamCodeFromClipboard,
    readingClipboard,
    prepareCapture,
    snapshot,
    downloadPages,
    downloadImage,
    handleClose,
  };
}
