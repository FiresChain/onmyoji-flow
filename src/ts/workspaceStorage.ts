import { computed, onScopeDispose, ref } from "vue";
import { strFromU8, strToU8, unzlibSync, zlibSync } from "fflate";

import {
  readSnapshot,
  writeSnapshot,
  deleteSnapshot,
} from "./workspaceOverflow";

// Keep the last pre-upgrade workspace readable by the old release. A rollback
// must never feed the old editor a guide format it does not understand.
const LEGACY = "filesStore";
const CURRENT = "filesStore.v3";
const RECOVERY = "filesStore.v3.pending";

export function needsThemeRestore() {
  try {
    const saved = localStorage.getItem(CURRENT) ?? localStorage.getItem(LEGACY);
    return Boolean(
      sessionStorage.getItem(RECOVERY) ||
      saved?.startsWith("idb:") ||
      /(?:builtin|pvp)-extra-/.test(saved ?? "") ||
      localStorage
        .getItem("onmyoji-flow.team-templates.v1")
        ?.includes("builtin-extra-"),
    );
  } catch {
    return true;
  }
}

export function downloadWorkspace(text: string, filename: string) {
  const url = URL.createObjectURL(
    new Blob([text], { type: "application/json;charset=utf-8" }),
  );
  try {
    const link = document.createElement("a");
    link.download = filename;
    link.href = url;
    link.click();
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function useWorkspaceStorage() {
  const saveWarning = ref("");
  const backup = ref<string | null>(null);
  let current: string | null = null;
  let stored: string | null = null;
  let generation = 0;
  let legacy: string | null = null;
  let initialized = false;
  let blocked = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pending: (() => string | undefined) | undefined;
  let writing: string | undefined;
  let recovery: string | undefined;

  function clearRecovery() {
    recovery = undefined;
    try {
      sessionStorage.removeItem(RECOVERY);
    } catch {
      // Session storage can be disabled independently of the main store.
    }
  }

  function withRecovery(saved: string | null) {
    try {
      const raw = sessionStorage.getItem(RECOVERY);
      if (!raw) return saved;
      const draft = JSON.parse(strFromU8(unzlibSync(strToU8(raw, true))));
      if (
        draft.base === (stored ?? legacy) &&
        typeof draft.text === "string" &&
        draft.text !== saved
      ) {
        recovery = draft.text;
        return draft.text as string;
      }
    } catch {
      // Fall back to the last committed workspace.
    }
    clearRecovery();
    return saved;
  }

  function discard(key: string | null) {
    if (key?.startsWith("idb:")) void deleteSnapshot(key).catch(() => {});
  }

  function cancel() {
    generation++;
    clearTimeout(timer);
    timer = undefined;
    pending = undefined;
    writing = undefined;
  }
  onScopeDispose(cancel);

  function protect(message: string) {
    cancel();
    blocked = true;
    backup.value = current ?? legacy;
    saveWarning.value =
      message + " 自动保存已暂停。如需保留本次修改，请导出工作区 JSON。";
  }

  function read() {
    cancel();
    recovery = undefined;
    initialized = true;
    blocked = false;
    saveWarning.value = "";
    current = stored = legacy = backup.value = null;
    try {
      stored = localStorage.getItem(CURRENT);
      legacy = localStorage.getItem(LEGACY);
      backup.value = legacy;
      if (stored?.startsWith("idb:")) {
        const ticket = generation;
        return readSnapshot(stored)
          .then((value) => {
            if (ticket !== generation) return undefined;
            if (typeof value !== "string") throw Error("工作区副本不存在");
            current = value;
            return withRecovery(value);
          })
          .catch(() => {
            if (ticket !== generation) return undefined;
            protect("无法读取大工作区，已保留浏览器内的存档。");
            return legacy;
          });
      }
      current = stored;
      return withRecovery(current ?? legacy);
    } catch {
      protect("无法读取浏览器存档。");
      return null;
    }
  }

  function reset() {
    cancel();
    try {
      localStorage.removeItem(LEGACY);
      localStorage.removeItem(CURRENT);
    } catch {
      protect("未能重置浏览器存档。");
      return false;
    }
    discard(stored);
    clearRecovery();
    current = stored = legacy = backup.value = null;
    initialized = true;
    blocked = false;
    saveWarning.value = "";
    return true;
  }

  function unchanged() {
    if (
      localStorage.getItem(CURRENT) === stored &&
      (stored !== null || localStorage.getItem(LEGACY) === legacy)
    )
      return true;
    protect("其他页面已修改工作区。");
    return false;
  }

  function save(serialize: () => string | undefined) {
    if (!initialized || blocked) return;
    cancel();
    pending = serialize;
    timer = setTimeout(commit, 1000);
  }

  // Page teardown may abort an IndexedDB transaction. Keep an emergency
  // copy in this tab only while the durable write is outstanding.
  function flush() {
    void commit();
    if (!writing || writing === recovery || blocked) return;
    try {
      const data = JSON.stringify({ base: stored ?? legacy, text: writing });
      const compressed = zlibSync(strToU8(data), { level: 1 });
      sessionStorage.setItem(RECOVERY, strFromU8(compressed, true));
      recovery = writing;
    } catch {
      clearRecovery();
      // The normal IndexedDB write is still running.
    }
  }

  async function commit() {
    const serialize = pending;
    if (!serialize || blocked) return;
    clearTimeout(timer);
    pending = undefined;
    timer = undefined;
    const ticket = generation;
    try {
      const next = serialize();
      if (next === undefined || !unchanged()) return;
      if (next !== current) {
        const before = stored;
        try {
          localStorage.setItem(CURRENT, next);
          stored = next;
        } catch (error) {
          if (
            (error as DOMException)?.name !== "QuotaExceededError" ||
            typeof indexedDB === "undefined"
          )
            throw error;
          const key = "idb:" + crypto.randomUUID();
          writing = next;
          await writeSnapshot(key, next);
          try {
            // Another tab, a reset or a more recent edit may have won
            // while IndexedDB committed. Never publish an obsolete pointer.
            if (ticket !== generation || !unchanged()) return;
            localStorage.setItem(CURRENT, key);
            stored = key;
          } finally {
            if (stored !== key) discard(key);
          }
        }
        current = next;
        discard(before);
      }
      if (recovery) clearRecovery();
      saveWarning.value = "";
      backup.value = legacy;
    } catch {
      if (ticket !== generation) return;
      backup.value = current ?? legacy;
      saveWarning.value =
        "浏览器未能保存，原存档未覆盖。请通过文件菜单导出当前工作区 JSON。";
    } finally {
      if (ticket === generation) writing = undefined;
    }
  }

  function exportSavedWorkspace() {
    if (backup.value === null) return;
    try {
      downloadWorkspace(backup.value, "onmyoji-flow-original.json");
    } catch {
      saveWarning.value = "原存档导出失败，请检查浏览器下载设置。";
    }
  }

  return {
    read,
    reset,
    cancel,
    protect,
    save,
    flush,
    hasRecovery: () => recovery !== undefined,
    saveWarning,
    exportSavedWorkspace,
    hasSavedWorkspaceBackup: computed(() => backup.value !== null),
  };
}
