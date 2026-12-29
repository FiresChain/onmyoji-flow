import {
  computed,
  markRaw,
  shallowRef,
  toRaw,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
} from "vue";
import { confirmFlowAction } from "@/utils/flowConfirm";
import { getLogicFlowInstance, type LogicFlowScope } from "@/ts/useLogicFlow";
import { useGlobalMessage } from "@/ts/useGlobalMessage";
import type { EditorProblem } from "@/ts/useEditorProblems";
import type { useFilesStore } from "@/ts/useStore";
import type { GraphDocument, GraphNode } from "@/ts/schema";
import {
  formatRootDocumentValidationErrors,
  validateRootDocumentV1,
} from "@/ts/schema";
import { cloneTemplateValue, graphAsRoot } from "@/utils/teamTemplate";
import type { WorkspaceRoot } from "@/components/flow/TeamWorkspaceTree.vue";
import type { TeamEntrySource } from "@/utils/teamEntryEdit";
import type { TeamTemplate } from "@/types/teamTemplate";
import {
  dreamFlightId,
  isOriginalDesign,
  isRegularTheme,
} from "@/configs/originals";
import { defaultPvpTheme, getPvpTheme } from "@/configs/pvpThemes";
import { DEFAULT_TEAM_TEMPLATE_ID } from "@/configs/teamTemplates";
import {
  buildRegularGraph,
  showsRegularQr,
} from "@/utils/regularWorkspaceGraph";
import {
  buildDojoGraph,
  hasGroupedLongConfigs,
  hasLegacyConfigPages,
  hasLegacyGuideDetails,
  hasLegacyGuidePreface,
  projectLinkedResult,
} from "@/utils/dojoGraph";
import {
  buildGuideProjectGraph,
  guideEntries,
  reorderGuideEntry,
} from "@/utils/guideLab/guideProject";
import { restoreCanvasTransform } from "./useToolbarCanvasRefresh";
import { useWorkspaceHistory } from "./useWorkspaceHistory";
import type { GameEditContext } from "@/types/gameWorkspace";
import { prepareGameArtwork } from "@/utils/gameArtwork";
import { contentTextSource } from "@/utils/guideContentText";
import { readContentText, replaceContentText } from "@/utils/contentText";
import { useLongContent } from "./useLongContent";
import {
  collectLongPageEdits,
  restoreLongPageEdits,
} from "@/utils/longPageEdits";
import {
  currentLongContent,
  isRegularLongContent,
  placeLongContent,
  resetRegularContentEdits,
  selectLongContent,
  supportsLongContent,
} from "@/utils/longContent";
import type { ContentKind } from "@/types/longContent";
import { useLongSheetEdits } from "./useLongSheetEdits";
import {
  longSectionTarget,
  applyLongTextGeometry,
  beforeLongResize,
  withLongHeight,
  changedLongSources,
  emptyLongText,
  finishLongTextEvent,
  collapsibleLongText,
  prefaceId,
  measureSectionEvent,
  type SectionTarget,
} from "@/utils/longSectionCanvas";
import { refreshResizedAnchors } from "@/utils/nodeGeometry";
import { mergeDojoGraph, sameValue, type ThemeEdit } from "@/utils/dojoMerge";
import { dojoQrUrl } from "@/utils/dojoSources";
import {
  emptyDojo,
  emptyRegular,
  hasProjectContent,
} from "@/utils/dojoProject";
import { resolveTeamCodeFormation } from "@/utils/teamCodeProjection";
import {
  workspaceProject,
  teamOutputFor,
  teamOutputForContent,
  guideMergeBaseline,
} from "@/utils/guideDocument";
import {
  orderedGuideItems,
  guideBuildGroup,
  reorderGuideBlock,
} from "@/utils/guideOrder";
import { planTeamTransfer } from "@/utils/teamTransfer";
import type {
  DojoEntry,
  DojoInput,
  DojoProject,
  TeamTransfer,
} from "@/types/dojo";
import type { TeamPasteChoices } from "./useTeamPasteChoices";
import {
  type LinkedRole,
  detectLinkedRole,
  hasDojoAlternatives,
  hasLinkedBuild,
} from "@/utils/linkedTeams";
import { looksLikeTeamCode } from "@/utils/teamCodeClipboard";
import { preparePastedImage, insertPastedImage } from "@/utils/pastedImageNode";
import { bounds, forEachPoint } from "@/utils/teamCardLayout";
import {
  createTeamCodeBatchDecoder,
  decodeTeamCodeFromQrImage,
} from "@/utils/teamCodeService";
import {
  focusImportedCards,
  renderWithLayers,
} from "./useToolbarImportExportCommands";

const emptyGraph = (): GraphDocument => ({ nodes: [], edges: [] });
const graphOf = (file?: { graphRawData?: unknown }) =>
  (file?.graphRawData as GraphDocument) ?? emptyGraph();
const sourceId = (node: GraphNode) =>
  node.properties?.meta?.dojoEntryId ?? node.properties?.meta?.teamCardId;
const showsQr = (project: DojoProject) =>
  project.layout === "dojo" ? project.showQr : showsRegularQr(project);
const cleanLabel = (value: string) => value.replace(/<[^>]*>/g, "").trim();
function ordinaryEntries(graph: GraphDocument) {
  const cards = new Map<string, string>();
  for (const n of graph.nodes) {
    const id = n.properties?.meta?.teamCardId;
    if (!id) continue;
    const binding = n.properties.templateBinding;
    if (!cards.has(id)) cards.set(id, "阵容 " + (cards.size + 1));
    if (
      (binding?.kind === "text" && binding.field === "teamName") ||
      (binding?.kind === "guide" && binding.field === "title")
    ) {
      const title = cleanLabel(n.properties.text?.content ?? "");
      if (title) cards.set(id, title);
    }
  }
  return Array.from(cards, ([id, title]) => ({ id, title }));
}
function projectGraph(
  project: DojoProject,
  images: ReadonlyMap<string, string>,
  live?: GraphDocument,
  retainedCaptions?: ReadonlySet<string>,
): GraphDocument {
  if (!hasProjectContent(project)) return emptyGraph();
  // The saved layout is the merge baseline. Inline geometry changes use it on
  // both sides so they never migrate half of an old drawing.
  if (
    live &&
    project.guide &&
    live.nodes.some((n) =>
      n.id.startsWith("guide_" + project.guide!.id + "_cover_"),
    )
  ) {
    const old = buildGuideProjectGraph(guideMergeBaseline(project.guide));
    if (!project.entries.length) return old;
    const codes = projectGraph(
      { ...project, guide: undefined },
      images,
      live,
      retainedCaptions,
    );
    return {
      nodes: [...old.nodes, ...codes.nodes],
      edges: [...old.edges, ...codes.edges],
    };
  }
  const paper = live?.nodes.find((n) =>
    n.id.startsWith("linkedPaper_long_dojo_"),
  );
  const paperMeta = paper?.properties.meta;
  const firstPage =
    !paper && live?.nodes.find((n) => n.id.startsWith("linkedPaper_dojo_"));
  const savedRows =
    paperMeta?.buildRowLayout ??
    (paperMeta?.centeredBuilds ? "centered" : "stacked");
  const graph =
    project.layout === "dojo"
      ? buildDojoGraph(project, images, {
          retainedCaptions,
          legacyBuildRows:
            project.longEdition === "article" &&
            paper &&
            savedRows !== "inline-souls"
              ? savedRows
              : undefined,
          legacyLongLayout: !!paper && !paper.properties.meta?.matchupGuide,
          pvpEdition: paper
            ? (paperMeta?.pvpArtLayout ?? "legacy")
            : firstPage
              ? (firstPage.properties.meta?.pvpArtLayout ?? "studio")
              : undefined,
          legacyConfigPages: !!live && hasLegacyConfigPages(project, live),
          legacyDetails: !!live && hasLegacyGuideDetails(live),
          legacyGuidePreface: !!live && hasLegacyGuidePreface(live),
          legacyGroupedConfigs:
            project.dojoLayout === "long" &&
            !!live &&
            hasGroupedLongConfigs(live),
        }).graph
      : buildRegularGraph(project, images, live);
  const origin = project.origin;
  if (origin) {
    const shift = (point: { x: number; y: number }) => {
      point.x += origin.x;
      point.y += origin.y;
    };
    for (const node of graph.nodes) {
      node.x! += origin.x;
      node.y! += origin.y;
      forEachPoint(node, shift);
    }
    for (const edge of graph.edges) forEachPoint(edge, shift);
  }
  return graph;
}

type Candidate = {
  filename: string;
  code: string;
  original?: File;
  existing: DojoEntry[];
  duplicate: boolean;
};

type WorkspaceOptions = {
  pasteChoices: TeamPasteChoices;
  store: ReturnType<typeof useFilesStore>;
  scope: LogicFlowScope;
  showTree: () => void;
  focusCanvas: () => void;
};

export function useDojoWorkspace({
  pasteChoices,
  store,
  scope,
  showTree,
  focusCanvas,
}: WorkspaceOptions) {
  const { showMessage } = useGlobalMessage();
  const instance = () => getLogicFlowInstance(scope);
  const current = computed(() => store.getTab(store.activeFileId));
  // A blank tab already has a complete preset. Persist it on the first change
  // or import so reopening a file never depends on the current default.
  const project = computed(
    () => workspaceProject(current.value?.teamOutput) ?? emptyRegular(),
  );
  const selected = ref("");
  const pasteNew = ref(false);
  const busy = ref(false);
  const progress = ref("");
  const failures = ref<string[]>([]);
  const sources = store.teamSources;
  const qrProblems = computed<EditorProblem[]>(() => {
    const p = project.value;
    if (!showsQr(p) || !p.entries.length) return [];
    const graph = graphOf(current.value);
    const images = sources.urls(p, graph, false);
    const codes = new Map<string, string>();
    const content = new Map<string, string>();
    for (const node of graph.nodes) {
      const id = sourceId(node);
      const meta = node.properties.meta;
      if (!id || meta?.visible === false) continue;
      if (dojoQrUrl(node)) codes.set(id, node.id);
      else if (
        !meta?.dojoShared &&
        node.type !== "dynamic-group" &&
        !content.has(id)
      )
        content.set(id, node.id);
    }
    const problems: EditorProblem[] = [];
    for (const entry of p.entries) {
      const { id, title } = entry;
      const nodeId = codes.get(id);
      if (nodeId && (entry.edited || hasDojoAlternatives(entry))) {
        problems.push({
          id: `qr-edited-${id}`,
          entryId: id,
          nodeId,
          severity: "warning",
          message: `「${title}」的原二维码可能与当前阵容不同`,
          hint: "扫码得到的是原阵容。",
        });
      } else if (!images.has(id) && (entry.fingerprint || entry.qrModules)) {
        problems.push({
          id: `qr-missing-${id}`,
          entryId: id,
          nodeId: content.get(id),
          severity: "warning",
          message: `「${title}」缺少原二维码`,
          hint: "此阵容会照常显示和导出。",
        });
      }
    }
    return problems;
  });
  const decode = createTeamCodeBatchDecoder();
  let pending: AbortController | undefined;
  let confirmingPresentation = false;
  let confirmingTransfer = false;
  let canvasRevision = 0;
  const selectionByFile = new Map<string, string>();
  const roots = computed<WorkspaceRoot[]>(() =>
    store.visibleFiles.map((file) => {
      const saved = workspaceProject(file.teamOutput);
      const dojo = saved?.layout === "dojo";
      const entries = (saved?.entries ?? []).map((e) => ({
        id: e.id,
        title: e.title || "未命名阵容",
        role: dojo ? e.role : undefined,
        filename: e.filename,
        configSize:
          dojo && e.role === "config"
            ? (e.source as TeamEntrySource).formation.members.filter(
                (m) => m.index && m.occupied,
              ).length
            : undefined,
        canConfigure: hasLinkedBuild(e.source) && !hasDojoAlternatives(e),
        managed: true,
      }));
      const ids = new Set(entries.map((e) => e.id));
      const legacy = dojo
        ? []
        : ordinaryEntries(graphOf(file)).filter((e) => !ids.has(e.id));
      const rows: WorkspaceRoot["entries"] = [
        ...entries,
        ...(saved?.guide
          ? guideEntries(saved.guide).map((row) => ({
              ...row,
              ...(row.focusItem.kind === "build"
                ? {
                    configGroup: guideBuildGroup(
                      saved,
                      row.id,
                      row.focusItem.index,
                    ),
                  }
                : {}),
            }))
          : []),
      ];
      return {
        id: file.id,
        label: file.label,
        dojo,
        entries: dojo
          ? (["battle", "config"] as const).flatMap((role) =>
              orderedGuideItems(
                saved,
                role,
                rows.filter((row) => row.role === role),
                (row) => row.id,
              ),
            )
          : [...legacy, ...rows],
      };
    }),
  );
  const summary = computed(() => {
    const p = project.value;
    if (p.layout !== "dojo" || !hasProjectContent(p)) return;
    return projectLinkedResult(p);
  });
  // Canvas edits can precede autosave. Reuse the captured undo frame for the
  // tree, and the saved graph on file changes, without another serialization.
  const layers = shallowRef<readonly GraphNode[]>([]);
  function readLayers(graph: GraphDocument) {
    layers.value = toRaw(graph.nodes);
  }
  watch(
    () => current.value?.graphRawData,
    () => readLayers(graphOf(current.value)),
    {
      immediate: true,
      flush: "sync",
    },
  );
  function choose(id: string) {
    selected.value = id;
    if (id) selectionByFile.set(store.activeFileId, id);
  }
  function clicked({ data }: { data: GraphNode }) {
    const id = sourceId(data);
    if (id) choose(id);
  }
  function locate(id: string) {
    const lf = instance();
    if (!lf || !id) return;
    const nodes = lf.getGraphRawData().nodes as GraphNode[];
    const related = nodes.filter(
      (n) => sourceId(n) === id && n.properties.meta?.visible !== false,
    );
    const content = related.filter((n) => !n.properties.meta?.dojoShared);
    const box = bounds({
      nodes: content.length ? content : related,
      edges: [],
    });
    if (!box) {
      showMessage("info", "这项在当前画布上没有可定位的内容");
      return;
    }
    const paper = nodes.find(
      (n) =>
        n.id?.startsWith("linkedPaper_") &&
        n.y !== undefined &&
        Math.abs((box.top + box.bottom) / 2 - n.y) <=
          n.properties.style.height / 2,
    );
    if (paper) {
      const full = bounds({ nodes: [paper], edges: [] });
      if (full) {
        box.left = Math.min(box.left, full.left);
        box.right = Math.max(box.right, full.right);
        if (paper.id.startsWith("linkedPaper_long_")) {
          // Show the cover and the first lineup on entry. Later tree clicks
          // frame one section, never the full scroll at an unreadable scale.
          box.top =
            paper.properties.meta?.dojoEntryId === id
              ? full.top
              : Math.max(full.top, box.top - 40);
          box.bottom = Math.min(full.bottom, box.bottom + 54, box.top + 1480);
        } else if (paper.properties.meta?.dojoEntryId === id) {
          box.top = Math.min(box.top, full.top);
          box.bottom = Math.max(box.bottom, full.bottom);
        }
      }
    }
    choose(id);
    lf.clearSelectElements();
    focusImportedCards(lf, box);
  }
  function locateSection(section: SectionTarget) {
    const lf = instance();
    if (!lf || project.value.dojoLayout !== "long") return;
    const target = longSectionTarget(
      lf.getGraphRawData().nodes as GraphNode[],
      section,
    );
    if (!target) {
      showMessage("info", "当前画布没有可定位的区块");
      return;
    }
    lf.clearSelectElements();
    lf.selectElementById(target.id, false, false);
    focusImportedCards(lf, target.box);
    lf.graphModel?.eventCenter?.emit(measureSectionEvent, { id: target.id });
    store.updateTab();
    return target.id;
  }
  function cancel() {
    pending?.abort();
    pending = undefined;
    busy.value = false;
    progress.value = "";
  }
  watch(
    [() => store.activeFileId, () => store.fileList],
    ([id]) => {
      canvasRevision++;
      pasteNew.value = false;
      cancel();
      failures.value = [];
      const list = roots.value.find((root) => root.id === id)?.entries;
      selected.value =
        list?.find((e) => e.id === selectionByFile.get(id))?.id ??
        list?.find((e) => e.role === "battle")?.id ??
        list?.[0]?.id ??
        "";
    },
    { flush: "sync" },
  );
  onMounted(() => {
    instance()?.on("node:click", clicked);
  });
  onBeforeUnmount(() => {
    canvasRevision++;
    cancel();
    instance()?.off("node:click", clicked);
  });
  async function activate(id: string, entryId?: string) {
    pasteNew.value = false;
    if (!store.getTab(id)) return;
    if (store.activeFileId !== id) {
      // The synchronous tab watcher must reveal the clicked row immediately.
      // Restoring the previous row first can move the tree between two clicks.
      if (entryId) selectionByFile.set(id, entryId);
      store.setActiveFile(id);
    }
    if (entryId) {
      focusCanvas();
      await nextTick();
      if (store.activeFileId === id) locate(entryId);
    }
  }
  const content = useLongContent(
    () =>
      currentLongContent(
        project.value,
        current.value ? snapshot(current.value) : emptyGraph(),
      ),
    (items) => {
      const active = project.value;
      if (busy.value || !supportsLongContent(active))
        throw new Error("请在常规倚梦飞行或 PVP 长图中使用常用内容");
      const regularContent = isRegularLongContent(active)
        ? new Set(items.map((item) => item.kind))
        : undefined;
      commit(
        items.reduce(selectLongContent, active),
        undefined,
        regularContent,
      );
    },
    () => {
      const active = project.value;
      const id = current.value?.id;
      if (id && supportsLongContent(active))
        return `${active.layout === "dojo" ? "dojo" : dreamFlightId}:${id}`;
    },
  );
  function create(dojo: boolean) {
    store.addGraphTab(
      emptyGraph(),
      undefined,
      content.newProject(dojo ? emptyDojo() : emptyRegular()),
    );
    showTree();
  }
  function report(error: unknown) {
    showMessage(
      "error",
      error instanceof Error ? error.message : "阵容排版失败，已保留原画布",
    );
  }
  type WorkspaceFile = NonNullable<ReturnType<typeof store.getTab>>;

  // The active tab can have edits that have not reached autosave yet.
  function snapshot(file: WorkspaceFile): GraphDocument {
    if (file.id !== store.activeFileId) return graphOf(file);
    const lf = instance();
    if (!lf) throw new Error("请等待画布初始化");
    const raw = lf.getGraphRawData();
    return {
      nodes: raw.nodes.map((node) => ({
        ...node,
        zIndex: lf.getNodeModelById(node.id!)?.zIndex ?? node.zIndex,
      })) as GraphNode[],
      edges: raw.edges,
    };
  }

  function prepareLayout(
    file: WorkspaceFile,
    next: DojoProject,
    options: {
      gameEdit?: GameEditContext;
      keepDrawing?: boolean;
      resize?: { id: string; y?: number };
      themeEdits?: Set<ThemeEdit>;
      removedLayers?: string[];
      regularContent?: ReadonlySet<ContentKind>;
    } = {},
  ) {
    const live = snapshot(file);
    const previous = workspaceProject(file.teamOutput);
    const retainedCaptions = new Set(
      live.nodes.flatMap((n) => {
        const id = n.properties.meta?.dojoEntryId;
        return id && n.id.endsWith("_qrCaption") ? [id] : [];
      }),
    );
    // Compare edits against the grouped layout when loading an older long image.
    const previousImages = previous ? sources.urls(previous, live) : new Map();
    const previousGraph = previous
      ? projectGraph(previous, previousImages, live, retainedCaptions)
      : emptyGraph();
    if (!hasProjectContent(previous) && !next.origin) {
      const area = bounds(live);
      if (area) next.origin = { x: area.left, y: Math.ceil(area.bottom + 24) };
    }
    if (previous) sources.carry(previous, next, previousImages);
    const images = sources.urls(next);
    // Older long sheets had a visible notice but no preface switch. Preserve
    // it as a hidden, editable preface on the first explicit layout change.
    const notice =
      !options.keepDrawing &&
      next.dojoLayout === "long" &&
      !live.nodes.some((n) => n.id === prefaceId)
        ? live.nodes.find((n) => n.id === "dojo_long_page_noticeText")
        : undefined;
    if (notice && !emptyLongText(notice.properties.text)) {
      next = {
        ...next,
        longSections: { preface: false, ...next.longSections },
        prefaceHeight: next.prefaceHeight ?? notice.properties.style.height,
      };
    }
    // A new blank tab owns a copy of its defaults. Once rendered, the
    // generated image and text nodes become the only source for that copy.
    const pendingContent =
      next.dojoLayout === "long" && hasProjectContent(next)
        ? next.pendingLongContent
        : undefined;
    if (pendingContent) {
      next = { ...next };
      delete next.pendingLongContent;
    }
    const switchingLayout =
      previous?.layout === "dojo" &&
      next.layout === "dojo" &&
      previous.dojoLayout !== next.dojoLayout &&
      hasProjectContent(next);
    const leavingLong =
      switchingLayout && previous.dojoLayout === "long"
        ? collectLongPageEdits(previousGraph, live)
        : undefined;
    const returning =
      switchingLayout && next.dojoLayout === "long"
        ? previous.longPageEdits
        : undefined;
    if (leavingLong || returning) {
      next = { ...next };
      if (leavingLong?.edits) next.longPageEdits = leavingLong.edits;
      else delete next.longPageEdits;
    }
    let output = teamOutputFor(next, file.teamOutput);
    next = workspaceProject(output);
    const drawing =
      options.keepDrawing || next.layout !== "dojo" ? live : undefined;
    let proposal = projectGraph(next, images, drawing, retainedCaptions);
    const reset =
      next.dojoLayout === "long" &&
      previous?.longBodyHeights &&
      next.longBodyHeights
        ? changedLongSources(
            previousGraph,
            live,
            proposal,
            next.longBodyHeights,
          )
        : undefined;
    if (reset?.size) {
      const heights = { ...next.longBodyHeights };
      for (const id of reset) delete heights[id];
      output = teamOutputFor(
        { ...next, longBodyHeights: heights },
        file.teamOutput,
      );
      next = workspaceProject(output);
      proposal = projectGraph(next, images, drawing, retainedCaptions);
    }
    const edited = options.resize
      ? beforeLongResize(previousGraph, live, options.resize)
      : options.regularContent
        ? resetRegularContentEdits(previousGraph, live, options.regularContent)
        : (leavingLong?.live ?? live);
    const artwork =
      options.gameEdit && previous
        ? prepareGameArtwork(
            previous,
            next,
            previousGraph,
            edited,
            proposal,
            options.gameEdit,
          )
        : { previous: previousGraph, live: edited };
    const graph = mergeDojoGraph(
      artwork.previous,
      artwork.live,
      proposal,
      reset,
      {
        resetThemeArt: !!options.themeEdits && previous?.theme !== next.theme,
        switchingLayout,
        themeEdits: options.themeEdits,
        removedLayers: options.removedLayers,
      },
    );
    if (returning) restoreLongPageEdits(graph, returning);
    if (notice?.properties.text) {
      const preface = graph.nodes.find((n) => n.id === prefaceId);
      if (preface) preface.properties.text = { ...notice.properties.text };
    }
    if (pendingContent) placeLongContent(graph, pendingContent, next.theme);
    validateGraph(graph);
    return { file, previous, live, next, output, graph };
  }

  function validateGraph(graph: GraphDocument) {
    const check = validateRootDocumentV1(graphAsRoot(graph));
    if (!check.valid)
      throw new Error(formatRootDocumentValidationErrors(check.errors));
  }

  type Layout = ReturnType<typeof prepareLayout>;
  function renderUpdate(
    file: WorkspaceFile,
    live: GraphDocument,
    graph: GraphDocument,
    refocus = false,
    updateAnchors = false,
  ) {
    const lf = instance();
    if (!lf || file !== current.value) throw new Error("目标画布已切换");
    const transform = lf.getTransform();
    try {
      renderWithLayers(lf, graph);
      if (updateAnchors) refreshResizedAnchors(lf, live, graph);
    } catch (error) {
      renderWithLayers(lf, live);
      restoreCanvasTransform(lf, transform);
      throw error;
    }
    if (!refocus) restoreCanvasTransform(lf, transform);
  }

  const history = useWorkspaceHistory({
    onFrame: readLayers,
    instance,
    snapshot,
    current: () => current.value,
    blocked: () => busy.value || sheetEdits.dragging(),
    report,
    restore(file, live, frame) {
      sheetEdits.cancel();
      instance()?.clearSelectElements();
      renderUpdate(file, live, frame.graph);
      file.teamOutput = frame.output;
      store.restoreAutomaticName(file, frame.title);
      store.updateTab(file.id);
      const items =
        roots.value.find((root) => root.id === file.id)?.entries ?? [];
      if (!items.some((item) => item.id === selected.value))
        choose(items[0]?.id ?? "");
    },
  });
  const sheetEdits = useLongSheetEdits<Layout>({
    current,
    project,
    instance,
    report,
    save: store.updateTab,
    prepare: (file, next, resize) =>
      prepareLayout(file, next, { keepDrawing: true, resize }),
    updateLongGeometry,
    remove: (layout) => applyLayout(layout, undefined, { fromDeletion: true }),
    record: (replace = false) => history.record(undefined, replace),
  });
  function applyLayout(
    layout: Layout,
    focus?: string,
    {
      departure,
      fromDeletion,
    }: { departure?: Layout; fromDeletion?: boolean } = {},
  ) {
    const { file, previous, live, next, graph } = layout;
    if (!fromDeletion && !departure) history.record(live);
    renderUpdate(file, live, graph, !!focus, next.dojoLayout === "long");
    // Publish the two validated layouts only after rendering has succeeded.
    if (departure) {
      departure.file.teamOutput = markRaw(departure.output);
      departure.file.graphRawData = departure.graph;
      if (selectionByFile.get(departure.file.id) === focus)
        selectionByFile.delete(departure.file.id);
    }
    file.teamOutput = markRaw(layout.output);
    if (
      !hasProjectContent(previous) &&
      !live.nodes.length &&
      !live.edges.length &&
      hasProjectContent(next)
    ) {
      const title =
        next.title.trim() || next.entries[0]?.title || next.guide?.draft.title;
      if (title) store.nameFromFirstTeam(file.id, title);
    }
    const target = focus ?? selected.value;
    const items =
      roots.value.find((root) => root.id === file.id)?.entries ?? [];
    if (target && items.some((e) => e.id === target)) {
      choose(target);
      if (focus) locate(focus);
    } else choose(items[0]?.id ?? "");
    store.updateTab(file.id);
    if (departure) history.moved(departure.file, file);
    else history.record();
    sheetEdits.remeasureAfterLayout(layout);
  }
  function commit(
    next: DojoProject,
    focus?: string,
    regularContent?: ReadonlySet<ContentKind>,
  ) {
    const file = current.value;
    if (!file) throw new Error("请等待画布初始化");
    if (
      !hasProjectContent(workspaceProject(file.teamOutput)) &&
      !hasProjectContent(next)
    ) {
      file.teamOutput = markRaw(teamOutputFor(next));
      store.updateTab(file.id);
      history.record();
      return;
    }
    applyLayout(prepareLayout(file, next, { regularContent }), focus);
  }

  function updateLongGeometry(layout: Layout) {
    const lf = instance();
    const { file, live, graph } = layout;
    if (!lf || current.value !== file) return;
    try {
      applyLongTextGeometry(lf, live, graph);
    } catch (e) {
      renderUpdate(file, live, live);
      throw e;
    }
    file.teamOutput = markRaw(layout.output);
    store.updateTab(file.id);
  }

  function checkConfigTeams(next: DojoProject) {
    if (next.layout !== "dojo") return;
    for (const entry of next.entries) {
      if (entry.role === "config" && !hasLinkedBuild(entry.source))
        throw new Error(
          "「" + entry.title + "」需要至少一位启用御魂配置的式神。",
        );
    }
  }

  // The two inspectors edit one drawing. Local changes keep the loaded
  // edition and the exact viewport, including on older long sheets.
  function saveGame(
    previous: DojoProject,
    next: DojoProject,
    gameEdit?: GameEditContext,
  ) {
    const file = current.value;
    if (!file || busy.value || previous !== workspaceProject(file.teamOutput))
      throw new Error("画布或阵容已变更，请重新选择。");
    if (previous === next) return;
    checkConfigTeams(next);
    const layout = prepareLayout(file, next, { keepDrawing: true, gameEdit });
    applyLayout(layout);
  }

  // Copy-only changes use the live layer. A full template render here would
  // also recompute fitted type sizes and overwrite older artwork.
  function saveContentText(node: GraphNode, value: string) {
    const file = current.value;
    const lf = instance();
    const model = lf?.getNodeModelById(node.id);
    if (
      !file ||
      !lf ||
      !model ||
      busy.value ||
      model.type !== "textNode" ||
      !sameValue(model.properties.text, node.properties.text)
    )
      throw Error("这段文字已变化，请重新选择。");
    const text = node.properties.text ?? { content: "", rich: false };
    if (readContentText(text) === value) return;
    const previous = project.value;
    const source = file.teamOutput && contentTextSource(previous, node);
    const next = source?.update(value);
    let output = file.teamOutput;
    if (output && next && next !== previous) {
      // The new title can change the generated height before the browser
      // measures it. Keep the displayed baseline for the first resize.
      const baseline =
        previous.layout === "dojo" &&
        previous.dojoLayout === "long" &&
        node.id === "dojo_long_page_heading" &&
        !previous.longTextHeights?.heading
          ? withLongHeight(next, node.id, model.height)
          : next;
      output = teamOutputForContent(baseline, output);
    }
    // Copies on other pages follow the shared source only if the author
    // didn't give that page its own wording.
    const changed = new Map([[node.id, replaceContentText(text, value)]]);
    if (
      source &&
      next !== previous &&
      (previous.layout === "cover" || previous.dojoLayout === "pages")
    ) {
      for (const item of lf.graphModel.nodes) {
        if (item.id === node.id || item.type !== "textNode") continue;
        if (previous.layout === "dojo" && !item.properties.meta?.dojoShared)
          continue;
        const field = contentTextSource(previous, item.getData() as GraphNode);
        if (!field || field.key !== source.key) continue;
        const old = item.properties.text;
        if (old && readContentText(old) === source.value)
          changed.set(item.id, replaceContentText(old, value));
      }
    }
    history.record();
    sheetEdits.measureBeforeCopy(model);
    for (const [id, updated] of changed)
      lf.setProperties(id, { text: updated });
    if (output && output !== file.teamOutput) file.teamOutput = markRaw(output);
    if (collapsibleLongText(node.id, model.properties.meta))
      lf.graphModel.eventCenter.emit(finishLongTextEvent, { model });
    store.updateTab(file.id);
    // TextNode measures wrapping on the next Vue flush. Record the changed
    // words and the resulting reflow together, exactly once.
    void nextTick(() => {
      if (file === current.value && lf.getNodeModelById(node.id) === model)
        history.record();
    });
  }

  function saveDojo(previous: DojoProject, next: DojoProject) {
    if (
      busy.value ||
      previous !== workspaceProject(current.value?.teamOutput) ||
      previous.layout !== "dojo" ||
      next.layout !== "dojo"
    )
      throw new Error("攻略已变更，请重新打开。");
    checkConfigTeams(next);
    // Validate, merge and render the complete set exactly once.
    commit(next);
  }

  // Reconstruct the original template value on demand. Local artwork may
  // differ from the business source. This does not render or modify the sheet.
  function generatedLayer(id: string) {
    const file = current.value;
    if (!file?.teamOutput) throw Error("找不到原阵容。");
    const live = snapshot(file);
    const p = project.value;
    const graph = projectGraph(p, sources.urls(p, live, false), live);
    return graph.nodes.find((node) => node.id === id);
  }
  function detachLayer(node: GraphNode) {
    const file = current.value,
      lf = instance();
    const model = lf?.getNodeModelById(node.id);
    if (
      !file ||
      !lf ||
      !model ||
      busy.value ||
      !sameValue(model.getData(), node)
    )
      return false;
    history.record();
    lf.setProperties(node.id, {
      meta: { ...node.properties.meta, independentContent: true },
    });
    store.updateTab(file.id);
    history.record();
    return true;
  }

  function saveEntry(entry: DojoEntry) {
    const p = workspaceProject(current.value?.teamOutput);
    if (busy.value || !p?.entries.some((e) => e.id === entry.id))
      throw new Error("阵容已变更，请重新打开。");
    if (
      p.layout === "dojo" &&
      entry.role === "config" &&
      !hasLinkedBuild(entry.source)
    )
      throw new Error("配置码需要至少一位启用御魂配置的式神。");
    const entries = p.entries.map((e) => (e.id === entry.id ? entry : e));
    commit({ ...p, entries });
    choose(entry.id);
  }

  async function transfer(request: TeamTransfer) {
    if (busy.value || confirmingTransfer) return;
    const from = store.getTab(request.fromRoot);
    const to = store.getTab(request.toRoot);
    if (!from?.teamOutput || !to || !from.visible || !to.visible) return;
    const source = workspaceProject(from.teamOutput);
    const previousTarget = workspaceProject(to.teamOutput);
    const target = previousTarget ?? emptyRegular();
    const active = store.activeFileId;
    try {
      // Dropping on a section heading means the end of the whole section,
      // including entries originating from the other input format.
      if (from === to && source.order && !request.anchorId) {
        const entry = source.entries.find((row) => row.id === request.entryId);
        if (entry && (!request.role || request.role === entry.role)) {
          const ids = source.order[entry.role];
          const last = ids[ids.length - 1];
          if (!last || last === entry.id) return;
          request = {
            ...request,
            role: entry.role,
            anchorId: last,
            side: "after",
            buildGroup: true,
          };
        }
      }
      if (
        from === to &&
        source.layout === "dojo" &&
        request.anchorId &&
        request.side
      ) {
        const { entryId, anchorId, side } = request;
        const keys = source.guide?.keys;
        const standalone =
          keys?.onmyoji.includes(entryId) ||
          (!request.buildGroup &&
            keys?.builds.includes(entryId) &&
            keys.builds.includes(anchorId));
        let moved: DojoProject | undefined;
        if (standalone && source.guide) {
          const guide = reorderGuideEntry(
            source.guide,
            entryId,
            anchorId,
            side,
          );
          if (!guide) return;
          moved = { ...source, guide };
          if (keys?.builds.includes(entryId) && source.order) {
            // Single-card moves retain the pre-existing page boundaries.
            let i = 0;
            const order = source.order;
            const config = order.config.map((id) =>
              keys.builds.includes(id) ? guide.keys.builds[i++] : id,
            );
            moved.order = {
              ...order,
              config,
              starts: order.starts?.map(
                (id) => config[order.config.indexOf(id)],
              ),
            };
          }
        } else moved = reorderGuideBlock(source, request);
        if (moved) {
          if (active !== from.id) await activate(from.id);
          if (
            current.value !== from ||
            workspaceProject(from.teamOutput) !== source ||
            busy.value
          )
            return;
          commit(moved, entryId);
          return;
        }
        if (
          !source.entries.some(
            (e) => e.id === entryId && e.role !== request.role,
          )
        )
          return;
      }
      if (!source.entries.some((e) => e.id === request.entryId)) return;
      const plan = planTeamTransfer(source, target, request);
      if (!plan) return;
      // Read the source first. It may hold the only embedded copy of a QR.
      const departure =
        from === to ? undefined : prepareLayout(from, plan.source);
      const arrival = prepareLayout(to, plan.destination);
      if (departure) {
        if (active === from.id) history.record(departure.live);
        if (active === to.id) history.record(arrival.live);
        const affected = [from, to].filter(history.hasChanges);
        if (affected.length) {
          const revision = canvasRevision;
          confirmingTransfer = true;
          try {
            await confirmFlowAction({
              title: "移动阵容并清除撤销记录",
              message: `移动后，${affected.map(({ label }) => `「${label}」`).join("和")}的撤销与重做记录将被清除。`,
              action: "继续移动",
              cancel: "取消",
              destructive: true,
            });
          } catch {
            return;
          } finally {
            confirmingTransfer = false;
          }
          if (
            revision !== canvasRevision ||
            !sameValue(snapshot(from), departure.live) ||
            !sameValue(snapshot(to), arrival.live)
          )
            return;
        }
      }
      if (
        busy.value ||
        active !== store.activeFileId ||
        store.getTab(from.id) !== from ||
        store.getTab(to.id) !== to ||
        workspaceProject(from.teamOutput) !== source ||
        workspaceProject(to.teamOutput) !== previousTarget
      )
        return;
      if (active !== to.id) {
        store.setActiveFile(to.id);
        await nextTick();
        if (
          current.value !== to ||
          store.getTab(from.id) !== from ||
          busy.value
        )
          return;
      }
      pasteNew.value = false;
      applyLayout(arrival, plan.moving.id, { departure });
      focusCanvas();
    } catch (error) {
      if (
        store.activeFileId === to.id &&
        active !== to.id &&
        workspaceProject(to.teamOutput) === previousTarget
      )
        store.setActiveFile(active);
      report(error);
    }
  }
  function change(
    id: string,
    mutate: (p: DojoProject) => void,
    focus?: string,
  ) {
    if (busy.value) return;
    const file = store.getTab(id);
    if (!file) return;
    const prior =
      workspaceProject(file.teamOutput) ??
      (id === store.activeFileId ? project.value : emptyRegular());
    const next = { ...prior, entries: prior.entries.slice() };
    mutate(next);
    if (store.activeFileId !== id) {
      void activate(id).then(() => {
        if (store.activeFileId === id)
          try {
            commit(next, focus);
          } catch (error) {
            report(error);
          }
      });
    } else
      try {
        commit(next, focus);
      } catch (error) {
        report(error);
      }
  }
  async function switchPresentation(
    next: DojoProject,
    focus?: string,
    name?: string,
  ) {
    const file = current.value;
    if (!file || busy.value || confirmingPresentation) return;
    confirmingPresentation = true;
    const output = file.teamOutput;
    const revision = canvasRevision;
    const editor = instance();
    try {
      // Plan once, using the same baseline and fields that the actual merge resets.
      const themeEdits = new Set<ThemeEdit>();
      const removedLayers: string[] = [];
      const regular = next.layout !== "dojo";
      const layout = prepareLayout(
        file,
        next,
        regular ? { removedLayers } : { themeEdits },
      );
      const changingLayout = layout.previous?.dojoLayout !== next.dojoLayout;
      if (!themeEdits.size && !removedLayers.length) {
        applyLayout(layout, focus);
        return;
      }
      const losses = [
        themeEdits.has("decoration") && "手动调整过的主题装饰",
        themeEdits.has("color") && "自定义配色",
      ]
        .filter(Boolean)
        .join("和");
      const names = [...new Set(removedLayers)]
        .slice(0, 3)
        .map((n) => "「" + n + "」")
        .join("、");
      const count =
        removedLayers.length > 1
          ? "等 " + removedLayers.length + " 个图层"
          : "";
      // Hold a detached snapshot so even an unsaved edit invalidates the prompt.
      const raw = layout.live;
      let drawing: GraphDocument;
      try {
        drawing = structuredClone(raw);
      } catch {
        // A retained drawing can still contain Vue proxies.
        drawing = cloneTemplateValue(raw);
      }
      try {
        await confirmFlowAction({
          title: regular
            ? layout.previous?.layout !== next.layout
              ? next.layout === "cover"
                ? "切换到横版"
                : "切换到竖版"
              : "切换主题"
            : changingLayout
              ? next.dojoLayout === "long"
                ? "切换到长图"
                : "切换到分页"
              : name
                ? `切换到「${name}」`
                : "切换 PVP 主题",
          message: regular
            ? `切换后，${names}${count}上的手动修改会丢失。原始阵容和攻略内容会保留。可撤销本次切换。`
            : `切换后，${losses}会重置。攻略内容、自加图层和固定题图会保留。可撤销本次切换。`,
          action: "确认切换",
          cancel: "取消",
        });
      } catch {
        return;
      }
      if (
        current.value === file &&
        file.teamOutput === output &&
        canvasRevision === revision &&
        instance() === editor &&
        !busy.value &&
        sameValue(snapshot(file), drawing)
      )
        applyLayout(layout, focus);
      else showMessage("info", "画布状态已变化，请重新选择版式或主题。");
    } catch (error) {
      report(error);
    } finally {
      confirmingPresentation = false;
    }
  }

  function configure(patch: Partial<DojoProject>) {
    const prior = project.value;
    const id = store.activeFileId;
    const update = (p: DojoProject) => {
      const wasRegularGuide = isRegularLongContent(p);
      const themeChanged = patch.theme && patch.theme !== p.theme;
      Object.assign(p, patch);
      if (themeChanged && p.guide) p.guide = { ...p.guide, theme: p.theme };
      if (!wasRegularGuide && isRegularLongContent(p) && !p.regular)
        Object.assign(p, content.newProject(p));
    };
    const focus =
      prior.layout === "dojo" &&
      prior.dojoLayout === "long" &&
      !patch.dojoLayout &&
      !patch.theme
        ? undefined
        : selected.value || undefined;
    const theme = patch.theme;
    const option = theme === undefined ? undefined : getPvpTheme(theme);
    const changingTheme =
      theme !== undefined &&
      theme !== prior.theme &&
      (option || isOriginalDesign(theme));
    const changingLayout =
      patch.dojoLayout !== undefined && patch.dojoLayout !== prior.dojoLayout;
    const targetLayout = patch.layout ?? prior.layout;
    const switching =
      prior.layout === "dojo"
        ? targetLayout === "dojo" && (changingTheme || changingLayout)
        : targetLayout !== "dojo" &&
          (targetLayout !== prior.layout ||
            (theme !== undefined && theme !== prior.theme) ||
            ("customTemplate" in patch &&
              patch.customTemplate?.id !== prior.customTemplate?.id));
    if (switching && hasProjectContent(prior)) {
      const next = { ...prior, entries: prior.entries.slice() };
      update(next);
      return switchPresentation(next, focus, option?.name);
    }
    change(id, update, focus);
  }

  function rename(root: string, id: string | null, value: string) {
    if (!value.trim()) return;
    if (!id) {
      store.renameFile(root, value);
      return;
    }
    change(
      root,
      (p) => {
        p.entries = p.entries.map((e) =>
          e.id === id ? { ...e, title: value.trim() } : e,
        );
      },
      id,
    );
  }
  function move(root: string, id: string, offset: -1 | 1) {
    change(
      root,
      (p) => {
        const idx = p.entries.findIndex((e) => e.id === id);
        if (idx < 0) return;
        const list =
          p.layout === "dojo"
            ? p.entries.filter((e) => e.role === p.entries[idx].role)
            : p.entries;
        const other = list[list.indexOf(p.entries[idx]) + offset];
        if (!other) return;
        if (p.layout === "dojo") {
          const moved = reorderGuideBlock(p, {
            fromRoot: root,
            toRoot: root,
            entryId: id,
            anchorId: other.id,
            side: offset > 0 ? "after" : "before",
          });
          if (moved) p.order = moved.order;
          return;
        }
        const j = p.entries.indexOf(other);
        [p.entries[idx], p.entries[j]] = [other, p.entries[idx]];
      },
      id,
    );
  }
  function role(root: string, id: string, value: LinkedRole) {
    const entry = workspaceProject(
      store.getTab(root)?.teamOutput,
    )?.entries.find((item) => item.id === id);
    if (value === "config" && entry && hasDojoAlternatives(entry)) {
      showMessage("warning", "请先移除额外翻牌候选，再移至配置。");
      return;
    }
    change(
      root,
      (p) => {
        p.entries = p.entries.map((e) =>
          e.id === id ? { ...e, role: value, matchupId: undefined } : e,
        );
      },
      id,
    );
  }
  async function remove(root: string, id: string) {
    const file = store.getTab(root);
    const entry = workspaceProject(file?.teamOutput)?.entries.find(
      (e) => e.id === id,
    );
    if (!entry) return;
    try {
      await confirmFlowAction({
        title: "移除阵容",
        message:
          "移除「" + entry.title + "」并重新排列画布？手动添加的元素会保留。",
        action: "移除",
        cancel: "取消",
        destructive: true,
      });
    } catch {
      return;
    }
    if (store.getTab(root) === file)
      change(root, (p) => {
        p.entries = p.entries.filter((e) => e.id !== id);
      });
  }
  function modeSwitchDisabledReason(id: string) {
    const file = store.getTab(id);
    if (!file) return "找不到画布";
    const graph =
      id === store.activeFileId ? instance()?.getGraphRawData() : graphOf(file);
    if (!graph) return "请等待画布初始化";
    if (graph.nodes.length || graph.edges.length)
      return "只有空白画布可以切换模式";
  }
  async function switchMode(id: string) {
    const file = store.getTab(id);
    if (!file || busy.value) return;
    const disabledReason = modeSwitchDisabledReason(id);
    if (disabledReason) {
      showMessage("info", disabledReason);
      return;
    }
    const activeId = store.activeFileId;
    const output = file.teamOutput;
    const prior = workspaceProject(output);
    const toDojo = prior?.layout !== "dojo";
    const sameFile = () =>
      store.getTab(id) === file && file.teamOutput === output && !busy.value;
    const hasSources = hasProjectContent(prior);
    if (hasSources) {
      try {
        await confirmFlowAction({
          title: toDojo ? "切换为 PVP 画布" : "切换为常规画布",
          message:
            "「" +
            file.label +
            "」仍有阵容或攻略草稿。切换后这些内容会被删除。",
          action: "删除并切换",
          cancel: "取消",
          destructive: true,
        });
      } catch {
        return;
      }
      if (store.activeFileId !== activeId || !sameFile()) return;
    }
    if (id !== activeId) {
      await activate(id);
      await nextTick();
    }
    if (hasSources || id !== activeId) {
      if (id !== store.activeFileId || !sameFile()) return;
      const reason = modeSwitchDisabledReason(id);
      if (reason) {
        showMessage("info", reason);
        return;
      }
    }
    const switched: DojoProject = {
      ...(prior ?? emptyDojo()),
      pendingLongContent: undefined,
      longPageEdits: undefined,
      layout: toDojo ? "dojo" : "portrait",
      dojoLayout: toDojo ? "long" : undefined,
      theme: toDojo
        ? defaultPvpTheme
        : prior?.theme && isRegularTheme(prior.theme)
          ? prior.theme
          : DEFAULT_TEAM_TEMPLATE_ID,
      entries: [],
      guide: undefined,
      order: undefined,
      origin: undefined,
    };
    file.teamOutput = markRaw(teamOutputFor(content.newProject(switched)));
    selectionByFile.delete(id);
    choose("");
    store.updateTab(id);
    history.record();
  }
  async function deleteRoot(id: string) {
    const file = store.getTab(id);
    if (!file) return;
    if (store.activeFileId === id) store.updateTab();
    if (
      graphOf(file).nodes.length ||
      graphOf(file).edges.length ||
      hasProjectContent(workspaceProject(file.teamOutput))
    ) {
      try {
        await confirmFlowAction({
          title: "删除画布",
          message: "删除画布「" + file.label + "」和其中的所有内容？",
          action: "删除",
          cancel: "取消",
          destructive: true,
        });
      } catch {
        return;
      }
    }
    if (store.getTab(id) !== file) return;
    // Keep a ready-to-paste tab when the last canvas is closed.
    if (store.visibleFiles.length === 1) create(false);
    store.removeTab(id);
    selectionByFile.delete(id);
  }
  function applyTemplate(template: TeamTemplate, fromPreset = false) {
    const builtin = isOriginalDesign(template.id);
    const defaults = emptyRegular();
    const customTemplate = builtin ? undefined : template;
    const settings: Partial<DojoProject> = {
      layout: "portrait",
      theme: builtin ? template.id : "builtin-moon",
      customTemplate,
      presentation: template.presentation ?? defaults.presentation,
      showQr:
        template.graph.nodes.some(
          (n) => n.properties.templateBinding?.kind === "teamQr",
        ) && !template.presentation?.rules?.hidden?.includes("qr"),
    };
    if (
      project.value.layout === "dojo" ||
      (!fromPreset &&
        !current.value?.teamOutput &&
        graphOf(current.value).nodes.length)
    )
      store.addGraphTab(emptyGraph(), template.name, {
        ...defaults,
        ...settings,
      });
    else configure(settings);
    if (!fromPreset) showTree();
  }
  async function intake(inputs: DojoInput[], signal: AbortSignal) {
    const file = current.value;
    const prior = project.value;
    const { entries } = await sources.append(prior.entries, inputs);
    if (signal.aborted || current.value !== file || project.value !== prior)
      return false;
    const fresh = entries.slice(prior.entries.length);
    const focus =
      (prior.layout === "dojo"
        ? fresh.find((e) => e.role === "battle")
        : undefined
      )?.id ?? fresh[0]?.id;
    if (!file) return false;
    applyLayout(prepareLayout(file, { ...prior, entries }), focus);
    focusCanvas();
    if (inputs.length > 1 || failures.value.length)
      showMessage(
        "success",
        `已添加 ${fresh.length} 张阵容码` +
          (failures.value.length ? `，${failures.value.length} 张未导入` : ""),
      );
    return true;
  }
  async function importSources(
    root: string,
    group: LinkedRole | undefined,
    inputs: (File | string)[],
    clipboard = false,
  ) {
    if (busy.value || !inputs.length) return;
    const newCanvas = clipboard && pasteNew.value && !group;
    if (!newCanvas) await activate(root);
    if (busy.value || store.activeFileId !== root) return;
    const start = current.value;
    if (!start) return;
    const initialProject = project.value;
    const controller = new AbortController();
    const signal = controller.signal;
    pending = controller;
    busy.value = true;
    failures.value = [];
    const loaded: DojoInput[] = [];
    const candidates: Candidate[] = [];
    const pictures: File[] = [];
    const isCurrent = () =>
      !signal.aborted &&
      current.value === start &&
      project.value === initialProject;
    const fail = (filename: string, error: unknown) => {
      failures.value.push(
        filename +
          " · " +
          (error instanceof Error ? error.message : "识别失败"),
      );
    };
    const seen = new Set<string>();
    try {
      // Inspect all codes locally before asking once for the whole batch.
      for (const [i, input] of inputs.entries()) {
        if (!isCurrent()) return;
        progress.value = `正在识别 ${i + 1} / ${inputs.length}`;
        const filename =
          typeof input === "string" ? "粘贴的阵容码" : input.name;
        try {
          let code: string;
          let original: File | undefined;
          if (typeof input === "string") code = input.trim();
          else if (/\.txt$/i.test(input.name) || input.type === "text/plain")
            code = (await input.text()).trim();
          else if (clipboard) {
            if (pasteChoices.settings.mode === "image") {
              pictures.push(input);
              continue;
            }
            code = await decodeTeamCodeFromQrImage(input).catch(() => "");
            if (!looksLikeTeamCode(code)) {
              pictures.push(input);
              continue;
            }
            original = input;
          } else code = await decodeTeamCodeFromQrImage(input);
          if (
            !code.startsWith("#TA#") ||
            code.length <= 4 ||
            (clipboard && !original && !looksLikeTeamCode(code))
          )
            throw new Error("请使用游戏中的 #TA# 阵容码或对应的二维码");
          const existing = newCanvas
            ? []
            : await sources.lookup(initialProject.entries, code);
          candidates.push({
            code,
            filename,
            original,
            existing,
            duplicate: !!existing.length || seen.has(code),
          });
          seen.add(code);
        } catch (error) {
          if (!isCurrent()) return;
          fail(filename, error);
        }
      }
      if (!isCurrent()) return;
      const duplicates = candidates.filter((c) => c.duplicate).length;
      const action = candidates.length
        ? await pasteChoices.choose(
            {
              batch: inputs.length > 1,
              count: candidates.length,
              duplicates,
              hasImage: candidates.every((c) => !!c.original),
              title: candidates[0].existing[0]?.title,
            },
            clipboard,
            signal,
          )
        : "image";
      if (action === "cancel" || !isCurrent()) return;
      const cache = new Map<string, Record<string, unknown>>();
      let corrected = 0;
      for (const [i, item] of candidates.entries()) {
        if (!isCurrent()) return;
        const { filename, code, original, existing } = item;
        if (action === "image" && original) {
          pictures.push(original);
          continue;
        }
        progress.value = `正在导入 ${i + 1} / ${candidates.length}`;
        try {
          const cached =
            existing.find(
              (entry) => !entry.edited && !hasDojoAlternatives(entry),
            )?.source ?? cache.get(code);
          const source =
            cached ??
            (await decode(code, {
              signal,
              onRateLimit: () => {
                if (!signal.aborted) progress.value = "请求频繁，稍后自动重试";
              },
            }));
          if (!isCurrent()) return;
          if (!cached) resolveTeamCodeFormation(source);
          cache.set(code, source);
          const role =
            group === "config" && !hasLinkedBuild(source)
              ? "battle"
              : (group ?? detectLinkedRole(source));
          if (group && role !== group) corrected++;
          loaded.push({ filename, source, role, code });
        } catch (error) {
          if (!isCurrent()) return;
          fail(filename, error);
        }
      }
      const images: Awaited<ReturnType<typeof preparePastedImage>>[] = [];
      for (const [i, file] of pictures.entries()) {
        progress.value = `正在处理图片 ${i + 1} / ${pictures.length}`;
        if (!isCurrent()) return;
        try {
          images.push(await preparePastedImage(file));
        } catch (error) {
          if (!isCurrent()) return;
          fail(file.name, error);
        }
      }
      if (!isCurrent()) return;
      if (loaded.length || images.length) progress.value = "正在更新画布…";
      let destination = root;
      if (newCanvas && (loaded.length || images.length)) {
        // Decode and build before switching tabs. Cancelled or invalid input
        // must not create an empty file or touch the active drawing.
        const template = content.newProject(emptyRegular());
        const { entries } = await sources.append([], loaded);
        if (!isCurrent()) return;
        const output = { ...template, entries };
        const drawing = projectGraph(
          output,
          sources.urls(output, emptyGraph()),
        );
        const failed = failures.value;
        destination = store.addGraphTab(
          drawing,
          entries[0]?.title || undefined,
          output,
        );
        await nextTick();
        if (store.activeFileId !== destination) return;
        failures.value = failed;
        if (entries.length) locate(entries[0].id);
        store.updateTab(destination);
        focusCanvas();
      } else if (loaded.length) {
        if (!(await intake(loaded, signal))) return;
        if (corrected)
          showMessage("info", `${corrected} 张码没有开启配装，已放入翻牌码`);
      }
      if (
        images.length &&
        store.activeFileId === destination &&
        (newCanvas || (!signal.aborted && current.value === start))
      ) {
        const lf = instance();
        if (!lf) throw new Error("请等待画布初始化");
        images.forEach((image, index) => insertPastedImage(lf, image, index));
        store.updateTab(destination);
        focusCanvas();
      }
    } catch (error) {
      if (!signal.aborted) report(error);
    } finally {
      if (pending === controller) {
        for (const failure of failures.value) showMessage("warning", failure);
        pending = undefined;
        busy.value = false;
        progress.value = "";
      }
    }
  }
  return {
    roots,
    content,
    history,
    qrProblems,
    textOverflows: sheetEdits.overflows,
    selected,
    busy,
    progress,
    failures,
    current,
    project,
    summary,
    layers,
    create,
    activate,
    saveEntry,
    detachLayer,
    saveDojo,
    saveGame,
    saveContentText,
    generatedLayer,
    transfer,
    modeSwitchDisabledReason,
    switchMode,
    deleteRoot,
    applyTemplate,
    importSources,
    pasteNew,
    pasteInputs: (
      root: string,
      group: LinkedRole | undefined,
      inputs: (File | string)[],
    ) => importSources(root, group, inputs, true),
    move,
    rename,
    remove,
    role,
    cancel,
    locateSection,
    configure,
  };
}
