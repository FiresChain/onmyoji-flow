import { zipSync } from "fflate";

export type PageRect = {
  left: number;
  top: number;
  right: number;
  bottom: number;
};
type Paper = {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  visible?: boolean;
  type: string;
};

export function isOutputPaper(node: { id?: string; type?: string }) {
  return (
    node.type === "vectorNode" &&
    (node.id?.startsWith("linkedPaper_") || node.id?.startsWith("videoCover_"))
  );
}

export function isVisibleOutputPaper(node: Paper) {
  return (
    isOutputPaper(node) &&
    node.visible !== false &&
    node.width > 0 &&
    node.height > 0
  );
}

// The snapshot plugin rounds a zoomed DOM rectangle up before multiplying
// by the display scale. Trim only that rounding margin, never downscale content.
export function sheetPixels(actual: number, logical: number, dpr: number) {
  const scale = Math.max(1, dpr || 1);
  const target = Math.ceil(logical * scale);
  return target > 0 && actual > target && actual - target <= Math.ceil(scale)
    ? target
    : actual;
}

// Match the zero-padding snapshot's SVG bounds, independent of canvas pan,
// zoom, display DPI and the snapshot plugin's large-image downscaling.
export function sheetRects(
  nodes: Paper[],
  bounds: { x: number; y: number; width: number; height: number },
): PageRect[] {
  if (!bounds?.width || !bounds.height) return [];
  return nodes
    .filter(isVisibleOutputPaper)
    .sort((a, b) => a.y - a.height / 2 - (b.y - b.height / 2) || a.x - b.x)
    .map((n) => ({
      left: (n.x - n.width / 2 - bounds.x) / bounds.width,
      top: (n.y - n.height / 2 - bounds.y) / bounds.height,
      right: (n.x + n.width / 2 - bounds.x) / bounds.width,
      bottom: (n.y + n.height / 2 - bounds.y) / bounds.height,
    }));
}

// Keep room for the page index, archive timestamp and extension, even for
// labels made entirely of four-byte characters.
export function tabFileStem(label: string) {
  const stem =
    Array.from(
      label
        .normalize("NFC")
        .replace(/[\\/:*?"<>|\x00-\x1f]/g, "_")
        .trim()
        .replace(/^[. ]+/, ""),
    )
      .slice(0, 52)
      .join("")
      .replace(/[. ]+$/, "") || "画布";
  return /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:[.]|$)/i.test(stem)
    ? "_" + stem
    : stem;
}

export function sheetFilename(stem: string, index?: number) {
  return (
    stem +
    (index === undefined ? "" : "-" + String(index + 1).padStart(2, "0")) +
    ".png"
  );
}

export function sheetZipFilename(labels: string[], now = new Date()) {
  const name =
    tabFileStem(labels[0] || "画布") +
    (labels.length > 1 ? `等${labels.length}个画布` : "");
  const pad = (value: number) => String(value).padStart(2, "0");
  const date = now.getFullYear() + pad(now.getMonth() + 1) + pad(now.getDate());
  const time =
    pad(now.getHours()) + pad(now.getMinutes()) + pad(now.getSeconds());
  return `${name}-${date}-${time}.zip`;
}

// Slice the original snapshot before painting the watermark. Page preview,
// individual download and the ZIP all use the same PNG bytes.
export async function renderSheetPages(
  source: string,
  pages: PageRect[],
  bounds?: { width: number; height: number },
  decorate?: (context: CanvasRenderingContext2D) => void,
) {
  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("快照加载失败"));
    img.src = source;
  });
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("无法创建分图画布");
  const width = bounds
    ? sheetPixels(image.width, bounds.width, window.devicePixelRatio)
    : image.width;
  const height = bounds
    ? sheetPixels(image.height, bounds.height, window.devicePixelRatio)
    : image.height;
  const results: Blob[] = [];
  for (const page of pages) {
    const x = Math.round(page.left * width);
    const y = Math.round(page.top * height);
    canvas.width = Math.round(page.right * width) - x;
    canvas.height = Math.round(page.bottom * height) - y;
    ctx.drawImage(
      image,
      x,
      y,
      canvas.width,
      canvas.height,
      0,
      0,
      canvas.width,
      canvas.height,
    );
    decorate?.(ctx);
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (data) => (data ? resolve(data) : reject(new Error("分图生成失败"))),
        "image/png",
      ),
    );
    results.push(blob);
  }
  return results;
}

export async function exportSheetZip(pages: { name: string; image: Blob }[]) {
  const files: Record<string, Uint8Array> = {};
  for (const { name, image } of pages) {
    files[name] = new Uint8Array(await image.arrayBuffer());
  }
  // PNG is already compressed. Store it as is to keep the UI responsive.
  return new Blob([zipSync(files, { level: 0 }).buffer as ArrayBuffer], {
    type: "application/zip",
  });
}
