import {
  computed,
  getCurrentInstance,
  inject,
  provide,
  shallowReactive,
  type InjectionKey,
} from "vue";
import type { useFilesStore } from "./useStore";
import type { SnapshotImageIssue } from "@/utils/snapshotImages";
import type { LongTextOverflow } from "@/utils/longSectionCanvas";

export type EditorProblem = {
  id: string;
  severity: "error" | "warning" | "info";
  message: string;
  hint: string;
  nodeId?: string;
  entryId?: string;
  action?: "backup";
};
type FileStore = ReturnType<typeof useFilesStore>;
type Scope = object;
type Report = (
  type: EditorProblem["severity"] | "success",
  message: string,
  location?: Partial<Pick<EditorProblem, "nodeId" | "entryId" | "hint">>,
) => void;
type CaptureIssues = {
  missing: SnapshotImageIssue[];
  overflows: LongTextOverflow[];
};
type Sink = {
  showMessage: Report;
  capture: (fileId: string, issues: CaptureIssues) => void;
};
const key: InjectionKey<Sink> = Symbol("flow-problems");
// Vue inject looks at ancestors only. Composables called by the editor root
// itself must use its own sink too, including when embedded in another editor.
const roots = new WeakMap<object, Sink>();
export function useProblemSink() {
  const owner = getCurrentInstance();
  return owner && (roots.get(owner) ?? inject(key, null));
}
export function useEditorProblems(store: FileStore) {
  const logs = shallowReactive(new WeakMap<Scope, EditorProblem[]>());
  const images = shallowReactive(new WeakMap<Scope, EditorProblem[]>());
  const empty = {};
  const current = () => store.getTab(store.activeFileId) ?? empty;
  let serial = 0;
  const showMessage: Report = (type, message, location = {}) => {
    if (!message) return;
    const scope = current();
    const severity = type === "success" ? "info" : type;
    const rows = logs.get(scope) ?? [];
    const row: EditorProblem = {
      id: "event:" + ++serial,
      severity,
      message,
      hint: "",
      ...location,
    };
    logs.set(
      scope,
      [
        row,
        ...rows.filter(
          (old) =>
            old.message !== message ||
            old.nodeId !== row.nodeId ||
            old.entryId !== row.entryId,
        ),
      ].slice(0, 100),
    );
  };
  function capture(fileId: string, { missing }: CaptureIssues) {
    const file = store.getTab(fileId);
    if (!file) return;
    // Live text diagnostics already track corrections. Never duplicate a frozen
    // clipping report from the export preview in the current canvas.
    images.set(
      file,
      missing.map((item, index) => ({
        id: "image:" + (item.id ?? index),
        severity: "error",
        nodeId: item.id,
        message:
          "「" +
          item.name +
          "」" +
          (item.reason === "timeout" ? "加载超时" : "加载失败"),
        hint: "检查或替换图片后重试导出。",
      })),
    );
  }
  const sink = { showMessage, capture };
  const owner = getCurrentInstance();
  if (owner) {
    roots.set(owner, sink);
    provide(key, sink);
  }
  const problems = computed<EditorProblem[]>(() => {
    const file = current();
    const storage: EditorProblem[] = store.saveWarning
      ? [
          {
            id: "storage",
            severity: "error",
            message: store.saveWarning,
            action: store.hasSavedWorkspaceBackup ? "backup" : undefined,
            hint: store.hasSavedWorkspaceBackup
              ? "导出原存档，避免覆盖已有作品。"
              : "请先导出工作区 JSON 备份。",
          },
        ]
      : [];
    return [...storage, ...(images.get(file) ?? []), ...(logs.get(file) ?? [])];
  });
  function clear() {
    logs.delete(current());
  }
  return { problems, clear, showMessage, capture };
}
