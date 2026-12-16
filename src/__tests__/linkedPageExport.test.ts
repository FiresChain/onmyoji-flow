import { expect, it } from "vitest";
import {
  sheetRects,
  sheetPixels,
  sheetZipFilename,
  tabFileStem,
} from "@/utils/linkedPageExport";
import { stackTeamCards } from "@/utils/teamCardLayout";
import type { GraphDocument } from "@/ts/schema";

const sheet = (id: string, height: number): GraphDocument => ({
  nodes: [
    {
      id: "linkedPaper_" + id,
      type: "vectorNode",
      x: 100,
      y: height / 2,
      width: 200,
      height,
      properties: {
        style: { width: 200, height },
        vector: {
          kind: "rect",
          fill: "transparent",
          stroke: "none",
          strokeWidth: 0,
          tileWidth: 200,
          tileHeight: height,
        },
      },
    },
  ],
  edges: [],
});

it("partitions a stack of differently sized pages edge to edge after save and reload", () => {
  const { graph } = stackTeamCards(
    { nodes: [], edges: [] },
    [sheet("a", 160), sheet("b", 240)],
    0,
  );
  const papers = JSON.parse(JSON.stringify(graph.nodes)).reverse();
  expect(sheetRects(papers, { x: 0, y: 0, width: 200, height: 400 })).toEqual([
    { left: 0, right: 1, top: 0, bottom: 0.4 },
    { left: 0, right: 1, top: 0.4, bottom: 1 },
  ]);
});

it("uses moved paper coordinates relative to the whole drawing, ignoring unrelated and hidden nodes", () => {
  const paper = {
    id: "linkedPaper_a",
    type: "vectorNode",
    width: 100,
    height: 200,
    x: 0,
    y: 70,
  };
  expect(
    sheetRects(
      [
        paper,
        { ...paper, id: "other" },
        { ...paper, id: "linkedPaper_b", visible: false },
      ],
      { x: -150, y: -80, width: 400, height: 500 },
    ),
  ).toEqual([{ left: 0.25, right: 0.5, top: 0.1, bottom: 0.5 }]);
});

it("trims the plugin's extra edge pixel at fractional zoom without changing scaled images", () => {
  expect(sheetPixels(1081, 1080, 1)).toBe(1080);
  expect(sheetPixels(2162, 1080, 2)).toBe(2160);
  expect(sheetPixels(900, 1080, 1)).toBe(900);
  expect(sheetPixels(1120, 1080, 1)).toBe(1120);
});

it("names archives with local time and keeps labels safe as file or directory names", () => {
  const date = new Date(2026, 0, 2, 3, 4, 5);
  expect(sheetZipFilename(["道馆/清杂"], date)).toBe(
    "道馆_清杂-20260102-030405.zip",
  );
  expect(sheetZipFilename(["道馆", "配装"], date)).toBe(
    "道馆等2个画布-20260102-030405.zip",
  );
  expect(tabFileStem("A\\B/C")).toBe("A_B_C");
  expect(tabFileStem("..")).toBe("画布");
  expect(tabFileStem("CON")).toBe("_CON");
  expect(tabFileStem("🌙".repeat(120))).toBe("🌙".repeat(52));
});
