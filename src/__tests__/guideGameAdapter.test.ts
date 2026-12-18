import { expect, it, vi } from "vitest";
import type { DojoEntry } from "@/types/dojo";
import { dojoEntry } from "@/utils/dojoProject";
import { gameConfig, gameEntry, gameLineup } from "@/utils/guideGameAdapter";
import type { TeamEntrySource } from "@/utils/teamEntryEdit";

vi.mock("@/configs/assetCatalog", () => ({ getAssetDataSource: () => [] }));

function example(role: DojoEntry["role"]): DojoEntry {
  const members = Array.from({ length: 7 }, (_, index) => ({
    index,
    kind: index === 0 ? ("onmyoji" as const) : ("shikigami" as const),
    occupied: [0, 1, 3, 6].includes(index),
    id: [10, 389, null, 389, null, null, 372][index],
    skills: index === 0 ? [{ id: 1008, level: 5 }] : [],
    yuhunSetGroups: index === 3 ? [[47, 48], [300030]] : [],
    twoPieceEffectIds: index === 3 ? [0, 6] : [],
  }));
  const source: TeamEntrySource = {
    slotCount: 7,
    teamName: "原队名",
    formation: { version: 1, teamDescription: "原说明\u0016", members },
    entities: [0, 3, 1, 6].map((index) => ({
      index,
      kind: members[index].kind,
      occupied: true,
      shikigamiId: index ? members[index].id : null,
      yuhunConfigEnabled: index ? index !== 1 : null,
    })),
    editableTargets: [1, 6, 3].map((entityIndex) => ({
      entityIndex,
      shikigamiId: members[entityIndex].id!,
      yuhunConfigEnabled: entityIndex !== 1,
      metricId: 7,
      targetScore: 173.42,
      suitRequirements: [{ suitId: 300047, count: 4, name: "狂骨" }],
      mainStats: { 2: ["speed"], 6: ["crit"] },
      ranges: [{ stat: "speed", min: 173.25, max: 181.75, percentage: false }],
      highestStat: null,
      extraAttributes: { attackPercent: 0.15 },
      sixStarOnly: true,
      maxLevelOnly: false,
      scope: "unequipped",
      excludeOccupied: true,
    })),
  };
  return {
    ...dojoEntry({
      role,
      source,
      title: "自定义标题",
      filename: "导入.png",
      scene: "有先手",
      operation: "",
      speed: "须佐 173.25",
      matchupId: "shared",
      buildRefs: { 3: { entryId: "config", slot: 2 } },
      alternatives: {
        0: [{ id: 11, skills: [{ id: 1108, level: 4 }] }],
        3: [{ id: 389 }, { id: 372, buildRef: { entryId: "config", slot: 6 } }],
      },
    }),
    id: `entry-${role}`,
    qrModules: 41,
    fingerprint: "a".repeat(64),
  };
}

it("将游戏码翻牌统一为按手排序的候选，保留技能、配装引用和对局文案", () => {
  const entry = example("battle");
  const matchup = {
    id: "shared",
    condition: "有先手",
    operations: ["通用操作"],
    lineups: [],
  };
  const lineup = gameLineup(entry, matchup);
  expect(lineup).toMatchObject({
    id: entry.id,
    label: entry.title,
    picks: [
      [{ id: 389, build: { id: "entry-battle:1", yuhunConfigEnabled: false } }],
      [],
      [
        {
          id: 389,
          buildId: "config:2",
          yuhunSetGroups: [[47, 48], [300030]],
        },
        { id: 389 },
        { id: 372, buildId: "config:6" },
      ],
      [],
      [],
      [{ id: 372 }],
    ],
    onmyoji: [
      { id: 10, skills: [{ id: 1008, level: 5 }] },
      { id: 11, skills: [{ id: 1108, level: 4 }] },
    ],
    game: {
      operation: "",
      matchupId: "shared",
      targets: [],
      targetOrder: [1, 6, 3],
    },
  });
  expect(lineup.game).not.toHaveProperty("scene");
  expect(JSON.parse(JSON.stringify(lineup))).not.toHaveProperty("game.source");
  expect(gameEntry(JSON.parse(JSON.stringify(lineup)), matchup)).toEqual(entry);

  delete entry.operation;
  delete entry.scene;
  const withoutText = gameLineup(entry, matchup);
  expect(withoutText.game).toMatchObject({ scene: null, operation: null });
  expect(gameEntry(withoutText, matchup)).toEqual(entry);
});

it("将启用和停用的游戏配装写入原槽位成员，保留数值精度和目标顺序", () => {
  const entry = example("config");
  const group = gameConfig(entry);
  expect(group.members.map(({ key, slot }) => [key, slot])).toEqual([
    ["entry-config:1", 1],
    ["entry-config:3", 3],
    ["entry-config:6", 6],
  ]);
  expect(group.members[0].build).toMatchObject({
    id: "entry-config:1",
    shikigamiId: 389,
    yuhunConfigEnabled: false,
  });
  expect(group.members[1]).toMatchObject({
    alternatives: [{ id: 389 }, { id: 372, buildId: "config:6" }],
    build: {
      id: "entry-config:3",
      shikigamiId: 389,
      targetScore: 173.42,
      ranges: [{ min: 173.25 }],
      suitChoices: [
        { count: 4, suits: [{ suitId: 300047 }, { suitId: 300048 }] },
      ],
    },
  });
  expect(group.game).toMatchObject({
    targetOrder: [1, 6, 3],
    targets: [],
  });
  expect(group.members[1].build).not.toHaveProperty("entityIndex");
  expect(group.members[1].build).not.toHaveProperty("target");
  expect(gameEntry(JSON.parse(JSON.stringify(group)))).toEqual(entry);
});

it("使用统一配装的套装候选更新对应原槽，保留已有短 ID", () => {
  const group = gameConfig(example("config"));
  const member = group.members[1];
  member.build!.suitChoices![0].suits = [
    { suitId: 300047 },
    { suitId: 300050 },
  ];
  const reopened = gameEntry(JSON.parse(JSON.stringify(group)));
  const source = reopened.source as TeamEntrySource;
  expect(source.formation.members[member.slot].yuhunSetGroups).toEqual([
    [47, 300050],
    [300030],
  ]);
  expect(member.yuhunSetGroups).toEqual([[47, 48], [300030]]);
});

it("无损往返开放区间、稀疏字段、未匹配目标以及相同槽位的重复目标", () => {
  const entry = example("config");
  const source = entry.source as TeamEntrySource;
  const [disabled, others, duplicate] = source.editableTargets!;
  const target = {
    ...disabled,
    metricId: 0,
    yuhunConfigEnabled: null,
    ranges: [
      { stat: "speed", percentage: false, min: "" as const, max: 181.7523 },
      { stat: "futureStat", percentage: true, min: 180.1234, max: "" as const },
      { stat: "crit", percentage: true, min: 151, max: 123 },
    ],
  };
  delete (target as Partial<typeof target>).targetScore;
  delete (target as Partial<typeof target>).highestStat;
  source.entities!.find(({ index }) => index === 1)!.yuhunConfigEnabled = true;
  source.editableTargets = [
    target,
    { ...others, shikigamiId: 99999 },
    duplicate,
    others,
    { ...duplicate, targetScore: null },
  ];

  const group = gameConfig(entry);
  expect(group.members[0].build).toMatchObject({
    metricId: 0,
    yuhunConfigEnabled: null,
    ranges: [
      { stat: "speed", percentage: false, max: 181.7523 },
      { stat: "futureStat", percentage: true, min: 180.1234 },
      { stat: "crit", percentage: true, min: 151, max: 123 },
    ],
  });
  expect(group.members[0].build).not.toHaveProperty("targetScore");
  expect(group.members[0].build).not.toHaveProperty("highestStat");
  expect(group.members[0].build?.ranges?.[0]).not.toHaveProperty("min");
  expect(group.members[0].build?.ranges?.[1]).not.toHaveProperty("max");
  expect(group.members[1].build).toBeUndefined();
  expect(group.game?.targetOrder).toEqual([1, 0, 0, 6, 0]);
  expect(group.game?.targets).toMatchObject([
    { entityIndex: 6, shikigamiId: 99999 },
    { entityIndex: 3, targetScore: 173.42 },
    { entityIndex: 3, targetScore: null },
  ]);
  expect(gameEntry(JSON.parse(JSON.stringify(group)))).toEqual(entry);
});

it("兼容版本 2 的嵌套目标与对象引用", () => {
  const entry = example("config");
  const source = entry.source as TeamEntrySource;
  const [disabled, sixth, third] = source.editableTargets!;
  const legacy = JSON.parse(JSON.stringify(gameConfig(entry)));
  delete legacy.members[0].build;
  legacy.members[1].build = { target: third };
  legacy.members[2].build = { target: sixth };
  delete legacy.members[1].buildId;
  delete legacy.members[1].alternatives[1].buildId;
  legacy.members[1].buildRef = { entryId: "config", slot: 2 };
  legacy.members[1].alternatives[1].buildRef = { entryId: "config", slot: 6 };
  legacy.game.targets = [disabled];
  legacy.game.targetOrder = [0, 6, 3];

  expect(gameEntry(legacy)).toEqual(entry);
  expect(gameConfig(gameEntry(legacy))).toEqual(gameConfig(entry));
});

it("区分旧码缺少完整的目标列表和显式空列表", () => {
  const entry = example("battle");
  const source = entry.source as TeamEntrySource;
  for (const targets of [undefined, []]) {
    if (targets === undefined) delete source.editableTargets;
    else source.editableTargets = targets;
    const lineup = JSON.parse(JSON.stringify(gameLineup(entry)));
    expect(gameEntry(lineup)).toEqual(entry);
  }
});

it("拒绝无效候选和冲突槽位", () => {
  const lineup = gameLineup(example("battle"));
  lineup.picks[0][0].id = -1;
  expect(() => gameEntry(lineup)).toThrow();

  const config = gameConfig(example("config"));
  config.members[1].slot = config.members[0].slot;
  expect(() => gameEntry(config)).toThrow();
});

it("兼容没有资源字段的旧阵容，并过滤源数据的白名单外字段", () => {
  const entry = example("battle");
  const source = entry.source as TeamEntrySource;
  const first = source.formation.members[0];
  const empty = source.formation.members[2];
  delete (first as Partial<typeof first>).yuhunSetGroups;
  delete (empty as Partial<typeof empty>).skills;
  entry.buildRefs![2] = { entryId: "missing-config", slot: 1 };
  const canonical = gameLineup(entry);

  Object.assign(first, { transport: "server-only" });
  Object.assign(source.editableTargets![0], { userMetadata: "server-only" });
  expect(gameLineup(entry)).toEqual(canonical);

  const reopened = gameEntry(JSON.parse(JSON.stringify(canonical)));
  const restored = reopened.source as TeamEntrySource;
  expect(restored.formation.members[0]).not.toHaveProperty("yuhunSetGroups");
  expect(restored.formation.members[2]).not.toHaveProperty("skills");
  expect(reopened.buildRefs).toEqual(entry.buildRefs);
});
