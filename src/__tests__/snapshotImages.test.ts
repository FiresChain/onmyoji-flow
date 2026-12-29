import type LogicFlow from "@logicflow/core";
import { afterEach, expect, it, vi } from "vitest";
import { withSnapshotImageSources } from "@/utils/snapshotImages";

const XLINK_NS = "http://www.w3.org/1999/xlink";
const DATA_URL = "data:image/png;base64,cGljdHVyZQ==";

function graph(contents: string) {
  const host = document.createElement("div");
  host.style.opacity = "0";
  host.innerHTML = `<div><svg><g class="lf-base">${contents}</g></svg><img src="/toolbar.png"></div>`;
  document.body.append(host);
  const root = host.firstElementChild;
  const node = {
    properties: { selectedAsset: { name: "千姬", avatar: "/portrait.png" } },
  };
  const lf = {
    graphModel: { rootEl: root },
    getNodeModelById: (id: string) => (id === "portrait" ? node : undefined),
  } as unknown as LogicFlow;
  return { lf, root, node };
}

function installImageDecoder() {
  const decode = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal(
    "Image",
    class {
      decode = decode;
    },
  );
  return decode;
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

it("blocks a missing portrait, then exports the same named resource after one cache-bypassing retry", async () => {
  const { lf, root, node } = graph(`
    <foreignObject>
      <img src="/portrait.png">
      <img src="/hidden.png" style="display:none"><img src="">
    </foreignObject>
    <image xlink:href="/portrait.png"></image>
  `);
  const decode = installImageDecoder();
  const fetchImage = vi.fn().mockResolvedValue({ ok: false, status: 404 });
  vi.stubGlobal("fetch", fetchImage);
  const portrait = root.querySelector<HTMLImageElement>(
    "img[src='/portrait.png']",
  );
  const svgImage = root.querySelector("image");
  Object.assign(portrait, { snapshotOwnerId: "portrait" });
  const capture = vi.fn(async () => {
    expect(portrait.getAttribute("src")).toBe(DATA_URL);
    expect(svgImage.getAttribute("href")).toBe(DATA_URL);
    expect(svgImage.getAttributeNS(XLINK_NS, "href")).toBe(DATA_URL);
    return "exported";
  });

  await expect(withSnapshotImageSources(lf, capture)).rejects.toMatchObject({
    name: "SnapshotImageError",
    issues: expect.arrayContaining([
      { id: "portrait", name: "千姬", reason: "failed" },
    ]),
  });
  expect(capture).not.toHaveBeenCalled();
  expect(fetchImage).toHaveBeenCalledTimes(1);

  fetchImage.mockResolvedValue({
    ok: true,
    blob: async () => new Blob(["picture"], { type: "image/png" }),
  });
  let finishDecode: () => void;
  decode.mockImplementationOnce(
    () =>
      new Promise<void>((resolve) => {
        finishDecode = resolve;
      }),
  );
  const retry = withSnapshotImageSources(lf, capture, true);
  await vi.waitFor(() => expect(decode).toHaveBeenCalledTimes(1));
  expect(capture).not.toHaveBeenCalled();
  finishDecode();
  await expect(retry).resolves.toBe("exported");
  expect(fetchImage).toHaveBeenCalledTimes(2);
  expect(fetchImage).toHaveBeenLastCalledWith(
    new URL("/portrait.png", document.baseURI).href,
    expect.objectContaining({ cache: "reload" }),
  );
  expect(portrait.getAttribute("src")).toBe("/portrait.png");
  expect(svgImage.getAttribute("href")).toBeNull();
  expect(svgImage.getAttributeNS(XLINK_NS, "href")).toBe("/portrait.png");
  expect(node.properties.selectedAsset.avatar).toBe("/portrait.png");
});

it("waits for inline images to decode and reports the resource that still has not loaded", async () => {
  vi.useFakeTimers();
  const { lf } = graph(`
    <foreignObject><img src="${DATA_URL}"><img src="/slow.png"></foreignObject>
  `);
  const decode = installImageDecoder();
  let finishDecode: () => void;
  decode.mockImplementationOnce(
    () =>
      new Promise<void>((resolve) => {
        finishDecode = resolve;
      }),
  );
  const fetchImage = vi.fn(() => new Promise(() => {}));
  vi.stubGlobal("fetch", fetchImage);
  const capture = vi.fn();

  const pending = expect(
    withSnapshotImageSources(lf, capture),
  ).rejects.toMatchObject({
    issues: [{ name: "slow.png", reason: "timeout" }],
  });
  await vi.advanceTimersByTimeAsync(500);
  finishDecode();
  expect(capture).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(14_500);
  await pending;
  expect(fetchImage).toHaveBeenCalledTimes(1);
});

it("preserves an image source that changes during capture", async () => {
  const { lf, root } = graph(
    `<foreignObject><img src="/portrait.png"></foreignObject>`,
  );
  installImageDecoder();
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({
      ok: true,
      blob: async () => new Blob(["picture"], { type: "image/png" }),
    }),
  );
  const portrait = root.querySelector<HTMLImageElement>("img");
  const failure = new Error("Capture interrupted");

  await expect(
    withSnapshotImageSources(lf, async () => {
      portrait.setAttribute("src", "/new-portrait.png");
      throw failure;
    }),
  ).rejects.toBe(failure);
  expect(portrait.getAttribute("src")).toBe("/new-portrait.png");
});
