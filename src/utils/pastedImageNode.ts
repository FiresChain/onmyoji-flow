import type LogicFlow from "@logicflow/core";
import { normalizePropertiesWithStyle } from "@/ts/nodeStyle";

type PastedImage = { url: string; width: number; height: number };

// Workspace autosave stores the entire graph in localStorage.
const maxInlineBytes = 512 * 1024;
const maxEmbeddedSide = 2048;

export function readImageDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

async function encodeCompactImage(image: HTMLImageElement): Promise<Blob> {
  const width = image.naturalWidth;
  const height = image.naturalHeight;
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) throw new Error("无法处理剪贴板图片");

  let scale = Math.min(1, maxEmbeddedSide / Math.max(width, height));
  for (;;) {
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/webp", 0.9),
    );
    if (blob?.size && blob.size <= maxInlineBytes) return blob;
    if (!blob || (canvas.width === 1 && canvas.height === 1)) {
      throw new Error("无法保存剪贴板图片");
    }
    scale *= 0.75;
  }
}

export async function preparePastedImage(file: File): Promise<PastedImage> {
  if (!file.type.startsWith("image/") || !file.size) {
    throw new Error("剪贴板中没有有效图片");
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const image = new Image();
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("无法读取剪贴板图片"));
      image.src = objectUrl;
    });
    const width = image.naturalWidth;
    const height = image.naturalHeight;
    if (!width || !height) throw new Error("无法读取剪贴板图片尺寸");

    const shouldCompact =
      file.size > maxInlineBytes ||
      Math.max(width, height) > maxEmbeddedSide ||
      file.type.split(";", 1)[0] === "image/svg+xml";
    const blob = shouldCompact ? await encodeCompactImage(image) : file;
    return { url: await readImageDataUrl(blob), width, height };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function insertPastedImage(
  lf: LogicFlow,
  image: PastedImage,
  index = 0,
) {
  const container: HTMLElement = lf.container;
  const bounds = container.getBoundingClientRect();
  const viewportWidth = bounds.width || lf.graphModel.width;
  const viewportHeight = bounds.height || lf.graphModel.height;
  const offset = Math.min(
    index * 24,
    Math.min(viewportWidth, viewportHeight) * 0.12,
  );
  const { x, y } = lf.getPointByClient(
    bounds.left + viewportWidth / 2 + offset,
    bounds.top + viewportHeight / 2 + offset,
  ).canvasOverlayPosition;
  const { SCALE_X, SCALE_Y } = lf.getTransform();
  const scale = Math.min(
    1,
    640 / image.width,
    480 / image.height,
    (viewportWidth * 0.75) / SCALE_X / image.width,
    (viewportHeight * 0.75) / SCALE_Y / image.height,
  );
  // The ordinary image renderer has a minimum frame. `contain` preserves
  // narrow and small images within that frame.
  const width = Math.max(150, Math.round(image.width * scale));
  const height = Math.max(120, Math.round(image.height * scale));
  return lf.addNode({
    type: "imageNode",
    x,
    y,
    properties: normalizePropertiesWithStyle(
      { image: { url: image.url, fit: "contain" } },
      { width, height },
    ),
  });
}
