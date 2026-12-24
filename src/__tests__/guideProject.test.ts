import { describe, expect, it, vi } from "vitest";
import { validateRootDocumentV1, type GraphDocument } from "@/ts/schema";
import { mergeDojoGraph } from "@/utils/dojoMerge";
import { appendGuideDraft } from "@/utils/guideLab/appendGuide";
import { emptyDojo, emptyRegular } from "@/utils/dojoProject";
import { restoreTeamOutput, teamOutputFor } from "@/utils/guideDocument";
import { defaultPvpTheme } from "@/configs/pvpThemes";
import { DEFAULT_TEAM_TEMPLATE_ID } from "@/configs/teamTemplates";
import type { GuideDraft } from "@/utils/guideLab/draft";
import {
  buildGuideProjectGraph,
  createGuideProject,
  guideEntries,
  restoreGuideProject,
  reorderGuideEntry,
} from "@/utils/guideLab/guideProject";
import { graphAsRoot } from "@/utils/teamTemplate";

vi.mock("@/configs/assetCatalog", () => ({
  isAssetCatalogLoaded: () => true,
  getAssetDataSource: (library: string) =>
    library === "shikigami"
      ? [
          {
            id: "341",
            avatar: "/assets/Shikigami/341.png",
            name: "鬼王酒吞童子",
          },
        ]
      : [{ id: "11", avatar: "/assets/Onmyoji/hero_11_11.png", name: "神乐" }],
}));

function draft(): GuideDraft {
  return {
    title: "翻牌攻略",
    matchups: [
      {
        condition: "协战",
        base: [
          {
            label: "快攻",
            picks: [["鬼吞"], ["式神甲", "式神乙"], [], [], []],
            onmyoji: [],
          },
        ],
        changes: [
          { when: "敌方速度快", pickOverrides: { "4": ["阎魔"] } },
          { when: "敌方速度慢", pickOverrides: { "4": ["孔雀"] } },
        ],
        operations: ["保持火量。"],
      },
      { condition: "肉队", base: [], changes: [], operations: ["再开大。"] },
    ],
    builds: [
      {
        hero: "鬼吞",
        sets: "招财猫",
        main246: [null, null, null],
        twoPiece: null,
        metric: null,
        requirements: [],
        notes: [],
      },
    ],
    onmyoji: [{ name: "神乐", skills: ["疾风"], when: "续回合" }],
    unresolved: ["确认手位"],
  };
}

function nodeWithText(graph: GraphDocument, value: string) {
  const node = graph.nodes.find(
    ({ properties }) => properties.text?.content === value,
  );
  if (!node) throw new Error(`未生成文本 ${value}`);
  return node;
}

describe("工作区文字攻略", () => {
  it("缺少旧主题的攻略继续使用历史题图，常规画布拒绝 PVP 主题", () => {
    const guide = createGuideProject(draft(), defaultPvpTheme);
    expect(guide.theme).toBe(defaultPvpTheme);
    expect(restoreGuideProject({ ...guide, theme: undefined })?.theme).toBe(
      "builtin-sakura",
    );
    expect(
      restoreTeamOutput({ ...emptyDojo(), theme: undefined }),
    ).toMatchObject({
      layout: "dojo",
      theme: "builtin-sakura",
    });

    for (const layout of ["cover", "portrait"] as const) {
      const regular = { ...emptyRegular(), layout, theme: defaultPvpTheme };
      for (const output of [
        teamOutputFor(regular),
        restoreTeamOutput(regular),
      ]) {
        expect(output).toMatchObject({
          layout,
          theme: DEFAULT_TEAM_TEMPLATE_ID,
        });
      }
    }
  });

  it("恢复白名单内的草稿和标识，并生成等同的可定位长图", () => {
    const project = createGuideProject(
      Object.assign(draft(), { original: "原文", apiKey: "令牌" }),
      "builtin-ink",
    );
    const restored = restoreGuideProject({
      ...JSON.parse(JSON.stringify(project)),
      original: "原文",
      apiKey: "令牌",
    });
    expect(restored).toEqual(project);
    expect(JSON.stringify(restored)).not.toMatch(/original|apiKey|令牌|原文/);
    expect(restoreGuideProject({ ...project, version: 2 })).toBeUndefined();
    expect(
      restoreGuideProject({
        ...project,
        keys: { ...project.keys, builds: [project.keys.matchups[0].id] },
      }),
    ).toBeUndefined();
    const graph = buildGuideProjectGraph(project);
    expect(buildGuideProjectGraph(restored!)).toEqual(graph);
    expect(validateRootDocumentV1(graphAsRoot(graph)).valid).toBe(true);
    expect(graph.nodes[0].id).toMatch(/^linkedPaper_long_/);
    expect(new Set(graph.nodes.map(({ id }) => id)).size).toBe(
      graph.nodes.length,
    );

    const entries = guideEntries(project);
    expect(entries.map(({ focusItem }) => focusItem)).toEqual([
      { kind: "matchup", index: 0 },
      { kind: "matchup", index: 1 },
      { kind: "build", index: 0 },
      { kind: "onmyoji", index: 0 },
    ]);
    for (const { id } of entries) {
      const layers = graph.nodes.filter(
        ({ properties }) => properties.meta?.dojoEntryId === id,
      );
      expect(layers.length).toBeGreaterThan(0);
      expect(
        layers.every(({ properties }) => !properties.meta?.dojoShared),
      ).toBe(true);
    }
    const firstBattle = graph.nodes.filter(
      ({ properties }) => properties.meta?.dojoEntryId === entries[0].id,
    );
    expect(new Set(firstBattle.map(({ type }) => type))).toEqual(
      new Set(["textNode", "vectorNode", "assetSelector"]),
    );
    expect(nodeWithText(graph, "御魂配置").properties.meta?.dojoShared).toBe(
      true,
    );
    expect(nodeWithText(graph, "阴阳师技能").properties.meta?.dojoShared).toBe(
      true,
    );
  });

  it("增删和重排对局时保留其他条目及手工图层样式", () => {
    const project = createGuideProject(draft(), "builtin-ink");
    const previous = buildGuideProjectGraph(project);
    const live = structuredClone(previous);
    const copy = nodeWithText(live, "vs 肉队");
    copy.x! += 18;
    copy.properties.style.textStyle!.color = "#ff00aa";
    const nextDraft = draft();
    nextDraft.matchups.unshift({
      condition: "先手",
      base: [],
      changes: [],
      operations: [],
    });
    nextDraft.matchups.splice(1, 1);
    nextDraft.matchups.reverse();
    nextDraft.builds[0].sets = "共潜";
    const next = createGuideProject(nextDraft, "builtin-moon", project);
    expect(guideEntries(next).map(({ id }) => id)).toEqual([
      project.keys.matchups[1].id,
      expect.not.stringMatching(project.keys.matchups[0].id),
      project.keys.builds[0],
      project.keys.onmyoji[0],
    ]);
    const proposal = buildGuideProjectGraph(next);
    const result = mergeDojoGraph(previous, live, proposal);
    const planned = nodeWithText(proposal, "vs 肉队");
    const kept = nodeWithText(result, "vs 肉队");
    expect(kept.id).toBe(copy.id);
    expect(kept.x).toBe(planned.x! + 18);
    expect(kept.properties.style.textStyle!.color).toBe("#ff00aa");
    expect(nodeWithText(result, "共潜").properties.meta?.dojoEntryId).toBe(
      project.keys.builds[0],
    );
    expect(
      result.nodes.some(
        ({ properties }) =>
          properties.meta?.dojoEntryId === project.keys.matchups[0].id,
      ),
    ).toBe(false);
  });

  it("重开并编辑重排同名配置时保留绑定和画布条目标识", () => {
    const fast = "00000000-0000-4000-8000-000000000001";
    const slow = "00000000-0000-4000-8000-000000000002";
    const initial = draft();
    initial.builds[0].buildId = fast;
    initial.builds.push({ ...initial.builds[0], buildId: slow, sets: "火灵" });
    initial.matchups[0].base[0].buildRefs = { 1: [slow] };
    const project = createGuideProject(initial, "builtin-ink");
    const restored = restoreGuideProject(JSON.parse(JSON.stringify(project)))!;
    expect(restored).toEqual(project);

    const edited = structuredClone(restored.draft);
    edited.builds[0].sets = "油赤子";
    edited.builds[1].sets = "共潜";
    edited.builds.reverse();
    const next = createGuideProject(edited, project.theme, restored);
    expect(next.keys.builds).toEqual([...project.keys.builds].reverse());
    expect(next.draft.matchups[0].base[0].buildRefs).toEqual({ 1: [slow] });
    expect(
      nodeWithText(buildGuideProjectGraph(next), "一手 鬼吞（共潜）"),
    ).toBeDefined();

    edited.builds.shift();
    expect(() => createGuideProject(edited, project.theme, next)).toThrow(
      "御魂配置不存在",
    );
    expect(restoreGuideProject({ ...next, draft: edited })).toBeUndefined();
  });

  it("删除前置候选和变阵后保留其余图层身份", () => {
    const project = createGuideProject(draft(), "builtin-ink");
    const previous = buildGuideProjectGraph(project);
    const live = structuredClone(previous);
    const before = nodeWithText(live, "式神乙");
    before.x! += 12;
    const change = nodeWithText(live, "敌方速度慢 → 四手 孔雀");
    change.properties.style.textStyle!.color = "#ff00aa";
    const updated = draft();
    updated.matchups[0].condition = "常规协战";
    updated.matchups[0].base[0].picks[1].shift();
    updated.matchups[0].changes.shift();
    const next = createGuideProject(updated, project.theme, project);
    const proposal = buildGuideProjectGraph(next);
    const result = mergeDojoGraph(previous, live, proposal);
    const kept = nodeWithText(result, "式神乙");
    expect(kept.id).toBe(before.id);
    expect(kept.x).toBe(nodeWithText(proposal, "式神乙").x! + 12);
    expect(
      nodeWithText(result, "敌方速度慢 → 四手 孔雀").properties.style.textStyle!
        .color,
    ).toBe("#ff00aa");
    expect(
      nodeWithText(result, "vs 常规协战").properties.meta?.dojoEntryId,
    ).toBe(project.keys.matchups[0].id);
  });
});

it("追加和恢复时按阴阳师全名合并配置，保留首项 ID 和独有技能", () => {
  const input = draft();
  input.onmyoji = [{ name: "道长", skills: ["破阵奏曲"], when: "旧说明" }];
  const first = createGuideProject(input, "builtin-ink");
  const additional = draft();
  additional.onmyoji = [
    { name: "藤原道长", skills: ["破阵奏曲", "神鸟惊弦"], when: "" },
  ];
  const combined = appendGuideDraft(
    { ...emptyDojo(), guide: first },
    additional,
  );
  expect(combined.guide?.draft.onmyoji).toEqual([
    { name: "道长", skills: ["破阵奏曲", "神鸟惊弦"], when: "旧说明" },
  ]);
  expect(combined.guide?.keys.onmyoji).toEqual(first.keys.onmyoji);
  const legacy = JSON.parse(JSON.stringify(first));
  legacy.draft.onmyoji.push(...additional.onmyoji, {
    name: "晴明",
    skills: ["星"],
    when: "",
  });
  const last = crypto.randomUUID();
  legacy.keys.onmyoji.push(crypto.randomUUID(), last);
  const restored = restoreGuideProject(legacy);
  expect(restored?.keys.onmyoji).toEqual([...first.keys.onmyoji, last]);
  expect(restored?.draft.onmyoji[0].skills).toEqual(["破阵奏曲", "神鸟惊弦"]);
});

it("配置组整体移动保持成员相对次序和绑定标识，包括不足五位的末组", () => {
  const seed = draft();
  seed.builds = Array.from({ length: 12 }, (_, index) => ({
    ...seed.builds[0],
    hero: "式神" + index,
  }));
  const original = createGuideProject(seed, "builtin-ink");
  const keys = original.keys.builds;
  const next = reorderGuideEntry(original, keys[0], keys[10], "after", true)!;
  expect(next.keys.builds).toEqual([...keys.slice(5), ...keys.slice(0, 5)]);
  expect(next.draft.builds.map((b) => b.hero)).toEqual(
    [5, 6, 7, 8, 9, 10, 11, 0, 1, 2, 3, 4].map((i) => "式神" + i),
  );
  const toFront = reorderGuideEntry(
    original,
    keys[10],
    keys[0],
    "before",
    true,
  )!;
  expect(toFront.keys.builds).toEqual([
    ...keys.slice(10),
    ...keys.slice(0, 10),
  ]);
  expect(original.draft.builds[0].hero).toBe("式神0");
});
