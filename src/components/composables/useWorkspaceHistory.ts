import type LogicFlow from "@logicflow/core";
import { EventType } from "@logicflow/core";
import { onBeforeUnmount, onMounted, reactive } from "vue";
import type { useFilesStore } from "@/ts/useStore";
import type { GraphDocument } from "@/ts/schema";
import { sameValue } from "@/utils/dojoMerge";

export type WorkspaceFile = NonNullable<
  ReturnType<ReturnType<typeof useFilesStore>["getTab"]>
>;
type Frame = {
  graph: GraphDocument;
  output: WorkspaceFile["teamOutput"];
  title: Pick<WorkspaceFile, "name" | "label" | "isDefaultName">;
};
type Timeline = { frames: Frame[]; cursor: number };

export interface WorkspaceHistoryControls {
  canUndo: boolean;
  canRedo: boolean;
  checkpoint(): boolean;
  undo(): void;
  redo(): void;
}

// Keep unchanged layers (especially pasted images) shared between steps.
// The active graph and guide projections are independent, immutable snapshots.
function shareRows<T>(rows: T[], previous: T[]) {
  if (rows.length !== previous.length) return rows;
  let changed = false;
  const next = rows.map((row, i) => {
    if (sameValue(row, previous[i])) return previous[i];
    changed = true;
    return row;
  });
  return changed ? next : previous;
}

export function useWorkspaceHistory(options: {
  instance: () => LogicFlow | null;
  current: () => WorkspaceFile | undefined;
  snapshot: (file: WorkspaceFile) => GraphDocument;
  restore: (file: WorkspaceFile, live: GraphDocument, frame: Frame) => void;
  onFrame: (graph: GraphDocument) => void;
  blocked: () => boolean;
  report: (error: unknown) => void;
}) {
  // A replacement workspace can reuse IDs. Never share history by ID.
  const timelines = new WeakMap<WorkspaceFile, Timeline>();
  let owner: WorkspaceFile | undefined;
  let replay = false;

  const controls = reactive<WorkspaceHistoryControls>({
    canUndo: false,
    canRedo: false,
    checkpoint() {
      if (!owner || owner !== options.current() || replay || options.blocked())
        return false;
      record();
      return true;
    },
    undo: () => step(-1),
    redo: () => step(1),
  });
  function publish(line?: Timeline) {
    controls.canUndo = !!line && line.cursor > 0;
    controls.canRedo = !!line && line.cursor < line.frames.length - 1;
    const frame = line?.frames[line.cursor];
    if (frame && owner === options.current()) options.onFrame(frame.graph);
  }
  function record(graph?: GraphDocument, replace = false) {
    const file = owner;
    if (!file || replay || file !== options.current()) return;
    const line = timelines.get(file);
    if (!line) return;
    const frame = line.frames[line.cursor];
    const next = graph ?? options.snapshot(file);
    const output = file.teamOutput;
    if (frame) {
      const nodes = shareRows(next.nodes, frame.graph.nodes);
      const edges = shareRows(next.edges, frame.graph.edges);
      if (
        nodes === frame.graph.nodes &&
        edges === frame.graph.edges &&
        sameValue(frame.output, output)
      )
        return;
      graph = { nodes, edges };
    }
    const { name, label, isDefaultName } = file;
    const entry = {
      graph: graph ?? next,
      output,
      title: { name, label, isDefaultName },
    };
    if (replace && frame) {
      line.frames[line.cursor] = entry;
    } else {
      line.frames.splice(line.cursor + 1, Infinity, entry);
      if (line.frames.length > 50) line.frames.shift();
      line.cursor = line.frames.length - 1;
    }
    publish(line);
  }

  // Call only after the active tab has successfully rendered, with its layers
  // restored. A tab opened during an import may still have the previous ID.
  function open(file: WorkspaceFile) {
    owner = file;
    if (!timelines.has(file)) timelines.set(file, { frames: [], cursor: -1 });
    record();
    publish(timelines.get(file));
  }

  function step(direction: -1 | 1) {
    const file = owner;
    if (!file || file !== options.current() || options.blocked() || replay)
      return;
    const line = timelines.get(file);
    if (!line) return;
    try {
      // A keystroke may precede the debounced history:change notification.
      const live = options.snapshot(file);
      record(live);
      const target = line.cursor + direction;
      const frame = line.frames[target];
      if (!frame) return;
      replay = true;
      options.restore(file, live, frame);
      line.cursor = target;
      publish(line);
    } catch (error) {
      options.report(error);
    } finally {
      replay = false;
    }
  }

  // LogicFlow observes ordinary edits, but its graph-only undo stack spans
  // renders and cannot restore z-order, visibility or the accompanying guide.
  // Use those events as notifications only, never replay their graph data.
  const onEdit = () => {
    if (!options.blocked()) record();
  };
  function onRender() {
    const lf = options.instance();
    const stack = lf?.history?.undos;
    if (stack?.length > 1) stack.splice(0, stack.length - 1);
    const file = owner;
    if (replay || !file || file !== options.current()) return;
    queueMicrotask(() => {
      if (file === owner) record();
    });
  }
  const shortcuts = [
    [["cmd+z", "ctrl+z"], controls.undo],
    [["cmd+y", "ctrl+y", "cmd+shift+z", "ctrl+shift+z"], controls.redo],
  ] as const;
  onMounted(() => {
    const lf = options.instance();
    if (!lf) return;
    if (lf.history) lf.history.maxSize = 1;
    lf.on(EventType.HISTORY_CHANGE, onEdit);
    lf.on(EventType.GRAPH_RENDERED, onRender);
    for (const [keys, apply] of shortcuts) {
      lf.keyboard?.off(keys);
      lf.keyboard?.on(keys, () => {
        if (lf.keyboard.disabled || lf.graphModel.textEditElement) return true;
        apply();
        return false;
      });
    }
  });
  onBeforeUnmount(() => {
    const lf = options.instance();
    lf?.off(EventType.HISTORY_CHANGE, onEdit);
    lf?.off(EventType.GRAPH_RENDERED, onRender);
    for (const [keys] of shortcuts) lf?.keyboard?.off(keys);
    owner = undefined;
  });
  // Moving an entry between files is one transaction. Neither file may
  // rewind just its half and silently lose or duplicate an entry.
  function moved(from: WorkspaceFile, to: WorkspaceFile) {
    timelines.delete(from);
    timelines.delete(to);
    if (options.current() === to) open(to);
  }
  const hasChanges = (file: WorkspaceFile) =>
    (timelines.get(file)?.frames.length ?? 0) > 1;
  return { controls, open, record, moved, hasChanges };
}
