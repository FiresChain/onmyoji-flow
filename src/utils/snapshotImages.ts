import type LogicFlow from "@logicflow/core";
import { waitForThemeImages } from "./themeTransfer";
import { nextTick } from "vue";
import { readImageDataUrl } from "./pastedImageNode";

const IMAGE_TIMEOUT_MS = 15_000;
const XLINK_NS = "http://www.w3.org/1999/xlink";

export interface SnapshotImageIssue {
  id?: string;
  name: string;
  reason: "failed" | "timeout";
}

export class SnapshotImageError extends Error {
  constructor(readonly issues: SnapshotImageIssue[]) {
    super("画布图片未加载完成");
    this.name = "SnapshotImageError";
  }
}

// Keep owner IDs on the DOM property only. The snapshot plugin puts the
// serialized SVG into a data URL, where %22 in a skill ID becomes a quote.
type CanvasImage = (HTMLImageElement | SVGImageElement) & {
  snapshotOwnerId?: string;
};

function imageSource(image: CanvasImage) {
  let source: string;
  if (image instanceof HTMLImageElement) {
    const hasCandidates =
      image.hasAttribute("srcset") ||
      image.parentElement?.localName === "picture";
    source =
      (hasCandidates && image.currentSrc) || image.getAttribute("src") || "";
  } else {
    source =
      image.getAttribute("href") ??
      image.getAttributeNS(XLINK_NS, "href") ??
      "";
  }
  source = source.trim();
  if (!source || source.startsWith("#") || source.startsWith("data:"))
    return source;
  try {
    return new URL(source, image.baseURI).href;
  } catch {
    return source;
  }
}

function isVisibleImage(image: CanvasImage, base: Element) {
  if (image.closest(".lf-anchor, .lf-rotate-control, .lf-resize-control"))
    return false;
  if (["hidden", "collapse"].includes(getComputedStyle(image).visibility))
    return false;
  // Check only the exported layer. The temporary graph's host has opacity: 0.
  for (
    let element: Element | null = image;
    element;
    element = element.parentElement
  ) {
    const style = getComputedStyle(element);
    if (
      element.hasAttribute("hidden") ||
      style.display === "none" ||
      style.opacity === "0"
    )
      return false;
    if (element === base) break;
  }
  return true;
}

function resourceName(source: string, baseURI: string) {
  if (/^(data|blob):/i.test(source)) return "";
  try {
    const { pathname, hostname } = new URL(source, baseURI);
    return decodeURIComponent(pathname.split("/").pop() || hostname);
  } catch {
    return source;
  }
}

async function loadImageData(
  source: string,
  signal: AbortSignal,
  retry: boolean,
) {
  let data = source;
  if (!source.startsWith("data:")) {
    const response = await fetch(source, {
      signal,
      cache: retry ? "reload" : "default",
    });
    if (!response.ok)
      throw new Error(`Image request returned ${response.status}`);
    data = await readImageDataUrl(await response.blob());
    data += new URL(source).hash;
  }
  if (signal.aborted) throw signal.reason;
  const probe = new Image();
  probe.src = data;
  await probe.decode();
  return data;
}

function replaceAttribute(
  image: Element,
  name: string,
  value: string | null,
  base: Element,
  restorations: (() => void)[],
) {
  const original = image.getAttribute(name);
  if (original === value) return;
  const assign = (next: string | null) => {
    if (name === "xlink:href") {
      if (next === null) image.removeAttributeNS(XLINK_NS, "href");
      else image.setAttributeNS(XLINK_NS, name, next);
    } else if (next === null) image.removeAttribute(name);
    else image.setAttribute(name, next);
  };
  assign(value);
  restorations.push(() => {
    if (base.contains(image) && image.getAttribute(name) === value)
      assign(original);
  });
}

export async function withSnapshotImageSources<T>(
  lf: LogicFlow,
  capture: () => Promise<T>,
  retry = false,
): Promise<T> {
  await nextTick();
  const root: HTMLElement | undefined = lf.graphModel?.rootEl;
  const base = root?.querySelector(".lf-base");
  if (!base) return capture();
  if (base.querySelector("img[data-loading-src]")) {
    await waitForThemeImages(base);
    await nextTick();
    if (!root.contains(base) || base.querySelector("img[data-loading-src]"))
      throw new Error("画布图片已变更，请重新出图");
  }

  const images = Array.from(
    base.querySelectorAll<CanvasImage>("img, svg image"),
    (image) => {
      const source = imageSource(image);
      const nodeId = image.snapshotOwnerId;
      const node = nodeId ? lf.getNodeModelById?.(nodeId) : undefined;
      const visible =
        !!source &&
        !source.startsWith("#") &&
        node?.visible !== false &&
        node?.properties?.meta?.visible !== false &&
        isVisibleImage(image, base);
      return { image, source, visible, nodeId, properties: node?.properties };
    },
  );
  if (!images.length) return capture();

  const abort = new AbortController();
  let timer: number;
  const timeout = new Promise<string>((resolve) => {
    timer = window.setTimeout(() => {
      resolve("timeout");
      abort.abort();
    }, IMAGE_TIMEOUT_MS);
  });
  const loads = new Map<string, Promise<string>>();
  const results = await Promise.all(
    images.map(({ source, visible }) => {
      // Keep the plugin from fetching empty or hidden sources as part of its traversal.
      if (!visible) return "data:,";
      if (!loads.has(source)) {
        loads.set(
          source,
          Promise.race([
            timeout,
            loadImageData(source, abort.signal, retry).catch(() => "failed"),
          ]),
        );
      }
      return loads.get(source);
    }),
  ).finally(() => window.clearTimeout(timer));

  if (
    !root.contains(base) ||
    images.some(
      ({ image, source }) =>
        !base.contains(image) || imageSource(image) !== source,
    )
  ) {
    throw new Error("画布图片已变更，请重新出图");
  }

  const issues = results.flatMap((reason, index): SnapshotImageIssue[] => {
    if (reason !== "failed" && reason !== "timeout") return [];
    const { image, source, nodeId, properties } = images[index];
    const file = resourceName(source, image.baseURI);
    const name =
      properties?.selectedAsset?.name ||
      properties?.meta?.name ||
      image.getAttribute("aria-label") ||
      image.querySelector("title")?.textContent ||
      (!nodeId && image.getAttribute("alt")) ||
      file ||
      image.getAttribute("alt") ||
      nodeId ||
      "图片";
    return [
      {
        id: nodeId,
        name,
        reason,
      },
    ];
  });
  if (issues.length) throw new SnapshotImageError(issues);

  const restorations: (() => void)[] = [];
  try {
    // Snapshot fetches and rewrites image attributes on the original DOM before
    // cloning. Supply checked data URLs for this capture and then restore them.
    images.forEach(({ image }, index) => {
      const source = results[index];
      if (image instanceof HTMLImageElement) {
        replaceAttribute(image, "src", source, base, restorations);
        replaceAttribute(image, "srcset", null, base, restorations);
        if (image.parentElement?.localName === "picture") {
          image.parentElement
            .querySelectorAll("source[srcset]")
            .forEach((source) =>
              replaceAttribute(source, "srcset", null, base, restorations),
            );
        }
      } else {
        replaceAttribute(image, "href", source, base, restorations);
        if (image.hasAttributeNS(XLINK_NS, "href"))
          replaceAttribute(image, "xlink:href", source, base, restorations);
      }
    });
    return await capture();
  } finally {
    restorations.reverse().forEach((restore) => restore());
  }
}
