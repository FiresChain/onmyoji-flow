import { shallowRef, watch, type Ref } from "vue";
import { readImageDataUrl } from "./pastedImageNode";

export type Transfer = { loaded: number; total: number; rate: number };
type Listener = (state: Transfer) => void;

// Only the in-flight bytes are shared. Browser HTTP caching owns repeat visits.
const downloads = new Map<
  string,
  { result: Promise<string>; listeners: Set<Listener> }
>();

export function downloadThemeImage(url: string, report: Listener) {
  const running = downloads.get(url);
  if (running) {
    running.listeners.add(report);
    return running.result;
  }
  const listeners = new Set([report]);
  const result = new Promise<string>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("GET", url);
    request.responseType = "blob";
    request.timeout = 15000;
    let last = performance.now();
    let previous = 0;
    request.onprogress = (event) => {
      const now = performance.now();
      if (now - last < 120) return;
      const rate = (event.loaded - previous) / (now - last);
      previous = event.loaded;
      last = now;
      const encoded = request.getResponseHeader("Content-Encoding");
      const total =
        event.lengthComputable &&
        (!encoded || encoded === "identity") &&
        event.loaded <= event.total
          ? event.total
          : 0;
      for (const listener of listeners)
        listener({ loaded: event.loaded, total, rate });
    };
    const fail = () => reject(new Error("主题图片下载失败"));
    request.onerror = request.ontimeout = request.onabort = fail;
    request.onload = () => {
      if (
        request.status !== 200 ||
        !request.response?.type.startsWith("image/")
      )
        return fail();
      resolve(readImageDataUrl(request.response));
    };
    request.send();
  }).finally(() => downloads.delete(url));
  downloads.set(url, { result, listeners });
  return result;
}

export async function waitForThemeImages(root: Element) {
  const pending = Array.from(
    root.querySelectorAll<HTMLImageElement>("img[data-loading-src]"),
    (image) => downloads.get(image.dataset.loadingSrc!)?.result,
  );
  if (pending.length) await Promise.allSettled(pending);
}

// A click immediately applies the theme. A newly mounted canvas node can
// consume the same request without changing the URL in the saved document.
export function useThemeSource(source: Ref<string>) {
  const display = shallowRef<string>();
  watch(
    source,
    (url, _, cleanup) => {
      const job = downloads.get(url);
      if (!job) {
        display.value = url;
        return;
      }
      let active = true;
      cleanup(() => {
        active = false;
      });
      display.value = undefined;
      job.result.then(
        (data) => {
          if (active) display.value = data;
        },
        () => {
          if (active) display.value = url;
        },
      );
    },
    { immediate: true, flush: "sync" },
  );
  return display;
}
