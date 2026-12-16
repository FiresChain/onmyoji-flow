import {
  computed,
  markRaw,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
} from "vue";
import { ElMessageBox } from "element-plus";
import { getLogicFlowInstance, type LogicFlowScope } from "@/ts/useLogicFlow";
import { useGlobalMessage } from "@/ts/useGlobalMessage";
import type { useFilesStore } from "@/ts/useStore";
import type { GraphDocument, GraphNode } from "@/ts/schema";
import {
  formatRootDocumentValidationErrors,
  validateRootDocumentV1,
} from "@/ts/schema";
import { graphAsRoot } from "@/utils/teamTemplate";
import type { WorkspaceRoot } from "@/components/flow/TeamWorkspaceTree.vue";
import type { TeamTemplate } from "@/types/teamTemplate";
import { isOriginalDesign } from "@/configs/originals";
import { buildRegularGraph } from "@/utils/regularWorkspaceGraph";
import { buildDojoGraph, hasGroupedLongConfigs } from "@/utils/dojoGraph";
import { mergeDojoGraph } from "@/utils/dojoMerge";
import { createDojoSources } from "@/utils/dojoSources";
import { emptyDojo, emptyRegular } from "@/utils/dojoProject";
import { resolveTeamCodeFormation } from "@/utils/teamCodeProjection";
import { planTeamTransfer } from "@/utils/teamTransfer";
import type {
  DojoInput,
  DojoEntry,
  DojoProject,
  TeamTransfer,
} from "@/types/dojo";
import type { TeamPasteChoices } from "./useTeamPasteChoices";
import {
  type LinkedRole,
  detectLinkedRole,
  hasLinkedBuild,
  linkTeams,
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
) {
  if (!project.entries.length) return emptyGraph();
  const graph =
    project.layout === "dojo"
      ? buildDojoGraph(project, images, {
          legacyGroupedConfigs:
            project.dojoLayout === "long" &&
            !!live &&
            hasGroupedLongConfigs(live),
        }).graph
      : buildRegularGraph(project, images);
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
  existing?: DojoEntry;
  duplicate: boolean;
  missing: boolean;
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
  const project = computed(() => current.value?.teamOutput ?? emptyRegular());
  const selected = ref("");
  const pasteNew = ref(false);
  const busy = ref(false);
  const progress = ref("");
  const failures = ref<string[]>([]);
  const sources = createDojoSources();
  const decode = createTeamCodeBatchDecoder();
  let pending: AbortController | undefined;
  const selectionByFile = new Map<string, string>();
  const roots = computed<WorkspaceRoot[]>(() =>
    store.visibleFiles.map((file) => {
      const saved = file.teamOutput;
      const dojo = saved?.layout === "dojo";
      const entries = (saved?.entries ?? []).map((e) => ({
        id: e.id,
        title: e.title || "未命名阵容",
        role: dojo ? e.role : undefined,
        filename: e.filename,
        canConfigure: hasLinkedBuild(e.source),
        managed: true,
      }));
      const ids = new Set(entries.map((e) => e.id));
      const legacy = dojo
        ? []
        : ordinaryEntries(graphOf(file)).filter((e) => !ids.has(e.id));
      return {
        id: file.id,
        label: file.label,
        dojo,
        entries: [...legacy, ...entries],
      };
    }),
  );
  const summary = computed(() => {
    const p = project.value;
    if (p.layout !== "dojo" || !p.entries.length) return;
    return linkTeams(
      p.entries.map((e) => ({ ...e, code: "" })),
      p.presentation,
    );
  });
  const layers = ref<{ id: string; label: string; manual: boolean }[]>([]);
  function readLayers() {
    const file = current.value;
    const graph = graphOf(file);
    layers.value = graph.nodes
      .filter((n) => n.type !== "dynamic-group")
      .map((n) => ({
        id: n.id,
        label:
          n.properties?.meta?.name ||
          n.properties?.selectedAsset?.name ||
          n.type,
        manual: !sourceId(n),
      }))
      .reverse()
      .sort((a, b) => Number(b.manual) - Number(a.manual));
  }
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
  function cancel() {
    pending?.abort();
    pending = undefined;
    busy.value = false;
    progress.value = "";
  }
  watch(
    [() => store.activeFileId, () => store.fileList],
    ([id]) => {
      pasteNew.value = false;
      cancel();
      failures.value = [];
      const list = roots.value.find((root) => root.id === id)?.entries;
      selected.value =
        list?.find((e) => e.id === selectionByFile.get(id))?.id ??
        list?.find((e) => e.role === "battle")?.id ??
        list?.[0]?.id ??
        "";
      readLayers();
    },
    { flush: "sync" },
  );
  onMounted(() => instance()?.on("node:click", clicked));
  onBeforeUnmount(() => {
    cancel();
    instance()?.off("node:click", clicked);
  });
  async function activate(id: string, entryId?: string) {
    pasteNew.value = false;
    if (!store.getTab(id)) return;
    if (store.activeFileId !== id) store.setActiveFile(id);
    if (entryId) {
      focusCanvas();
      await nextTick();
      if (store.activeFileId === id) locate(entryId);
    }
  }
  function create(dojo: boolean) {
    store.addGraphTab(
      emptyGraph(),
      undefined,
      dojo ? emptyDojo() : emptyRegular(),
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
      moving?: boolean;
      previousImages?: ReadonlyMap<string, string>;
    } = {},
  ) {
    const live = snapshot(file);
    const previous = file.teamOutput;
    // Compare edits against the grouped layout when loading an older long image.
    const previousGraph = previous
      ? projectGraph(
          previous,
          options.previousImages ?? sources.urls(previous, live),
          live,
        )
      : emptyGraph();
    if (!previous?.entries.length && !next.origin) {
      const area = bounds(live);
      if (area) next.origin = { x: area.left, y: Math.ceil(area.bottom + 24) };
    }
    const images = sources.urls(next, live);
    const requiresQr =
      next.layout !== "cover" &&
      next.showQr &&
      (next.layout === "dojo" ||
        (next.customTemplate
          ? next.customTemplate.graph.nodes.some(
              (n) => n.properties.templateBinding?.kind === "teamQr",
            )
          : !!next.theme));
    if (
      requiresQr &&
      images.size < next.entries.length &&
      previous?.layout === "cover" &&
      next.layout === "portrait"
    )
      next.showQr = false;
    const missingQr =
      requiresQr && next.showQr && images.size < next.entries.length;
    if (missingQr && !options.moving && !previous?.showQr)
      throw new Error(
        "部分原码未随画布保存，请重新导入对应的原图来恢复二维码。",
      );
    const proposal = projectGraph(next, images);
    const graph = mergeDojoGraph(previousGraph, live, proposal);
    const check = validateRootDocumentV1(graphAsRoot(graph));
    if (!check.valid)
      throw new Error(formatRootDocumentValidationErrors(check.errors));
    return { file, previous, live, next, graph, missingQr };
  }

  type Layout = ReturnType<typeof prepareLayout>;
  function applyLayout(layout: Layout, focus?: string, departure?: Layout) {
    const { file, previous, live, next, graph } = layout;
    const lf = instance();
    if (!lf || file !== current.value) throw new Error("目标画布已切换");
    const transform = lf.getTransform();
    try {
      renderWithLayers(lf, graph);
    } catch (error) {
      renderWithLayers(lf, live);
      throw error;
    }
    // Publish the two validated layouts only after rendering has succeeded.
    if (departure) {
      departure.file.teamOutput = markRaw(departure.next);
      departure.file.graphRawData = departure.graph;
      if (selectionByFile.get(departure.file.id) === focus)
        selectionByFile.delete(departure.file.id);
    }
    file.teamOutput = markRaw(next);
    if (
      !previous?.entries.length &&
      !live.nodes.length &&
      !live.edges.length &&
      next.entries.length
    ) {
      const title = next.title.trim() || next.entries[0].title;
      if (title) store.nameFromFirstTeam(file.id, title);
    }
    const target = focus ?? selected.value;
    if (target && next.entries.some((e) => e.id === target)) {
      choose(target);
      if (focus) locate(focus);
    } else choose(next.entries[0]?.id ?? "");
    if (!focus) {
      lf.zoom(transform.SCALE_X);
      const tr = lf.getTransform();
      lf.translate(
        transform.TRANSLATE_X - tr.TRANSLATE_X,
        transform.TRANSLATE_Y - tr.TRANSLATE_Y,
      );
    }
    store.updateTab(file.id);
    readLayers();
  }
  function commit(next: DojoProject, focus?: string) {
    const file = current.value;
    if (!file) throw new Error("请等待画布初始化");
    if (!file.teamOutput?.entries.length && !next.entries.length) {
      file.teamOutput = markRaw(next);
      store.updateTab(file.id);
      return;
    }
    applyLayout(prepareLayout(file, next), focus);
  }

  async function transfer(request: TeamTransfer) {
    if (busy.value) return;
    const from = store.getTab(request.fromRoot);
    const to = store.getTab(request.toRoot);
    if (!from?.teamOutput || !to || !from.visible || !to.visible) return;
    const source = from.teamOutput;
    const previousTarget = to.teamOutput;
    const target = previousTarget ?? emptyRegular();
    const active = store.activeFileId;
    try {
      const plan = planTeamTransfer(source, target, request);
      if (!plan) return;
      if (
        from !== to &&
        plan.moving.fingerprint &&
        target.entries.some((e) => e.fingerprint === plan.moving.fingerprint)
      ) {
        try {
          await ElMessageBox.confirm(
            `「${to.label}」已有相同阵容码。继续移动会在目标画布中保留两份，并从「${from.label}」移除原条目。`,
            "目标画布已有相同阵容码",
            {
              confirmButtonText: "继续移动",
              cancelButtonText: "取消",
              type: "warning",
            },
          );
        } catch {
          return;
        }
      }
      if (
        busy.value ||
        active !== store.activeFileId ||
        store.getTab(from.id) !== from ||
        store.getTab(to.id) !== to ||
        from.teamOutput !== source ||
        to.teamOutput !== previousTarget
      )
        return;
      // Read the source first. It may hold the only embedded copy of a QR.
      const departure =
        from === to
          ? undefined
          : prepareLayout(from, plan.source, { moving: true });
      const arrival = prepareLayout(to, plan.destination, { moving: true });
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
      applyLayout(arrival, plan.moving.id, departure);
      if (arrival.missingQr)
        showMessage(
          "info",
          "阵容已移动。缺少原码的条目暂不显示二维码，可重新粘贴原图补回。",
        );
      focusCanvas();
    } catch (error) {
      if (
        store.activeFileId === to.id &&
        active !== to.id &&
        to.teamOutput === previousTarget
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
      file.teamOutput ??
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
        const j = p.entries.indexOf(other);
        [p.entries[idx], p.entries[j]] = [other, p.entries[idx]];
      },
      id,
    );
  }
  function role(root: string, id: string, value: LinkedRole) {
    change(
      root,
      (p) => {
        p.entries = p.entries.map((e) =>
          e.id === id ? { ...e, role: value } : e,
        );
      },
      id,
    );
  }
  async function remove(root: string, id: string) {
    const file = store.getTab(root);
    const entry = file?.teamOutput?.entries.find((e) => e.id === id);
    if (!entry) return;
    try {
      await ElMessageBox.confirm(
        "移除「" + entry.title + "」并重新排列画布？手动添加的元素会保留。",
        "移除阵容",
        {
          confirmButtonText: "移除",
          cancelButtonText: "取消",
          type: "warning",
        },
      );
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
    if (id !== store.activeFileId) {
      await activate(id);
      await nextTick();
      if (id !== store.activeFileId || store.getTab(id) !== file || busy.value)
        return;
      const reason = modeSwitchDisabledReason(id);
      if (reason) {
        showMessage("info", reason);
        return;
      }
    }
    const prior = file.teamOutput;
    const toDojo = prior?.layout !== "dojo";
    // Clearing the canvas can leave source entries behind. A mode switch only
    // changes the preset and must not render cards from those entries.
    file.teamOutput = markRaw({
      ...(prior ?? emptyDojo()),
      layout: toDojo ? "dojo" : "portrait",
      dojoLayout: toDojo ? "long" : undefined,
      theme: prior?.theme || (toDojo ? "builtin-sakura" : "builtin-moon"),
      entries: [],
      origin: undefined,
    });
    selectionByFile.delete(id);
    choose("");
    store.updateTab(id);
    readLayers();
  }
  async function deleteRoot(id: string) {
    const file = store.getTab(id);
    if (!file) return;
    if (store.activeFileId === id) store.updateTab();
    if (
      graphOf(file).nodes.length ||
      graphOf(file).edges.length ||
      file.teamOutput?.entries.length
    ) {
      try {
        await ElMessageBox.confirm(
          "删除画布「" + file.label + "」和其中的所有内容？",
          "删除画布",
          {
            confirmButtonText: "删除",
            cancelButtonText: "取消",
            type: "warning",
          },
        );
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
  function applyTemplate(template: TeamTemplate) {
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
      (!current.value?.teamOutput && graphOf(current.value).nodes.length)
    )
      store.addGraphTab(emptyGraph(), template.name, {
        ...defaults,
        ...settings,
      });
    else
      change(
        store.activeFileId,
        (p) => Object.assign(p, settings),
        selected.value,
      );
    showTree();
  }
  async function intake(
    inputs: DojoInput[],
    signal: AbortSignal,
    restore: boolean,
  ) {
    const file = current.value;
    const prior = project.value;
    // A transferred entry may have no embedded QR after a reload. Compare
    // against what was available before reattaching it, not the updated cache.
    const previousImages = sources.urls(prior, graphOf(file));
    const { entries, restored, first } = await sources.append(
      prior.entries,
      inputs,
      restore,
    );
    if (signal.aborted || current.value !== file || project.value !== prior)
      return false;
    const refreshImages =
      prior.showQr &&
      prior.layout !== "cover" &&
      previousImages.size < prior.entries.length;
    if (restored && restored === inputs.length) {
      if (refreshImages && file)
        applyLayout(
          prepareLayout(file, { ...prior, entries }, { previousImages }),
          first,
        );
      else if (first) locate(first);
      showMessage("info", "原码已恢复，没有重复添加阵容");
      return true;
    }
    const fresh = entries.slice(prior.entries.length);
    const focus =
      (prior.layout === "dojo"
        ? fresh.find((e) => e.role === "battle")
        : undefined
      )?.id ?? fresh[0]?.id;
    if (!file) return false;
    applyLayout(
      prepareLayout(file, { ...prior, entries }, { previousImages }),
      focus,
    );
    focusCanvas();
    if (inputs.length > 1 || failures.value.length)
      showMessage(
        "success",
        `已添加 ${fresh.length} 张阵容码` +
          (restored ? `，恢复 ${restored} 张原码` : "") +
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
      const attached = newCanvas
        ? new Map<string, string>()
        : sources.urls(initialProject, graphOf(start));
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
            ? undefined
            : await sources.lookup(initialProject.entries, code);
          const missing =
            !!existing && !attached.has(existing.id) && !seen.has(code);
          candidates.push({
            code,
            filename,
            original,
            existing,
            duplicate: !!existing || seen.has(code),
            missing,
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
              title: candidates[0].existing?.title,
              missing: candidates.filter((c) => c.missing).length,
            },
            clipboard,
            signal,
          )
        : "image";
      if (action === "cancel" || !isCurrent()) return;
      const restore = action === "skip" || action === "restore";
      const chosen = candidates.filter(
        (c) => !restore || !c.duplicate || c.missing,
      );
      const cache = new Map<string, Record<string, unknown>>();
      let corrected = 0;
      for (const [i, item] of chosen.entries()) {
        if (!isCurrent()) return;
        const { filename, code, original, existing } = item;
        if (action === "image" && original) {
          pictures.push(original);
          continue;
        }
        progress.value = `正在导入 ${i + 1} / ${chosen.length}`;
        try {
          const cached = existing?.source ?? cache.get(code);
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
        const template = emptyRegular();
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
        if (!(await intake(loaded, signal, restore))) return;
        if (corrected)
          showMessage("info", `${corrected} 张码没有开启配装，已放入翻牌码`);
      } else if (action === "skip" && !chosen.length)
        showMessage("info", `已跳过 ${duplicates} 个重复阵容码`);
      if (
        images.length &&
        store.activeFileId === destination &&
        (newCanvas || (!signal.aborted && current.value === start))
      ) {
        const lf = instance();
        if (!lf) throw new Error("请等待画布初始化");
        images.forEach((image, index) => insertPastedImage(lf, image, index));
        store.updateTab(destination);
        readLayers();
        focusCanvas();
      }
    } catch (error) {
      if (!signal.aborted) report(error);
    } finally {
      if (pending === controller) {
        if (failures.value.length && !loaded.length)
          showMessage("warning", failures.value[0]);
        pending = undefined;
        busy.value = false;
        progress.value = "";
      }
    }
  }
  return {
    roots,
    selected,
    busy,
    progress,
    failures,
    current,
    project,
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
    configure: (patch: Partial<DojoProject>) =>
      change(
        store.activeFileId,
        (p) => Object.assign(p, patch),
        selected.value || undefined,
      ),
  };
}
