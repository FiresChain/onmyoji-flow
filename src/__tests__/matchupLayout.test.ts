import { beforeAll, expect, it, vi } from "vitest";
import { loadAssetCatalog } from "@/configs/assetCatalog";
import { buildDojoGraph } from "@/utils/dojoGraph";
import { mergeDojoGraph } from "@/utils/dojoMerge";
import { gameMatchupLayoutId, projectFromGuide } from "@/utils/dojoProject";
import { parseGuideDraft } from "@/utils/guideLab/draft";
import { createGuideProject } from "@/utils/guideLab/guideProject";
import {
  restoreTeamOutput,
  teamOutputFor,
  workspaceProject,
} from "@/utils/guideDocument";
import {
  newDojoEntry,
  replaceTeamEntryMember,
  type TeamEntrySource,
} from "@/utils/teamEntryEdit";
import type { DojoProject, MatchupLayout } from "@/types/dojo";

beforeAll(async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        schemaVersion: 1,
        catalogVersion: "matchup-layout-test",
        libraries: {
          shikigami: [
            {
              id: "341",
              names: { zh: "鬼王酒吞童子" },
              avatar: "https://test.invalid/341.png",
            },
            {
              id: "389",
              names: { zh: "须佐之男" },
              avatar: "https://test.invalid/389.png",
            },
            {
              id: "372",
              names: { zh: "不见岳" },
              avatar: "https://test.invalid/372.png",
            },
          ],
          onmyoji: [
            {
              id: "10",
              names: { zh: "晴明" },
              avatar: "https://test.invalid/10.png",
            },
          ],
          onmyojiSkill: [],
          yuhun: [],
          hunling: [],
        },
      }),
    }),
  );
  try {
    await loadAssetCatalog();
  } finally {
    vi.unstubAllGlobals();
  }
});

const project = () => {
  const fast = "00000000-0000-4000-8000-000000000001";
  const slow = "00000000-0000-4000-8000-000000000002";
  const draft = parseGuideDraft({
    title: "思祸",
    matchups: [
      {
        condition: "内战",
        base: [
          {
            label: "一号阵容",
            picks: [["鬼吞", "鬼吞", "须佐之男", "不见岳"]],
            buildRefs: { 1: [fast, slow, null, null] },
            onmyoji: ["晴明"],
          },
          { label: "二号阵容", picks: [["须佐之男"]] },
        ],
        operations: [
          "先标记重点式神，再根据速度排序补上控制。",
          "如果无法抢到先手，下回合保留驱散。",
        ],
      },
      {
        condition: "拉锯",
        base: [{ picks: [["鬼吞"]] }],
        operations: ["第一轮留技能。"],
      },
    ],
    builds: [
      { hero: "鬼吞", buildId: fast, sets: "火灵" },
      { hero: "鬼吞", buildId: slow, sets: "散件" },
    ],
  });
  return projectFromGuide(createGuideProject(draft, "pvp-si-huo-shi"));
};

it("仅对选中对局应用版式，保留图层并使后续内容顺延", () => {
  const original = project();
  const [first, second] = original.guide!.keys.matchups;
  const target = { entryId: first.id, lineupId: first.base[1] };
  expect(gameMatchupLayoutId(original, target)).toBe(first.id);
  expect(
    gameMatchupLayoutId(original, { ...target, lineupId: second.base[0] }),
  ).toBeUndefined();
  const defaultGraph = buildDojoGraph(original).graph;
  const customized = {
    ...original,
    matchupLayouts: {
      [first.id]: {
        spacing: "wide",
        showNames: true,
        showBadges: false,
        operationFontDelta: 4,
        operationTone: "bamboo",
      } as const,
    },
  };
  const next = buildDojoGraph(customized).graph;
  const nodesFor = (graph: typeof next, id: string, name: string) =>
    graph.nodes.filter(
      (node) =>
        node.properties.meta?.dojoEntryId === id &&
        node.properties.meta.name === name,
    );

  expect(next.nodes.map(({ id }) => id)).toEqual(
    defaultGraph.nodes.map(({ id }) => id),
  );
  const oldNote = nodesFor(defaultGraph, first.id, "打法")[0];
  const newNote = nodesFor(next, first.id, "打法")[0];
  expect(newNote.properties.style.textStyle.fontSize).toBe(
    oldNote.properties.style.textStyle.fontSize + 4,
  );
  expect(newNote.properties.style.height).toBeGreaterThan(
    oldNote.properties.style.height,
  );
  expect(
    nodesFor(next, first.id, "打法底笺")[0].properties.style.fill,
  ).not.toBe(
    nodesFor(defaultGraph, first.id, "打法底笺")[0].properties.style.fill,
  );

  const oldNames = nodesFor(defaultGraph, first.id, "成员姓名").filter(
    ({ properties }) => properties.meta.visible === false,
  );
  const newNames = nodesFor(next, first.id, "成员姓名");
  expect(oldNames.length).toBeGreaterThan(0);
  expect(
    oldNames.every(
      ({ id }) =>
        newNames.find((node) => node.id === id)?.properties.meta.visible ===
        true,
    ),
  ).toBe(true);
  const badges = nodesFor(next, first.id, "配装标记底色");
  expect(badges.length).toBe(2);
  expect(
    badges.every(({ properties }) => properties.meta.visible === false),
  ).toBe(true);

  const oldSecondNote = nodesFor(defaultGraph, second.id, "打法")[0];
  const nextSecondNote = nodesFor(next, second.id, "打法")[0];
  expect(nextSecondNote.properties).toEqual(oldSecondNote.properties);
  expect(nextSecondNote.y).toBeGreaterThan(oldSecondNote.y);

  const live = JSON.parse(JSON.stringify(defaultGraph)) as typeof next;
  const edited = nodesFor(live, first.id, "打法")[0];
  edited.x += 11;
  edited.properties.style.textStyle.color = "#123456";
  const mergedNote = nodesFor(
    mergeDojoGraph(defaultGraph, live, next),
    first.id,
    "打法",
  )[0];
  expect(mergedNote.x).toBe(newNote.x + 11);
  expect(mergedNote.properties.style.textStyle).toMatchObject({
    color: "#123456",
    fontSize: newNote.properties.style.textStyle.fontSize,
  });
});

it("码内同组共用配置，分页往返保留有效设置并丢弃无效键和默认值", () => {
  const source = project();
  const [first] = source.guide!.keys.matchups;
  const group = "shared-matchup";
  const codes = ["battle-1", "battle-2"].map((id) => {
    const entry = { ...newDojoEntry("battle", id), id, matchupId: group };
    replaceTeamEntryMember(entry.source as TeamEntrySource, 1, 389);
    return entry;
  });
  const baseline: DojoProject = { ...source, entries: codes };
  expect(
    gameMatchupLayoutId(baseline, {
      entryId: codes[0].id,
      lineupId: codes[1].id,
    }),
  ).toBe(group);
  expect(
    gameMatchupLayoutId(baseline, {
      entryId: codes[0].id,
      lineupId: first.base[0],
    }),
  ).toBeUndefined();

  const checked = {
    ...baseline,
    matchupLayouts: {
      [group]: {
        spacing: "tight",
        showNames: false,
        operationFontDelta: 99,
        operationTone: "blue",
        noise: "ignored",
      },
      [first.id]: { operationFontDelta: 0, operationTone: "constructor" },
      "无效 ID": { showNames: true },
    } as Record<string, MatchupLayout>,
    dojoLayout: "pages" as const,
  };
  const reopened = workspaceProject(
    restoreTeamOutput(JSON.parse(JSON.stringify(teamOutputFor(checked))))!,
  );
  expect(reopened.matchupLayouts).toEqual({
    [group]: { spacing: "tight", showNames: false, operationTone: "blue" },
  });
  expect(
    gameMatchupLayoutId(reopened, { entryId: codes[1].id }),
  ).toBeUndefined();
  expect(buildDojoGraph(reopened).graph).toEqual(
    buildDojoGraph({ ...reopened, matchupLayouts: undefined }).graph,
  );

  const restoredLong = { ...reopened, dojoLayout: "long" as const };
  expect(gameMatchupLayoutId(restoredLong, { entryId: codes[1].id })).toBe(
    group,
  );
  expect(teamOutputFor(baseline)).not.toHaveProperty("matchupLayouts");
});
