import { ref, shallowRef, watch } from "vue";
import type { useDojoWorkspace } from "./useDojoWorkspace";
import type { DojoEntry, DojoProject } from "@/types/dojo";
import type { GuideEntry } from "@/utils/guideLab/guideProject";
import { useGlobalMessage } from "@/ts/useGlobalMessage";

type Workspace = ReturnType<typeof useDojoWorkspace>;
type Selection =
  | { kind: "team"; entry: DojoEntry; slot?: number | null }
  | {
      kind: "dojo";
      project: DojoProject;
      focusItem?: GuideEntry["focusItem"];
      focusEntryId?: string;
      lineup?: number;
      slot?: number;
      original?: string;
    };

export function useWorkspaceEditors(workspace: Workspace) {
  const { current, roots, busy, activate, saveEntry, saveDojo } = workspace;
  const { showMessage } = useGlobalMessage();
  // Keep the source available for comparison without writing it into the file.
  const originals = new WeakMap<object, string>();
  const selection = shallowRef<Selection>();
  const error = ref("");
  function close() {
    selection.value = undefined;
    error.value = "";
  }
  watch([current, busy], close, { flush: "sync" });
  async function open(
    rootId: string,
    entryId?: string,
    origin?: { lineup?: number; slot?: number | null },
  ) {
    if (busy.value) return;
    if (!origin || rootId !== current.value?.id)
      await activate(rootId, entryId);
    const file = current.value;
    if (!file || file.id !== rootId || busy.value) return;
    close();
    const project = workspace.project.value;
    const entry = project?.entries.find((e) => e.id === entryId);
    if (project?.layout !== "dojo") {
      if (entry) selection.value = { kind: "team", entry, slot: origin?.slot };
      return;
    }
    const focusItem = roots.value
      .find((r) => r.id === rootId)
      ?.entries.find((e) => e.id === entryId)?.focusItem;
    if (entryId && !entry && !focusItem) return;
    selection.value = {
      kind: "dojo",
      project,
      focusItem,
      focusEntryId: entry?.id,
      lineup: origin?.lineup,
      slot: origin?.slot ?? undefined,
      original: originals.get(file),
    };
  }
  function synchronize(commit: () => void) {
    try {
      commit();
      close();
      showMessage("success", "已同步到画布");
    } catch (e) {
      const message =
        e instanceof Error ? e.message : "同步失败，已保留原画布。";
      if (selection.value) error.value = message;
      else showMessage("error", message);
    }
  }
  function applyTeam(entry: DojoEntry) {
    if (
      selection.value?.kind === "team" &&
      selection.value.entry.id === entry.id
    )
      synchronize(() => saveEntry(entry));
  }
  function applyDojo(next: DojoProject) {
    const active = selection.value;
    if (active?.kind === "dojo")
      synchronize(() => saveDojo(active.project, next));
  }
  function rememberOriginal(text?: string, append = false) {
    const file = current.value;
    if (!file || !text) return;
    const existing = append ? originals.get(file) : undefined;
    originals.set(file, existing ? existing + "\n\n" + text : text);
  }
  return {
    selection,
    error,
    open,
    close,
    applyTeam,
    applyDojo,
    rememberOriginal,
  };
}
