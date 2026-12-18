import { expect, it } from "vitest";
import type { FormationCatalog } from "@/utils/formationBuildRef";
import { draftFromBuild, normalizeTextBuild } from "@/utils/formationText";
import type { GuideDraft } from "@/utils/guideLab/draft";

const suits = new Map([
  [300010, "招财猫"],
  [300019, "火灵"],
]);
const catalog: FormationCatalog = {
  heroId: (name) => (name === "鬼吞" ? 341 : undefined),
  suitName: (id) => suits.get(id),
  suitId: (name) =>
    name === "招财"
      ? 300010
      : [...suits].find(([, label]) => label === name)?.[0],
};
const key = "3f8d1357-5cdb-4f45-b6b3-3997943ab45e";
const externalId = "b47426d1-e901-4fd9-bfdc-1c42e690e874";
const draft = (
  options: Partial<GuideDraft["builds"][number]>,
): GuideDraft["builds"][number] => ({
  hero: "鬼吞",
  sets: "",
  twoPiece: null,
  main246: [null, null, null],
  metric: null,
  requirements: [],
  notes: [],
  ...options,
});

it("resolves explicit boundaries and choices while preserving draft prose", () => {
  const original = draft({
    buildId: externalId,
    sets: "招财",
    twoPiece: "攻2",
    main246: [["速度"], ["抵", "命"], ["生", "暴伤"]],
    metric: "命中",
    requirements: [
      { kind: "relative", value: "比一速慢" },
      { kind: "", value: "总速220+" },
      { kind: "fallback", value: "速度≥215" },
      { kind: "hard", value: "命中：65.5% 到 90.5%" },
      { kind: "hard", value: "指标下限≥70" },
    ],
    notes: ["用于特定对局。"],
  });
  const build = normalizeTextBuild(original, key, catalog);
  expect(build).toMatchObject({
    id: externalId,
    shikigamiId: 341,
    metricId: 2,
    targetScore: 70,
    suitRequirements: [
      { count: 4, suitId: 300010, name: "招财猫" },
      { count: 2, effectId: 0, name: "攻击加成" },
    ],
    mainStats: {
      2: ["speed"],
      4: ["effectResist", "effectHit"],
      6: ["hpPercent", "critDamage"],
    },
    ranges: [
      { stat: "speed", percentage: false, min: 220 },
      { stat: "effectHit", percentage: true, min: 65.5, max: 90.5 },
    ],
  });
  expect(build.ranges[0]).not.toHaveProperty("max");
  expect(
    draftFromBuild(JSON.parse(JSON.stringify(build)), original.hero, key),
  ).toEqual(original);
});

it("retains ambiguous and unsupported conditions as text", () => {
  const original = draft({
    hero: "未收录式神",
    sets: "招财>火灵",
    twoPiece: "火灵或散件",
    main246: [["速", "待确认"], ["暴"], null],
    metric: "速度或命中",
    requirements: [
      { kind: "hard", value: "效果命中≥0.75" },
      { kind: "hard", value: "速度>230" },
      { kind: "hard", value: "御魂速度≥155" },
      { kind: "hard", value: "防御900–800" },
      { kind: "hard", value: "生命≥22000" },
      { kind: "hard", value: "生命≥25000" },
      { kind: "soft", value: "攻击≥8500" },
      { kind: "other", value: "速度230+" },
    ],
  });
  const build = normalizeTextBuild(original, key, catalog);
  expect(build.id).toBe(key);
  expect(build.shikigamiId).toBeNull();
  expect(build.metricId).toBeNull();
  expect(build.suitRequirements).toBeUndefined();
  expect(build.mainStats).toBeUndefined();
  expect(build.ranges).toBeUndefined();
  expect(draftFromBuild(build, original.hero, key)).toEqual(original);
});

it("projects edits from structured values instead of restoring stale wording", () => {
  const original = draft({
    buildId: key,
    sets: "招财",
    twoPiece: "攻2",
    metric: "总速",
    main246: [["速度"], null, null],
    requirements: [
      { kind: "relative", value: "比一速慢" },
      { kind: "hard", value: "总速220+" },
      { kind: "hard", value: "指标下限≥225" },
    ],
  });
  const build = normalizeTextBuild(original, key, catalog);
  build.metricId = 3;
  build.targetScore = 88;
  build.mainStats[2] = ["hpPercent"];
  build.suitRequirements = [{ count: 4, suitId: 300019, name: "火灵" }];
  build.ranges = [
    { stat: "speed", percentage: false, min: 230 },
    { stat: "crit", percentage: true, max: 95 },
  ];
  expect(draftFromBuild(build, original.hero, key)).toEqual(
    draft({
      buildId: key,
      sets: "火灵",
      metric: "效果抵抗",
      main246: [["生"], null, null],
      requirements: [
        { kind: "relative", value: "比一速慢" },
        { kind: "hard", value: "速度 ≥ 230" },
        { kind: "hard", value: "指标下限 ≥ 88" },
        { kind: "hard", value: "暴击 ≤ 95%" },
      ],
    }),
  );
});

it("keeps suit alternatives distinct from required sets", () => {
  const original = draft({
    sets: "招财／火灵",
    main246: [["攻", "攻击"], null, null],
  });
  const build = normalizeTextBuild(original, key, catalog);
  expect(build.suitRequirements).toBeUndefined();
  expect(build.suitChoices).toEqual([
    {
      count: 4,
      suits: [
        { suitId: 300010, name: "招财猫" },
        { suitId: 300019, name: "火灵" },
      ],
    },
  ]);
  expect(build.mainStats).toEqual({ 2: ["attackPercent"] });
  expect(draftFromBuild(build, original.hero, key)).toEqual(original);
  build.suitChoices[0].suits.reverse();
  expect(draftFromBuild(build, original.hero, key).sets).toBe("火灵或招财猫");
});
