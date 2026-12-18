// A large workspace and its untouched predecessor may not fit together in
// localStorage. Publish a pointer only after the IndexedDB transaction commits.
const STORE = "snapshots";

function snapshotTransaction<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("onmyoji-flow.workspaces", 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      try {
        const tx = db.transaction(STORE, mode);
        const request = run(tx.objectStore(STORE));
        tx.oncomplete = () => resolve(request.result);
        tx.onabort = () => reject(tx.error);
      } catch (error) {
        reject(error);
      } finally {
        // Closing waits for the transaction above and avoids blocking upgrades.
        db.close();
      }
    };
  });
}

export function readSnapshot(key: string): Promise<string | undefined> {
  return snapshotTransaction("readonly", (store) => store.get(key));
}
export function writeSnapshot(key: string, value: string) {
  return snapshotTransaction("readwrite", (store) => store.add(value, key));
}
export function deleteSnapshot(key: string) {
  return snapshotTransaction("readwrite", (store) => store.delete(key));
}
