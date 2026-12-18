import type { GuideDocument } from "@/types/guideDocument";
import { expect, it } from "vitest";
import { parseGuideDraft } from "../utils/guideLab/draft";
import { createGuideProject } from "../utils/guideLab/guideProject";
import { textProject, textRecords } from "../utils/guideTextAdapter";

const fast = "00000000-0000-4000-8000-000000000001";
const slow = "00000000-0000-4000-8000-000000000002";

function document(records: ReturnType<typeof textRecords>): GuideDocument {
  return {
    version: 3,
    layout: "dojo",
    title: "画布标题",
    theme: "builtin-moon",
    note: "",
    presentation: {},
    showNames: true,
    showSpeed: true,
    showQr: false,
    ...records,
  };
}

it("在文本记录中保留未知名称、同手多号机、配置字段和原有条目标识", () => {
  const draft = parseGuideDraft(
    {
      title: "草稿标题",
      builds: [
        {
          hero: "未识别式神",
          buildId: fast,
          sets: "火灵",
          main246: [["速度"], ["生命", "防御"], null],
          twoPiece: "生命两件套",
          metric: "总速度",
          requirements: [{ value: "速度至少200", kind: "hard" }],
          notes: ["备注"],
        },
        { hero: "未识别式神", buildId: slow, sets: "共潜" },
        ...Array.from({ length: 4 }, () => ({ hero: "式神待确认" })),
      ],
      matchups: [
        {
          condition: "敌方先手",
          base: [
            {
              label: "快攻",
              picks: [["未识别式神", "未识别式神", "保留原名", "鬼吞"]],
              buildRefs: { 1: [fast, slow, null, "code:source_2:6"] },
              onmyoji: ["未识别阴阳师", "神乐"],
            },
          ],
          operations: ["留火", "补控制"],
        },
        { condition: "没有阵容的说明", operations: ["留火"] },
      ],
      onmyoji: [{ name: "神乐", skills: ["疾风"], when: "历史说明" }],
      unresolved: ["待核对配速"],
    },
    { projectRefs: true },
  );
  const input = createGuideProject(draft, "builtin-ink");
  const records = textRecords(input);
  expect(records.matchups[0].lineups[0].picks[0]).toEqual([
    { name: "未识别式神", buildId: fast },
    { name: "未识别式神", buildId: slow },
    { name: "保留原名" },
    { name: "鬼吞", buildId: "source_2:6" },
  ]);
  expect(
    records.configs.map(({ id, members }) => [id, members.length]),
  ).toEqual([
    [input.keys.builds[0], 5],
    [input.keys.builds[5], 1],
  ]);
  const saved = JSON.parse(JSON.stringify(document(records)));
  expect(textProject(saved)).toEqual(input);
  expect(saved).not.toHaveProperty("draft");
  expect(saved).not.toHaveProperty("keys");
});

it("给展开的旧变阵沿用原标识并保留未定位的文字说明", () => {
  const draft = parseGuideDraft({
    matchups: [
      {
        base: [{ picks: [["鬼吞"]], onmyoji: ["神乐"] }],
        changes: [
          { when: "保留鬼火" },
          { when: "抢速", pickOverrides: { 2: ["阎魔"] } },
          { when: "敌方慢", unplaced: ["孔雀"] },
        ],
      },
    ],
  });
  const input = createGuideProject(draft, "builtin-ink");
  const normalized = document(textRecords(input));
  const restored = textProject(normalized);
  expect(restored.keys.matchups[0]).toEqual({
    id: input.keys.matchups[0].id,
    base: [input.keys.matchups[0].base[0], input.keys.matchups[0].changes[1]],
    changes: [],
  });
  expect(restored.draft.matchups[0]).toMatchObject({
    operations: ["保留鬼火", "手位待确认：敌方慢，孔雀"],
    base: [
      draft.matchups[0].base[0],
      {
        label: "抢速",
        picks: [["鬼吞"], ["阎魔"], [], [], []],
        onmyoji: ["神乐"],
      },
    ],
  });
  expect(textRecords(restored)).toEqual(textRecords(input));
});

it("混合攻略的文字编辑视图保留共同的对局条件和说明", () => {
  const input = createGuideProject(
    parseGuideDraft({
      matchups: [
        {
          condition: "先手",
          operations: ["保留鬼火"],
          base: [{ picks: [["式神原名"]] }],
        },
      ],
    }),
    "builtin-ink",
  );
  const normalized = document(textRecords(input));
  normalized.matchups[0].lineups.unshift({
    id: "game-lineup",
    picks: [[{ id: 301 }]],
    onmyoji: [],
    game: { slotCount: 6 },
  });
  normalized.configs.push({
    id: "game-config",
    members: [{ key: "game-build", slot: 1, id: 301 }],
    game: { slotCount: 6 },
  });
  expect(textProject(normalized)).toEqual(input);
  delete normalized.importInfo;
  expect(() => textProject(normalized)).toThrow("文字攻略条目或标识无效");
});

it("同时删除和改名时沿用编辑器选择的对局及配装标识", () => {
  const input = createGuideProject(
    parseGuideDraft({
      matchups: [
        { condition: "删除" },
        { condition: "原名称", base: [{ picks: [["鬼吞"]] }] },
      ],
      builds: [{ hero: "删除" }, { hero: "原配装" }],
    }),
    "builtin-ink",
  );
  const edited = createGuideProject(
    {
      ...input.draft,
      matchups: [{ ...input.draft.matchups[1], condition: "新名称" }],
      builds: [{ ...input.draft.builds[1], hero: "新配装" }],
    },
    input.theme,
    input,
    { matchups: [input.keys.matchups[1].id], builds: [input.keys.builds[1]] },
  );
  expect(edited.keys.matchups).toEqual(input.keys.matchups.slice(1));
  expect(edited.keys.builds).toEqual(input.keys.builds.slice(1));
});

it("恢复展开后超过单份 AI 草稿容量的旧工作区", () => {
  const inherited = Array.from({ length: 5 }, () =>
    Array.from({ length: 12 }, (_, i) => String(i % 10).repeat(60)),
  );
  const draft = parseGuideDraft({
    matchups: [
      {
        base: [{ picks: inherited }],
        operations: Array.from({ length: 110 }, (_, i) => "第 " + i + " 条"),
        changes: [
          ...Array.from({ length: 20 }, (_, i) => ({
            when: "新增阵容 " + i,
            pickOverrides: { 5: ["候选" + i] },
          })),
          { when: "新增操作" },
        ],
      },
    ],
  });
  const input = createGuideProject(draft, "builtin-ink");
  const restored = textProject(document(textRecords(input)));
  expect(restored.draft.matchups[0].base).toHaveLength(21);
  expect(restored.draft.matchups[0].operations).toHaveLength(111);
  expect(() => parseGuideDraft(restored.draft)).toThrow(/60000 字符/);
  const edited = { ...restored.draft, title: "保留展开记录" };
  expect(createGuideProject(edited, restored.theme, restored).draft).toEqual(
    edited,
  );
});
