import { expect, it } from "vitest";
import { parseGuideDraft } from "../utils/guideLab/draft";
import { examples } from "../utils/guideLab/examples";
import { extractGuide } from "../utils/guideLab/extractor.js";
import { toLineupMatchup } from "../utils/guideLab/lineupEditor";

const fast = "00000000-0000-4000-8000-000000000001";
const slow = "00000000-0000-4000-8000-000000000002";
const builds = [
  { hero: "鬼吞", sets: "油赤子", buildId: fast },
  { hero: "鬼吞", sets: "火灵", buildId: slow },
];

it("把内置离封示例中明确的翻牌展开为阵容，保留手位未写明的原话", () => {
  const { text } = examples.find(({ text }) => text.startsWith("vs 离封\n"))!;
  const input = parseGuideDraft(extractGuide(text)).matchups[0];
  const result = toLineupMatchup(input);

  expect(result.condition).toBe("离封");
  expect(result.base[0]).toEqual(input.base[0]);
  const firstThree = [["sp祸津神"], ["思金神"], ["石长姬"]];
  expect(result.base.slice(1)).toEqual([
    {
      label: "对方偏坐地",
      picks: [...firstThree, ["鬼吞"], ["禅镜"]],
      onmyoji: ["神乐", "源赖光"],
    },
    {
      label: "对方本质是挖土",
      picks: [...firstThree, ["咲耶"], ["阎魔"]],
      onmyoji: ["神乐", "源赖光"],
    },
    {
      label: "对方协战",
      picks: [...firstThree, ["孔雀"], ["奶切"]],
      onmyoji: ["神乐", "源赖光"],
    },
  ]);
  expect(result.operations).toEqual(["对方出阎魔可能接猫川，我们出孔雀"]);
  expect(result.changes).toEqual([]);
  expect(toLineupMatchup(result)).toEqual(result);
  expect(input.changes).toHaveLength(4);
});

it("保留同手多号机的来源，为替换手读取自身引用并独立复制阵容", () => {
  const input = parseGuideDraft({
    builds,
    matchups: [
      {
        base: [
          {
            picks: [["鬼吞", "鬼吞"], ["石长姬"]],
            onmyoji: ["神乐"],
            buildRefs: { 1: [fast, slow] },
          },
        ],
        changes: [
          { pickOverrides: { 2: ["奶切"] } },
          {
            pickOverrides: { 1: ["鬼吞", "鬼吞"] },
            buildRefs: { 1: [slow, fast] },
          },
          { pickOverrides: { 1: ["鬼吞"] } },
        ],
      },
    ],
  }).matchups[0];
  const result = toLineupMatchup(input);
  expect(result.base.map((row) => row.buildRefs)).toEqual([
    { 1: [fast, slow] },
    { 1: [fast, slow] },
    { 1: [slow, fast] },
    undefined,
  ]);
  expect(result.base[1].picks).toEqual([
    ["鬼吞", "鬼吞"],
    ["奶切"],
    [],
    [],
    [],
  ]);
  expect(result.base[1]).not.toHaveProperty("label");
  expect(parseGuideDraft({ builds, matchups: [result] }).matchups).toEqual([
    result,
  ]);

  result.base[1].picks[0].splice(0, 1);
  result.base[1].onmyoji[0] = "晴明";
  result.base[1].buildRefs![1][0] = null;
  result.base[2].buildRefs![1][0] = null;
  expect(result.base[0]).toEqual(input.base[0]);
  expect(input.base[0].picks[0]).toEqual(["鬼吞", "鬼吞"]);
  expect(input.base[0].onmyoji).toEqual(["神乐"]);
  expect(input.base[0].buildRefs![1]).toEqual([fast, slow]);
  expect(input.changes[1].buildRefs![1]).toEqual([slow, fast]);
});

it("多条底阵只按明确来源继承，完整五手保留空手且仅显式继承阴阳师", () => {
  const matchups = [
    {
      base: [
        {
          picks: [["鬼吞"], ["石长姬"]],
          onmyoji: ["神乐"],
          buildRefs: { 1: [fast] },
        },
        {
          picks: [["鬼吞"], ["阎魔"]],
          onmyoji: ["源赖光"],
          buildRefs: { 1: [slow] },
        },
      ],
      changes: [
        { pickOverrides: { 4: ["孔雀"] } },
        { baseRef: 1, pickOverrides: { 4: ["奶切"] } },
        { baseRef: 0, fullPicks: [[], ["孔雀"]] },
        { fullPicks: [["鬼吞"]], buildRefs: { 1: [slow] } },
      ],
    },
  ];
  const input = parseGuideDraft({ builds, matchups }).matchups[0];
  expect(toLineupMatchup(input).base.slice(2)).toEqual([
    { picks: [[], [], [], ["孔雀"], []], onmyoji: [] },
    {
      picks: [["鬼吞"], ["阎魔"], [], ["奶切"], []],
      onmyoji: ["源赖光"],
      buildRefs: { 1: [slow] },
    },
    { picks: [[], ["孔雀"], [], [], []], onmyoji: ["神乐"] },
    {
      picks: [["鬼吞"], [], [], [], []],
      onmyoji: [],
      buildRefs: { 1: [slow] },
    },
  ]);
  const sole = {
    ...input,
    base: input.base.slice(0, 1),
    changes: [input.changes[3]],
  };
  expect(toLineupMatchup(sole).base[1].onmyoji).toEqual([]);
});

it("保留未定位候选和仅条件的说明，给已选配装的推断手位标注待确认", () => {
  const input = parseGuideDraft({
    builds,
    matchups: [
      {
        base: [{ picks: [["石长姬"]], onmyoji: ["神乐"] }],
        operations: ["对方坐地，我方出孔雀。"],
        changes: [
          {
            when: "对方坐地",
            inferredSlot: true,
            pickOverrides: { 5: ["孔雀"] },
          },
          {
            when: "对方先手",
            inferredSlot: true,
            pickOverrides: { 4: ["鬼吞"] },
            buildRefs: { 4: [fast] },
            unplaced: ["奶切"],
          },
          { when: "对方协战", unplaced: ["孔雀"] },
          {
            when: "对方后手",
            inferredSlot: true,
            pickOverrides: { 5: ["禅镜"] },
          },
          { when: "保留鬼火" },
        ],
      },
    ],
  }).matchups[0];
  const result = toLineupMatchup(input);
  expect(result.base.slice(1)).toEqual([
    {
      label: "对方先手（手位待确认）",
      picks: [["石长姬"], [], [], ["鬼吞"], []],
      onmyoji: ["神乐"],
      buildRefs: { 4: [fast] },
    },
  ]);
  expect(result.operations).toEqual([
    "对方坐地，我方出孔雀。",
    "手位待确认：对方先手，奶切",
    "手位待确认：对方协战，孔雀",
    "手位待确认：对方后手，五手候选 禅镜",
    "保留鬼火",
  ]);
});

it("只删掉完全由阵容表达的整条说明", () => {
  const notes = [
    "对方协战，我方第五手上奶切、第四手选孔雀或咲耶。",
    "对方协战，我方四手选孔雀或咲耶，五手上奶切，再让神乐拉石长姬。",
    "对方协战，我方四手选孔雀或咲耶，五手可能上奶切。",
    "对方协战，我方四手选孔雀或咲耶，五手不要上奶切。",
    "对方协战，我方四手选孔雀，五手上奶切。",
    "对方后手，我方四手选孔雀或咲耶，五手上奶切。",
    "四手选孔雀或咲耶，五手上奶切。",
    "对方抢速，我方换成鬼吞+阎魔+孔雀+咲耶+奶切。",
    "对方抢速，我方换成鬼吞+阎魔+孔雀+咲耶+奶切+神乐。",
  ];
  const input = parseGuideDraft({
    matchups: [
      {
        operations: notes,
        changes: [
          {
            when: "对方协战",
            pickOverrides: { 4: ["孔雀", "咲耶"], 5: ["奶切"] },
          },
          {
            when: "对方抢速",
            fullPicks: [["鬼吞"], ["阎魔"], ["孔雀"], ["咲耶"], ["奶切"]],
          },
        ],
      },
    ],
  }).matchups[0];
  expect(toLineupMatchup(input).operations).toEqual([
    ...notes.slice(1, 7),
    notes[8],
  ]);
  expect(input.operations).toEqual(notes);
});

it("可重读展开后的旧稿阵容上限，满长条件的待确认标记进入说明", () => {
  const when = "对方".repeat(500);
  const input = parseGuideDraft({
    builds,
    matchups: [
      {
        base: Array.from({ length: 12 }, () => ({ picks: [["石长姬"]] })),
        changes: [
          ...Array.from({ length: 39 }, () => ({
            pickOverrides: { 2: ["孔雀"] },
          })),
          {
            when,
            pickOverrides: { 2: ["鬼吞"] },
            inferredSlot: true,
            buildRefs: { 2: [fast] },
          },
        ],
      },
    ],
  }).matchups[0];
  const result = toLineupMatchup(input);
  expect(result.base).toHaveLength(52);
  expect(result.base[51].label).toBe(when);
  expect(result.operations).toEqual([`手位待确认：${when}`]);
  expect(parseGuideDraft({ builds, matchups: [result] }).matchups).toEqual([
    result,
  ]);
});

it("导入时仅跳过完全重复的展开，不漏掉条件说明、原有同阵容和多号机", () => {
  const row = {
    picks: [["甲"], ["乙"], ["丙"], ["鬼吞"], ["孔雀", "奶切"]],
    onmyoji: ["神乐"],
  };
  const note = "咲耶慢的可以4出鬼吞，5看情况补，4吞也很强力";
  const match = parseGuideDraft({
    builds,
    matchups: [
      {
        base: [
          { ...row, label: "偏中速" },
          { ...row, label: "备选" },
        ],
        operations: [note],
        changes: [
          { baseRef: 0, when: "咲耶慢的", pickOverrides: { 4: ["鬼吞"] } },
          { baseRef: 0, when: "协战", pickOverrides: { 5: ["孔雀"] } },
          {
            baseRef: 0,
            when: "抢速",
            pickOverrides: { 4: ["鬼吞"] },
            buildRefs: { 4: [fast] },
          },
          { baseRef: 1, when: "另一种情况", pickOverrides: { 4: ["鬼吞"] } },
        ],
      },
    ],
  }).matchups[0];
  const result = toLineupMatchup(match);
  expect(result.base.map((item) => item.label)).toEqual([
    "偏中速",
    "备选",
    "协战",
    "抢速",
  ]);
  expect(result.base[3].buildRefs?.[4]).toEqual([fast]);
  expect(result.operations).toContain(note);
  expect(result.operations.some((line) => line.includes("另一种情况"))).toBe(
    true,
  );
});
