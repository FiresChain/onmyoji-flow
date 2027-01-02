import { artVersion } from "./artVersion";
import { readImageDataUrl } from "./pastedImageNode";

import { currentArt, inlineVersion, isBuiltinArt } from "./builtinArt";

// A downloaded document or a pre-split workspace has the original data URL.
export function sameBuiltinArt(a: string, b: string) {
  const [url, data] = a.startsWith("data:") ? [b, a] : [a, b];
  if (!isBuiltinArt(url) || !/^data:image\/(?:webp|png);base64,/.test(data))
    return false;
  return inlineVersion(url) === artVersion(data.slice(data.indexOf(",") + 1));
}

// Only embed our own graphics. Never fetch arbitrary user-supplied URLs.
// Keep the synchronous path for documents with no externalized artwork.
export function portableJSON(payload: unknown): string | Promise<string> {
  const sources = new Set<string>();
  const text = JSON.stringify(
    payload,
    (key, value) => {
      if (key === "url" && isBuiltinArt(value)) sources.add(value);
      return value;
    },
    2,
  );
  if (!sources.size) return text;
  return Promise.all(
    Array.from(sources, async (source) => {
      const response = await fetch(currentArt(source), {
        redirect: "error",
        signal: AbortSignal.timeout(15000),
      });
      if (
        !response.ok ||
        !/^image\/(webp|png)\b/.test(response.headers.get("content-type") ?? "")
      )
        throw new Error("模板原图加载失败，请重试导出");
      return [source, await readImageDataUrl(await response.blob())] as const;
    }),
  ).then((entries) => {
    const images = new Map(entries);
    return JSON.stringify(
      JSON.parse(text),
      (key, value) => (key === "url" ? (images.get(value) ?? value) : value),
      2,
    );
  });
}
