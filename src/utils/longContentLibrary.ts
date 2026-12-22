import type { ContentLibrary, LongContent } from "@/types/longContent";

const DATABASE = "onmyoji-flow.long-content";
const STORE = "library";
const KEY = "content";

export function equivalentContent(a: LongContent, b: LongContent): boolean {
  if (a.kind === "cover") return b.kind === "cover" && a.url === b.url;
  return (
    b.kind === "author" &&
    a.name === b.name &&
    a.bio === b.bio &&
    a.avatar === b.avatar &&
    a.showName === b.showName &&
    a.showBio === b.showBio &&
    a.showAvatar === b.showAvatar
  );
}

// A hidden avatar node can still contain the theme's sample illustration.
// A name-only profile should match its canvas copy without storing that image.
export function matchesCanvasContent(saved: LongContent, live: LongContent) {
  if (
    saved.kind === "author" &&
    live.kind === "author" &&
    !saved.avatar &&
    !live.showAvatar
  )
    return equivalentContent(saved, { ...live, avatar: "" });
  return equivalentContent(saved, live);
}

function transact(
  change?: (library: ContentLibrary) => boolean,
): Promise<ContentLibrary> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(DATABASE, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      try {
        const tx = db.transaction(STORE, change ? "readwrite" : "readonly");
        const store = tx.objectStore(STORE);
        const request: IDBRequest<ContentLibrary | undefined> = store.get(KEY);
        let library: ContentLibrary;
        tx.oncomplete = () => resolve(library);
        tx.onabort = () => reject(tx.error);
        request.onsuccess = () => {
          library = request.result ?? { items: [], defaults: {} };
          try {
            // Read and write in the same transaction so other tabs see committed changes.
            if (change?.(library)) store.put(library, KEY);
          } catch (error) {
            reject(error);
            tx.abort();
          }
        };
      } catch (error) {
        reject(error);
      } finally {
        db.close();
      }
    };
  });
}

export function readContentLibrary(): Promise<ContentLibrary> {
  return transact();
}

export function sameLibrary(a: ContentLibrary, b: ContentLibrary) {
  return (
    a.defaults.author === b.defaults.author &&
    a.defaults.cover === b.defaults.cover &&
    a.items.length === b.items.length &&
    a.items.every(
      (item, index) =>
        item.id === b.items[index].id &&
        equivalentContent(item, b.items[index]),
    )
  );
}

export function saveContentLibrary(
  original: ContentLibrary,
  draft: ContentLibrary,
) {
  return transact((library) => {
    // The preferences dialog can stay open while a second tab edits the library.
    if (sameLibrary(library, draft)) return false;
    if (!sameLibrary(library, original))
      throw new Error("常用内容已在其他页面修改，请重新打开设置。");
    library.items = draft.items.map((item) => ({ ...item }));
    library.defaults = { ...draft.defaults };
    return true;
  });
}

export function defaultAuthorName(library: ContentLibrary) {
  const item = library.items.find(
    (item) => item.id === library.defaults.author,
  );
  return item?.kind === "author" ? item.name : "";
}
