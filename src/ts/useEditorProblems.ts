import {
  computed,
  getCurrentInstance,
  inject,
  provide,
  shallowReactive,
  type InjectionKey,
} from "vue";
import type { useFilesStore } from "./useStore";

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
type Sink = {
  showMessage: Report;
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
  const sink = { showMessage };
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
    return [...storage, ...(logs.get(file) ?? [])];
  });
  function clear() {
    logs.delete(current());
  }
  return { problems, clear, showMessage };
}
