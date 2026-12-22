import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope } from "vue";
import {
  deleteSnapshot,
  readSnapshot,
  writeSnapshot,
} from "@/ts/workspaceOverflow";
import { useWorkspaceStorage } from "@/ts/workspaceStorage";

vi.mock("@/ts/workspaceOverflow", () => ({
  deleteSnapshot: vi.fn(),
  readSnapshot: vi.fn(),
  writeSnapshot: vi.fn(),
}));

const currentKey = "filesStore.v3";
const legacyKey = "filesStore";
const original = '{"name":"previous workspace"}';
const legacy = '{ "name": "legacy workspace" }\n';
const largeSnapshot = JSON.stringify({ image: "a".repeat(512) });
const updatedSnapshot = JSON.stringify({ image: "b".repeat(512) });

const snapshots = new Map<string, string>();
const scopes: ReturnType<typeof effectScope>[] = [];

function openStorage() {
  const scope = effectScope();
  scopes.push(scope);
  return scope.run(useWorkspaceStorage)!;
}

function limitLocalStorage({ rejectMarker = false } = {}) {
  const setItem = Storage.prototype.setItem;
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (
    this: Storage,
    key,
    value,
  ) {
    if (
      key === currentKey &&
      (value.length > 256 || (rejectMarker && value.startsWith("idb:")))
    ) {
      throw new DOMException("quota", "QuotaExceededError");
    }
    setItem.call(this, key, value);
  });
}

describe("workspace storage overflow", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.resetAllMocks();
    vi.stubGlobal("indexedDB", { open: vi.fn() });
    snapshots.clear();
    localStorage.setItem(legacyKey, legacy);
    vi.mocked(writeSnapshot).mockImplementation(async (key, value) => {
      snapshots.set(key, value);
      return key;
    });
    vi.mocked(readSnapshot).mockImplementation(async (key) =>
      snapshots.get(key),
    );
    vi.mocked(deleteSnapshot).mockImplementation(async (key) => {
      snapshots.delete(key);
      return undefined;
    });
  });

  afterEach(() => {
    scopes.splice(0).forEach((scope) => scope.stop());
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
    localStorage.clear();
    sessionStorage.clear();
  });

  it("刷新中断大工作区的异步写入时，从本页恢复最近一版且不提前发布指针", async () => {
    limitLocalStorage();
    const storage = openStorage();
    await storage.read();
    storage.save(() => largeSnapshot);
    await vi.advanceTimersByTimeAsync(1000);
    const marker = localStorage.getItem(currentKey);
    vi.mocked(writeSnapshot).mockImplementationOnce(
      () => new Promise(() => {}),
    );
    storage.save(() => updatedSnapshot);
    storage.flush();
    storage.flush();
    expect(writeSnapshot).toHaveBeenCalledTimes(2);
    expect(localStorage.getItem(currentKey)).toBe(marker);
    const restored = openStorage();
    expect(await restored.read()).toBe(updatedSnapshot);
    expect(restored.hasRecovery()).toBe(true);
    restored.save(() => updatedSnapshot);
    await vi.advanceTimersByTimeAsync(1000);
    expect(sessionStorage.length).toBe(0);
    expect(localStorage.getItem(currentKey)).not.toBe(marker);
    expect(await openStorage().read()).toBe(updatedSnapshot);
  });

  it("离开时正在写入的旧副本不会盖过另一页面已提交的工作区", async () => {
    limitLocalStorage();
    const storage = openStorage();
    await storage.read();
    vi.mocked(writeSnapshot).mockImplementationOnce(
      () => new Promise(() => {}),
    );
    storage.save(() => largeSnapshot);
    await vi.advanceTimersByTimeAsync(1000);
    storage.flush();
    expect(storage.hasRecovery()).toBe(true);
    localStorage.setItem(currentKey, original);
    expect(await openStorage().read()).toBe(original);
    expect(sessionStorage.length).toBe(0);
  });

  it("preserves the earlier snapshot when saving the marker fails", async () => {
    limitLocalStorage();
    const storage = openStorage();
    await storage.read();
    storage.save(() => largeSnapshot);
    await vi.advanceTimersByTimeAsync(1000);
    const previousMarker = localStorage.getItem(currentKey);
    expect(previousMarker).toMatch(/^idb:/);

    vi.restoreAllMocks();
    limitLocalStorage({ rejectMarker: true });
    storage.save(() => updatedSnapshot);
    await vi.advanceTimersByTimeAsync(1000);

    expect(localStorage.getItem(currentKey)).toBe(previousMarker);
    expect(localStorage.getItem(legacyKey)).toBe(legacy);
    expect(storage.saveWarning.value).toBeTruthy();
    expect([...snapshots.values()]).toEqual([largeSnapshot]);
    expect(await openStorage().read()).toBe(largeSnapshot);
  });

  it("preserves inline workspace data when IndexedDB rejects the write", async () => {
    localStorage.setItem(currentKey, original);
    limitLocalStorage();
    vi.mocked(writeSnapshot).mockRejectedValueOnce(
      new DOMException("transaction aborted", "AbortError"),
    );
    const storage = openStorage();
    expect(await storage.read()).toBe(original);

    storage.save(() => largeSnapshot);
    await vi.advanceTimersByTimeAsync(1000);

    expect(writeSnapshot).toHaveBeenCalledOnce();
    expect(localStorage.getItem(currentKey)).toBe(original);
    expect(localStorage.getItem(legacyKey)).toBe(legacy);
    expect(storage.saveWarning.value).toBeTruthy();
    expect(await openStorage().read()).toBe(original);
  });

  it("reopens oversized saves and drops the old snapshot after replacement", async () => {
    limitLocalStorage();
    const storage = openStorage();
    expect(await storage.read()).toBe(legacy);
    storage.save(() => largeSnapshot);
    await vi.advanceTimersByTimeAsync(1000);
    const previousMarker = localStorage.getItem(currentKey);
    expect(previousMarker).toMatch(/^idb:/);
    expect(await openStorage().read()).toBe(largeSnapshot);

    storage.save(() => updatedSnapshot);
    await vi.advanceTimersByTimeAsync(1000);

    expect(localStorage.getItem(currentKey)).toMatch(/^idb:/);
    expect(localStorage.getItem(currentKey)).not.toBe(previousMarker);
    expect(localStorage.getItem(legacyKey)).toBe(legacy);
    expect(storage.saveWarning.value).toBe("");
    expect([...snapshots.values()]).toEqual([updatedSnapshot]);
    expect(await openStorage().read()).toBe(updatedSnapshot);
  });

  it("discards a pending snapshot when the workspace is reset", async () => {
    localStorage.setItem(currentKey, original);
    localStorage.setItem("other-app", "keep");
    limitLocalStorage();
    let finishWrite!: () => void;
    const pendingWrite = new Promise<void>((resolve) => {
      finishWrite = resolve;
    });
    vi.mocked(writeSnapshot).mockImplementationOnce(async (key, value) => {
      await pendingWrite;
      snapshots.set(key, value);
      return key;
    });
    const storage = openStorage();
    await storage.read();

    storage.save(() => largeSnapshot);
    await vi.advanceTimersByTimeAsync(1000);
    expect(writeSnapshot).toHaveBeenCalledOnce();
    expect(storage.reset()).toBe(true);
    finishWrite();
    await vi.advanceTimersByTimeAsync(0);

    expect(localStorage.getItem(currentKey)).toBeNull();
    expect(localStorage.getItem(legacyKey)).toBeNull();
    expect(localStorage.getItem("other-app")).toBe("keep");
    expect(snapshots.size).toBe(0);
    expect(await openStorage().read()).toBeNull();
  });
});
