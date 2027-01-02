import { expect, it, vi } from "vitest";
import { sameValue } from "@/utils/dojoMerge";
import { portableJSON } from "@/utils/portableArt";
import { artVersion } from "@/utils/artVersion";

it("旧稿和导出副本中的题图不算换图，用户替换的图片仍是修改", async () => {
  const bytes = "original image";
  const source =
    import.meta.env.BASE_URL +
    "theme-art/originals/art/moon.webp?v=" +
    artVersion(btoa(bytes));
  const url = "data:image/webp;base64," + btoa(bytes);
  expect(sameValue({ url: source }, { url })).toBe(true);
  expect(sameValue({ url }, { url: source })).toBe(true);
  expect(
    sameValue(
      { url: source },
      { url: "data:image/webp;base64," + btoa("replaced image") },
    ),
  ).toBe(false);
  const fetchImage = vi.fn(async () => ({
    ok: true,
    headers: new Headers({ "content-type": "image/webp" }),
    blob: async () => new Blob([bytes], { type: "image/webp" }),
  }));
  vi.stubGlobal("fetch", fetchImage);
  try {
    const outside = { url: "https://example.com/image.png" };
    const draft = [{ url: source }, { url: source }, outside, { text: source }];
    expect(JSON.parse(await portableJSON(draft))).toEqual([
      { url },
      { url },
      outside,
      { text: source },
    ]);
    expect(fetchImage).toHaveBeenCalledTimes(1);
    expect(draft[0]).toEqual({ url: source });
  } finally {
    vi.unstubAllGlobals();
  }
});

it("新版恢复本地画布时刷新内置图和预览，保留用户图片和嵌入副本", async () => {
  const { registerArt, previewArt } = await import("@/utils/builtinArt");
  const { normalizeGraphRawDataSchema } = await import("@/utils/graphSchema");
  const key = "originals/art/sample.webp";
  const old = registerArt(key, "a".repeat(20), "a-1", "b".repeat(20));
  const oldPreview = previewArt(old);
  const next = registerArt(key, "c".repeat(20), "c-1", "d".repeat(20));
  const legacy = import.meta.env.BASE_URL + "theme-art/" + key + "?v=a-1";
  const personal = "https://example.com/sample.webp";
  const embedded = "data:image/webp;base64,YQ==";
  const nodes = [old, legacy, personal, embedded].map((url, index) => ({
    id: String(index),
    type: "imageNode",
    properties: { image: { url } },
  }));
  const restored = normalizeGraphRawDataSchema({ nodes });
  expect(restored.nodes.map((n) => n.properties.image.url)).toEqual([
    next,
    next,
    personal,
    embedded,
  ]);
  expect(previewArt(old)).not.toBe(oldPreview);
  expect(previewArt(old)).toBe(previewArt(next));
  expect(nodes[0].properties.image.url).toBe(old);
});
