import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  useSnapshotPreview,
  type CapturedCanvas,
} from "@/components/composables/useSnapshotPreview";
import type { GraphDocument } from "@/ts/schema";
import { SnapshotImageError } from "@/utils/snapshotImages";

const graph = { nodes: [{ type: "textNode" }], edges: [] } as GraphDocument;
function makeSession(empty = false) {
  const state = { previewImage: null, previewVisible: false };
  const files = {
    activeFileId: "first",
    fileList: [
      { id: "first", name: "internal", label: "图/一" },
      { id: "blank", name: "空白", graphRawData: { nodes: [], edges: [] } },
      { id: "second", name: "图/一", graphRawData: graph },
      { id: "hidden", name: "隐藏", visible: false, graphRawData: graph },
    ],
  };
  const first = new Blob(["long"]);
  const cuts = [new Blob(["A"]), new Blob(["B"])];
  const capture = vi.fn(
    async (source?: GraphDocument): Promise<CapturedCanvas> => ({
      images: source ? cuts : [first],
      paged: !!source,
      continuous: !source,
      cover: false,
    }),
  );
  const report = vi.fn();
  const onIssues = vi.fn();
  const session = useSnapshotPreview(
    state,
    files,
    capture,
    report,
    () => (empty ? [] : graph.nodes),
    onIssues,
  );
  return { session, capture, report, first, cuts, state, onIssues };
}
beforeEach(() =>
  vi.stubGlobal("URL", {
    createObjectURL: vi.fn(() => "blob:page"),
    revokeObjectURL: vi.fn(),
  }),
);
afterEach(() => vi.unstubAllGlobals());

it("starts on the active tab, preserves tab order and uses each tab's actual PNGs in a mixed ZIP", async () => {
  const { session, capture, first, cuts } = makeSession();
  await session.open();
  expect(session.targets.value.map((t) => t.id)).toEqual(["first", "second"]);
  expect(session.selected.value).toEqual(["first"]);
  expect(session.count.value).toBe(1);
  expect(session.imageFilename.value).toBe("图_一.png");
  await session.check(["second", "first"]);
  expect(capture).toHaveBeenCalledTimes(1);
  await session.preview("second");
  expect(session.multiple.value).toBe(true);
  expect(session.count.value).toBe(2);
  session.selectPage(1);
  expect(session.imageFilename.value).toBe("图_一-02.png");
  expect(URL.createObjectURL).toHaveBeenLastCalledWith(cuts[1]);
  const entries = await session.archive();
  expect(entries.map((e) => e.name)).toEqual([
    "图_一.png",
    "图_一 (2)/图_一 (2)-01.png",
    "图_一 (2)/图_一 (2)-02.png",
  ]);
  expect(entries[0].image).toBe(first);
  expect(entries[2].image).toBe(cuts[1]);
  expect(capture).toHaveBeenCalledTimes(2);
  session.clear();
  expect(URL.revokeObjectURL).toHaveBeenCalledTimes(3);
});

it("uses the first nonempty tab when the editor is blank and exports its individual pages", async () => {
  const { session, capture } = makeSession(true);
  await session.open();
  expect(capture).toHaveBeenCalledWith(graph);
  expect(session.emptyActive.value).toBe(true);
  expect(session.selected.value).toEqual(["second"]);
  expect(session.paged.value).toBe(true);
  expect((await session.archive()).map((e) => e.name)).toEqual([
    "图_一-01.png",
    "图_一-02.png",
  ]);
});

it("reports clipping in previewed and lazily captured canvases without blocking the ZIP", async () => {
  const { session, capture, state, onIssues } = makeSession();
  capture.mockImplementation(async (source) => ({
    images: [new Blob()],
    paged: false,
    continuous: false,
    cover: false,
    overflows: [
      { id: "title", name: "阵容名称", excerpt: source ? "第二张" : "第一张" },
    ],
  }));
  await session.open();
  expect(state.previewImage).toBe("blob:page");
  expect(onIssues).toHaveBeenCalledWith("first", {
    missing: [],
    overflows: [{ id: "title", name: "阵容名称", excerpt: "第一张" }],
  });
  await session.check(["first", "second"]);
  expect(capture).toHaveBeenCalledTimes(1);
  expect(await session.archive()).toHaveLength(2);
  expect(session.shown.value).toBe("first");
  expect(onIssues).toHaveBeenLastCalledWith("second", {
    missing: [],
    overflows: [{ id: "title", name: "阵容名称", excerpt: "第二张" }],
  });
});

it("withholds a partial ZIP, shows the canvas with a missing image and retries it", async () => {
  const { session, capture, state, onIssues } = makeSession();
  await session.open();
  const missing = new SnapshotImageError([
    { id: "avatar", name: "千姬", reason: "failed" },
  ]);
  capture.mockRejectedValueOnce(missing);
  await session.check(["first", "second"]);
  let entries: Awaited<ReturnType<typeof session.archive>> | undefined;
  await session.run("打包", async () => {
    entries = await session.archive();
  });
  expect(entries).toEqual([]);
  expect(session.shown.value).toBe("second");
  expect(state.previewImage).toBeNull();
  expect(session.missingImages.value).toEqual(missing.issues);
  expect(onIssues).toHaveBeenLastCalledWith("second", {
    missing: missing.issues,
    overflows: [],
  });
  await session.retry();
  expect(capture).toHaveBeenLastCalledWith(graph, true);
  expect(session.missingImages.value).toEqual([]);
  expect(onIssues).toHaveBeenLastCalledWith("second", {
    missing: [],
    overflows: [],
  });
  expect(session.count.value).toBe(2);
  expect(state.previewImage).toBe("blob:page");
  expect(await session.archive()).toHaveLength(3);
});

it("switches back to the remaining tab and ignores a capture completing after close", async () => {
  const { session, capture, state, onIssues } = makeSession();
  await session.open();
  await session.check(["first", "second"]);
  await session.check(["second"]);
  expect(session.shown.value).toBe("second");
  await session.check(["first"]);
  expect(session.shown.value).toBe("first");
  expect(session.paged.value).toBe(false);
  session.clear();
  state.previewVisible = false;
  onIssues.mockClear();
  let finish!: (canvas: CapturedCanvas) => void;
  capture.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  const pending = session.open();
  session.clear();
  finish({
    images: [new Blob()],
    continuous: true,
    paged: false,
    cover: false,
  });
  await pending;
  expect(state.previewVisible).toBe(false);
  expect(state.previewImage).toBeNull();
  expect(onIssues).not.toHaveBeenCalled();
});
