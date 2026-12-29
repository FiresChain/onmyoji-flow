import {
  computed,
  getCurrentScope,
  onScopeDispose,
  ref,
  shallowRef,
} from "vue";
import type { GraphDocument } from "@/ts/schema";
import type { TeamOutput } from "@/types/guideDocument";
import { sheetFilename, tabFileStem } from "@/utils/linkedPageExport";

export type CapturedCanvas = {
  images: Blob[];
  paged: boolean;
  continuous: boolean;
  cover: boolean;
};
type CanvasNode = {
  type: string;
  visible?: boolean;
  properties?: { meta?: { teamCardId?: string; visible?: boolean } };
};
type CanvasFile = {
  id?: string;
  name?: string;
  label?: string;
  visible?: boolean;
  graphRawData?: unknown;
  teamOutput?: TeamOutput;
};
type Target = {
  id: string;
  name: string;
  label: string;
  scope: string;
  graph?: GraphDocument;
};

function visibleContent(node: CanvasNode) {
  return (
    node.type !== "dynamic-group" &&
    node.visible !== false &&
    node.properties?.meta?.visible !== false
  );
}

function canvasScope(file: CanvasFile, live?: CanvasNode[]) {
  const data = file.teamOutput;
  if (data?.version === 3) {
    const teams = data.matchups.reduce((n, row) => n + row.lineups.length, 0);
    return [
      teams && `${teams} 套翻牌`,
      data.configs.length && `${data.configs.length} 组配装`,
    ]
      .filter(Boolean)
      .join(" · ");
  }
  const graph = file.graphRawData as GraphDocument | undefined;
  const cards = new Set(data?.entries.map((entry) => entry.id));
  // Older workspaces can contain team cards only in the drawing.
  for (const node of live ?? graph?.nodes ?? []) {
    const id = node.properties?.meta?.teamCardId;
    if (id) cards.add(id);
  }
  return cards.size ? `${cards.size} 队` : "";
}

export function useSnapshotPreview(
  state: { previewImage: string | null; previewVisible: boolean },
  files: { activeFileId: string; fileList: CanvasFile[] },
  capture: (graph?: GraphDocument) => Promise<CapturedCanvas | null>,
  report: (message: string) => void,
  currentNodes: () => CanvasNode[] | undefined,
) {
  const targets = shallowRef<Target[]>([]);
  const selected = ref<string[]>([]);
  const shown = ref("");
  const output = shallowRef<CapturedCanvas>();
  const emptyActive = ref(false);
  const index = ref(0);
  const busy = ref("");
  const cache = new Map<string, CapturedCanvas>();
  let pageUrl = "",
    generation = 0;
  const chosen = computed(() =>
    targets.value.filter((t) => selected.value.includes(t.id)),
  );
  const count = computed(() => output.value?.images.length ?? 0);
  function release() {
    if (pageUrl) URL.revokeObjectURL(pageUrl);
    pageUrl = "";
  }
  function clear() {
    generation++;
    cache.clear();
    release();
    output.value = undefined;
    emptyActive.value = false;
    targets.value = [];
    selected.value = [];
    shown.value = "";
    state.previewImage = null;
    busy.value = "";
  }
  if (getCurrentScope()) onScopeDispose(clear);
  function selectPage(i: number) {
    const image = output.value?.images[i];
    if (!image) return;
    release();
    index.value = i;
    pageUrl = URL.createObjectURL(image);
    state.previewImage = pageUrl;
  }
  // Only render a tab when the user views it or includes it in a download.
  async function getOutput(target: Target) {
    const cached = cache.get(target.id);
    if (cached) return cached;
    const turn = generation;
    const { activeFileId, fileList } = files;
    const next = await capture(target.graph);
    if (!next || turn !== generation) return null;
    if (files.activeFileId !== activeFileId || files.fileList !== fileList)
      throw new Error("工作区已切换，请重新导出");
    cache.set(target.id, next);
    return next;
  }
  async function run(label: string, task: () => Promise<void>) {
    if (busy.value) return;
    const turn = generation;
    busy.value = label;
    try {
      await task();
    } catch (error) {
      if (turn === generation)
        report(
          busy.value +
            "失败: " +
            (error instanceof Error ? error.message : String(error)),
        );
    } finally {
      if (turn === generation) busy.value = "";
    }
  }
  async function applySelection(ids: string[], focus: string) {
    const turn = generation;
    const target = targets.value.find((t) => t.id === focus);
    if (target && focus !== shown.value) {
      const next = await getOutput(target);
      if (!next || turn !== generation) return;
      output.value = next;
      shown.value = focus;
      selectPage(0);
    }
    selected.value = ids;
  }
  function check(ids: string[]) {
    const focus = ids.includes(shown.value)
      ? shown.value
      : (ids[0] ?? shown.value);
    return run("加载预览", () => applySelection(ids, focus));
  }
  function preview(id: string) {
    const ids = selected.value;
    const next = ids.includes(id) ? ids : ids.length <= 1 ? [id] : [...ids, id];
    return run("加载预览", () => applySelection(next, id));
  }
  async function open() {
    if (busy.value || state.previewVisible) return;
    clear();
    const turn = generation;
    await run("截图", async () => {
      const activeId = files.activeFileId;
      const live = currentNodes();
      const current = live?.some(visibleContent) ?? true;
      const visible = files.fileList.filter((f) => f.visible !== false);
      targets.value = visible.flatMap((f, index) => {
        if (!f.id) return [];
        const name = f.label || f.name || "画布";
        const duplicate = visible.some(
          (other) =>
            other !== f && (other.label || other.name || "画布") === name,
        );
        const label = duplicate ? `${name}（标签 ${index + 1}）` : name;
        const target = {
          id: f.id,
          name,
          label,
          scope: canvasScope(f, f.id === activeId ? live : undefined),
        };
        if (f.id === activeId) return current ? [target] : [];
        const graph = f.graphRawData as GraphDocument | undefined;
        if (!graph?.nodes?.some(visibleContent)) return [];
        return [{ ...target, graph }];
      });
      if (current && !targets.value.some((t) => t.id === activeId))
        targets.value.unshift({
          id: activeId,
          name: "当前画布",
          label: "当前画布",
          scope: "",
        });
      if (!targets.value.length) throw new Error("没有可导出的画布");
      const first = current ? activeId : targets.value[0].id;
      emptyActive.value = !current;
      await applySelection([first], first);
      if (turn === generation && output.value) state.previewVisible = true;
    });
  }
  async function archive() {
    const entries: { name: string; image: Blob }[] = [];
    const turn = generation;
    const list = chosen.value;
    const used = new Set<string>();
    for (const [i, target] of list.entries()) {
      busy.value = `生成 ${i + 1}/${list.length} · ${target.name}`;
      const tab = await getOutput(target);
      if (!tab || turn !== generation) return [];
      const base = tabFileStem(target.name);
      let stem = base;
      for (let copy = 2; used.has(stem.toLowerCase()); copy++)
        stem = base + " (" + copy + ")";
      used.add(stem.toLowerCase());
      tab.images.forEach((image, j) => {
        const folder = tab.paged && list.length > 1 ? stem + "/" : "";
        const name = folder + sheetFilename(stem, tab.paged ? j : undefined);
        entries.push({ name, image });
      });
    }
    return entries;
  }
  return {
    open,
    clear,
    run,
    archive,
    emptyActive,
    preview,
    check,
    selectPage,
    targets,
    chosen,
    selected,
    shown,
    imageFilename: computed(() => {
      const tab = targets.value.find((t) => t.id === shown.value);
      return sheetFilename(
        tabFileStem(tab?.name || "画布"),
        output.value?.paged ? index.value : undefined,
      );
    }),
    busy,
    index,
    count,
    paged: computed(() => !!output.value?.paged),
    continuous: computed(() => !!output.value?.continuous),
    cover: computed(() => !!output.value?.cover),
    multiple: computed(() => chosen.value.length > 1),
  };
}
