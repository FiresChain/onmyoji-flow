import type LogicFlow from "@logicflow/core";
import { EventType } from "@logicflow/core";
import {
  nextTick,
  shallowRef,
  onMounted,
  onBeforeUnmount,
  watch,
  type ComputedRef,
} from "vue";
import type { GraphDocument, GraphNode, NodeMeta } from "@/ts/schema";
import { guideHeightLimit, type DojoProject } from "@/types/dojo";
import type { WorkspaceFile } from "./useWorkspaceHistory";
import {
  emptyLongText,
  type LongTextOverflow,
  measureSectionEvent,
  longMinimum,
  longTextKey,
  longBodyText,
  savedLongHeight,
  withLongHeight,
  finishLongTextEvent,
  collapsibleLongText,
  coverImageId,
  authorAvatarId,
  coverChangedEvent,
  sectionResizeEvent,
  setLongMinimumEvent,
} from "@/utils/longSectionCanvas";

type SheetLayout = {
  file: WorkspaceFile;
  next: DojoProject;
  graph: GraphDocument;
};
interface SheetEdits<T> {
  current: ComputedRef<WorkspaceFile | undefined>;
  project: ComputedRef<DojoProject>;
  instance: () => LogicFlow | null;
  prepare: (
    file: WorkspaceFile,
    next: DojoProject,
    resize?: { id: string; y?: number },
  ) => T;
  updateLongGeometry: (layout: T) => void;
  remove: (layout: T) => void;
  record: (replace?: boolean) => void;
  save: (id: string) => void;
  report: (error: unknown) => void;
}

// Inline edits and handle gestures use the same validated layout as presets.
// Only the workspace owns the source project, merge and final graph commit.
export function useLongSheetEdits<T extends SheetLayout>({
  current,
  project,
  instance,
  prepare,
  updateLongGeometry,
  remove,
  record,
  save,
  report,
}: SheetEdits<T>) {
  let revision = 0;
  let overLimit: LongModel | undefined;
  const overflows = shallowRef<LongTextOverflow[]>([]);
  let auditFrame: number | undefined;
  function checkVisibleText() {
    if (auditFrame != null || typeof requestAnimationFrame === "undefined")
      return;
    const file = current.value,
      lf = instance();
    if (!file || !lf?.graphModel?.eventCenter) return;
    auditFrame = requestAnimationFrame(() => {
      auditFrame = undefined;
      if (current.value !== file || lf !== instance() || handle) return;
      const issues: LongTextOverflow[] = [];
      if (project.value.dojoLayout === "long")
        lf.graphModel.eventCenter.emit(measureSectionEvent, {
          overflows: issues,
        });
      if (issues.length || overflows.value.length) overflows.value = issues;
    });
  }
  function cancel() {
    revision++;
    overLimit = undefined;
    if (auditFrame != null) cancelAnimationFrame(auditFrame);
    auditFrame = undefined;
    if (overflows.value.length) overflows.value = [];
    clearTimeout(pendingLongSave);
    clearHandle();
  }
  function drawingChanged() {
    cancel();
    checkVisibleText();
  }
  watch(current, cancel, { flush: "sync" });
  onMounted(() => {
    instance()?.on(coverChangedEvent, saveCover);
    instance()?.on(sectionResizeEvent, resizeLongText);
    instance()?.on(setLongMinimumEvent, setLongMinimum);
    instance()?.on("node:resize", resizedByHandle);
    instance()?.on(finishLongTextEvent, finishLongText);
    instance()?.on("node:delete", deletedLongElement);
    instance()?.on(EventType.GRAPH_RENDERED, drawingChanged);
    instance()?.on(EventType.HISTORY_CHANGE, checkVisibleText);
  });
  onBeforeUnmount(() => {
    cancel();
    instance()?.off(coverChangedEvent, saveCover);
    instance()?.off(sectionResizeEvent, resizeLongText);
    instance()?.off(setLongMinimumEvent, setLongMinimum);
    instance()?.off("node:resize", resizedByHandle);
    instance()?.off(finishLongTextEvent, finishLongText);
    instance()?.off("node:delete", deletedLongElement);
    instance()?.off(EventType.GRAPH_RENDERED, drawingChanged);
    instance()?.off(EventType.HISTORY_CHANGE, checkVisibleText);
  });

  let pendingLongSave: ReturnType<typeof setTimeout> | undefined;
  function saveCover({ model }: { model: unknown }) {
    if (
      model &&
      current.value &&
      project.value.dojoLayout === "long" &&
      (instance()?.getNodeModelById(coverImageId) === model ||
        instance()?.getNodeModelById(authorAvatarId) === model)
    )
      save(current.value.id);
  }
  type LongModel = {
    id: string;
    height: number;
    properties?: {
      meta?: NodeMeta;
      text?: { content?: string; rich?: boolean };
    };
  };

  function finishLongText({ model }: { model: LongModel }) {
    if (!emptyLongText(model.properties?.text)) {
      // A layer can be selected and edited even when its empty row has no DOM.
      if (savedLongHeight(project.value, model.id) === 0)
        resizeLongText({ model, height: Math.max(1, model.height) });
      return;
    }
    if (collapsibleLongText(model.id, model.properties?.meta))
      resizeLongText({ model, height: 0 });
  }

  // A single selection can remove several fields. Collapse them together
  // after LogicFlow finishes changing the selection and before the next paint.
  const deletions = new WeakMap<WorkspaceFile, Set<string>>();
  function deletedLongElement({ data }: { data?: GraphNode }) {
    const file = current.value;
    if (!file || !data || project.value.dojoLayout !== "long") return;
    const managedImage =
      (data.id === coverImageId || data.id === authorAvatarId) &&
      data.type === "imageNode";
    if (
      !managedImage &&
      (data.type !== "textNode" ||
        !collapsibleLongText(data.id, data.properties.meta))
    )
      return;
    const batch = deletions.get(file);
    if (batch) {
      batch.add(data.id);
      return;
    }
    const ids = new Set([data.id]);
    deletions.set(file, ids);
    const expected = revision;
    queueMicrotask(() => {
      deletions.delete(file);
      if (revision !== expected) return;
      const lf = instance(),
        prior = project.value;
      if (
        !lf ||
        current.value !== file ||
        prior.dojoLayout !== "long" ||
        !lf.getNodeModelById("linkedPaper_long_dojo_long_page_paper")
      )
        return;
      let next = prior;
      for (const id of ids) {
        if (lf.getNodeModelById(id)) continue;
        if (id === authorAvatarId) {
          next = {
            ...next,
            longDetails: { ...next.longDetails, authorAvatar: false },
          };
          continue;
        }
        next =
          id === coverImageId
            ? { ...next, longSections: { ...next.longSections, cover: false } }
            : withLongHeight(next, id, 0);
      }
      if (next === prior) return;
      try {
        remove(prepare(file, next));
      } catch (error) {
        report(error);
      }
    });
  }

  // LogicFlow emits one resize for every pointer movement. Leave the preview
  // on the dragged model until release, then measure and move the rows once.
  let handle: { model: LongModel; start: GraphNode } | undefined;
  function clearHandle() {
    window.removeEventListener("mouseup", finishHandle, true);
    window.removeEventListener("blur", finishHandle);
    window.removeEventListener("pointercancel", finishHandle, true);
    handle = undefined;
  }
  function finishHandle() {
    if (!handle) return;
    const { model, start } = handle;
    clearHandle();
    if (instance()?.getNodeModelById(model.id) !== model) return;
    const minimum =
      start.properties.style.height === model.height
        ? longMinimum(model.properties?.meta)
        : model.height;
    setLongMinimum({ model, minimum, original: start });
    record();
  }
  function resizedByHandle({
    model,
    preData,
  }: {
    model: LongModel;
    preData?: GraphNode;
  }) {
    if (
      preData?.type !== "textNode" ||
      !model ||
      handle?.model === model ||
      project.value.dojoLayout !== "long" ||
      (!longTextKey(model.id) &&
        !longBodyText(model.id, model.properties?.meta))
    )
      return;
    clearTimeout(pendingLongSave);
    handle = { model, start: preData };
    window.addEventListener("mouseup", finishHandle, true);
    window.addEventListener("blur", finishHandle);
    window.addEventListener("pointercancel", finishHandle, true);
  }

  function setLongMinimum(request: {
    model: LongModel;
    minimum?: number;
    handled?: boolean;
    original?: GraphNode;
  }) {
    const { model, minimum = 0 } = request;
    const previous = project.value;
    const file = current.value;
    const lf = instance();
    if (
      !file ||
      !lf ||
      previous.dojoLayout !== "long" ||
      lf.getNodeModelById(model.id) !== model ||
      (!longTextKey(model.id) &&
        !longBodyText(model.id, model.properties?.meta))
    )
      return;
    request.handled = true;
    try {
      if (
        !Number.isFinite(minimum) ||
        minimum < 0 ||
        minimum > guideHeightLimit
      )
        throw new RangeError("文字高度超出长图上限，请调低后重试。");
      // Read the intrinsic height, not the previously reserved space.
      const actual = new Map([[model.id, -1]]);
      lf.graphModel.eventCenter.emit(measureSectionEvent, { heights: actual });
      const natural = actual.get(model.id)!;
      const reserved = Math.ceil(minimum);
      const next =
        natural > 0
          ? withLongHeight(previous, model.id, Math.max(reserved, natural))
          : previous;
      const layout = prepare(file, next, {
        id: model.id,
        y: request.original?.y,
      });
      const target = layout.graph.nodes.find((n) => n.id === model.id);
      if (!target) return;
      const meta = { ...target.properties.meta };
      if (reserved) meta.longMinHeight = reserved;
      else delete meta.longMinHeight;
      target.properties.meta = meta;
      updateLongGeometry(layout);
    } catch (error) {
      const start = request.original;
      const node = lf.getNodeModelById(model.id);
      if (start && node === model) {
        const { width, height } = start.properties.style;
        lf.graphModel.moveNodes(
          [node.id],
          (start.x ?? node.x) - node.x,
          (start.y ?? node.y) - node.y,
        );
        node.width = width;
        node.height = height;
        lf.setProperties(node.id, {
          width,
          height,
          style: start.properties.style,
        });
      }
      report(error);
    }
  }

  function resizeLongText({
    height,
    model,
  }: {
    height: number;
    model: LongModel;
  }) {
    const key = longTextKey(model.id);
    const body = longBodyText(model.id, model.properties?.meta);
    if ((!key && !body) || handle?.model === model) return;
    const preface = key === "prefaceText";
    const lf = instance();
    const file = current.value;
    const previous = project.value;
    if (
      !file ||
      !lf ||
      (preface && !previous.longSections?.preface) ||
      previous.dojoLayout !== "long" ||
      lf.getNodeModelById(model.id) !== model ||
      !Number.isFinite(height) ||
      height < 0 ||
      (height === 0 && !collapsibleLongText(model.id, model.properties?.meta))
    )
      return;
    clearTimeout(pendingLongSave);
    if (height > 0)
      height = Math.max(height, longMinimum(model.properties?.meta));
    const savedHeight = savedLongHeight(previous, model.id);
    // An edit within the same number of lines still needs a save, but does
    // not justify regenerating the whole strip on every keystroke.
    if (
      height > 0 &&
      (height === savedHeight ||
        (savedHeight === undefined && height === model.height))
    ) {
      overLimit = undefined;
      pendingLongSave = setTimeout(() => {
        if (current.value === file && instance() === lf) save(file.id);
      }, 220);
      return;
    }
    try {
      if (height > guideHeightLimit)
        throw new RangeError("文字过长，请精简后重试。");
      const layout = prepare(file, withLongHeight(previous, model.id, height), {
        id: model.id,
      });
      updateLongGeometry(layout);
      overLimit = undefined;
      if (savedHeight === 0 && height > 0) remeasureAfterLayout(layout);
    } catch (error) {
      // The editor already contains the new text. Keep that edit with the
      // last valid drawing when its requested layout exceeds the page budget.
      if (current.value === file && lf.getNodeModelById(model.id) === model) {
        save(file.id);
        checkVisibleText();
      }
      if (error instanceof RangeError) {
        if (overLimit !== model)
          report(
            new RangeError(
              "长图超出排版上限，文字仍保留在画布中。请精简或拆分后再出图。",
            ),
          );
        overLimit = model;
      } else report(error);
    }
  }

  // Preset changes replace LogicFlow models. Re-measure edited fields and
  // repair overflow in older hand-written ones in one additional layout.
  // Never perform this pass when loading a saved drawing or switching tabs.
  function remeasureAfterLayout({ file, graph, next }: T) {
    const lf = instance();
    if (next.dojoLayout !== "long" || !lf?.graphModel?.eventCenter) return;
    const heights = new Map<string, number>();
    const minimums = new Map<string, number>();
    for (const node of graph.nodes) {
      if (node.type !== "textNode" || node.properties.meta?.visible === false)
        continue;
      if (longTextKey(node.id) || longBodyText(node.id, node.properties.meta)) {
        const min = longMinimum(node.properties.meta);
        if (min) minimums.set(node.id, min);
        heights.set(node.id, savedLongHeight(next, node.id) ?? (min ? -1 : 0));
      }
    }
    if (!heights.size) return;
    const rendered = file.teamOutput;
    const expected = revision;
    void nextTick(() => {
      if (revision !== expected) return;
      requestAnimationFrame(() => {
        if (
          revision !== expected ||
          file !== current.value ||
          file.teamOutput !== rendered ||
          lf !== instance()
        )
          return;
        try {
          lf.graphModel.eventCenter.emit(measureSectionEvent, { heights });
          let measured = next;
          for (const [id, natural] of heights) {
            if (natural <= 0) continue;
            const height = Math.max(natural, minimums.get(id) ?? 0);
            if (height === savedLongHeight(next, id)) continue;
            if (height > guideHeightLimit)
              throw new RangeError("文字过长，请精简后重试。");
            measured = withLongHeight(measured, id, height);
          }
          if (measured !== next) {
            updateLongGeometry(prepare(file, measured));
            record(true);
          }
        } catch (error) {
          report(error);
        }
      });
    });
  }

  return { cancel, dragging: () => !!handle, remeasureAfterLayout, overflows };
}
