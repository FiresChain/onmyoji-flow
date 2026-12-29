import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  useSnapshotPreview,
  type CapturedCanvas,
} from "@/components/composables/useSnapshotPreview";
import type { GraphDocument } from "@/ts/schema";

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
  const session = useSnapshotPreview(state, files, capture, report, () =>
    empty ? [] : graph.nodes,
  );
  return { session, capture, report, first, cuts, state };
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

it("switches back to the remaining tab and ignores a capture completing after close", async () => {
  const { session, capture, state } = makeSession();
  await session.open();
  await session.check(["first", "second"]);
  await session.check(["second"]);
  expect(session.shown.value).toBe("second");
  await session.check(["first"]);
  expect(session.shown.value).toBe("first");
  expect(session.paged.value).toBe(false);
  session.clear();
  state.previewVisible = false;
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
});
