import { afterEach, expect, it, vi } from "vitest";
import { loadAssetCatalog } from "@/configs/assetCatalog";
import { createBuiltinTeamTemplates } from "@/configs/teamTemplates";
import {
  projectTeamCodeFormation,
  resolveTeamCodeFormation,
} from "@/utils/teamCodeProjection";
import { fetchTeamCodeImportSource } from "@/utils/teamCodeService";
import { adaptTeamCodeDocument } from "@/utils/teamTemplateImport";
import { instantiateTeamTemplate } from "@/utils/teamTemplate";

afterEach(() => vi.unstubAllGlobals());

it("projects repeated shikigami assets and enabled constraints by decoded slot", async () => {
  const catalog = {
    schemaVersion: 1,
    catalogVersion: "1.0.3",
    generatedAt: "2026-09-23T00:00:00Z",
    libraries: {
      shikigami: [
        {
          id: "410",
          names: { zh: "招福达摩" },
          avatar: "/assets/Shikigami/material/410.png",
          rarity: "素材",
        },
      ],
      onmyoji: [
        {
          id: "10",
          names: { zh: "晴明" },
          avatar: "/assets/Onmyoji/hero_10_10.png",
        },
      ],
      onmyojiSkill: [
        {
          id: "10:1008",
          onmyojiId: "10",
          skillId: "1008",
          names: { zh: "言灵·星" },
          avatar: "/assets/OnmyojiSkill/1008.png",
        },
      ],
      yuhun: [
        {
          id: "300000",
          names: { zh: "散件" },
          avatar: "/assets/Yuhun/300000.png",
        },
        {
          id: "300048",
          names: { zh: "海月火玉" },
          avatar: "/assets/Yuhun/300048.png",
        },
        {
          id: "300030",
          names: { zh: "破势" },
          avatar: "/assets/Yuhun/300030.png",
        },
      ],
      hunling: [],
    },
  };
  const blank = (index: number) => ({
    index,
    kind: "shikigami",
    occupied: false,
    id: null,
    skills: [],
    yuhunSetGroups: [],
    twoPieceEffectIds: [],
  });
  const decoded = {
    slotCount: 6,
    teamName: "达摩阵容",
    formation: {
      version: 1,
      teamDescription: "双招福达摩",
      members: [
        {
          index: 0,
          kind: "onmyoji",
          occupied: true,
          id: 10,
          skills: [{ id: 8, level: 5 }],
          yuhunSetGroups: [],
          twoPieceEffectIds: [],
        },
        ...[1, 2, 3].map((index) => ({
          index,
          kind: "shikigami",
          occupied: true,
          id: 410,
          skills: [],
          yuhunSetGroups: [[48, 30]],
          twoPieceEffectIds: [0],
        })),
        blank(4),
        blank(5),
      ],
    },
    entities: [1, 2, 3].map((index) => ({
      index,
      kind: "shikigami",
      shikigamiId: 410,
      occupied: true,
      yuhunConfigEnabled: index !== 2,
    })),
    editableTargets: [2, 1].map((entityIndex) => ({
      entityIndex,
      shikigamiId: 410,
      yuhunConfigEnabled: entityIndex === 1,
      metricId: entityIndex === 1 ? 1 : 2,
      targetScore: 28000,
      extraAttributes: {
        attackPercent: 0.193,
        attack: 892.8,
        crit: 0.2,
        critDamage: 2.355,
      },
      mainStats: {
        2: ["speed"],
        4: [
          "attackPercent",
          "defensePercent",
          "hpPercent",
          "effectHit",
          "effectResist",
        ],
        6: ["crit", "critDamage"],
      },
      ranges: [
        { stat: "speed", min: 210, max: 274, percentage: false },
        { stat: "crit", min: 100, max: 213, percentage: true },
        { stat: "attack", min: 8500, max: 9000, percentage: false },
        { stat: "effectHit", min: 30, max: 20, percentage: true },
      ],
      highestStat: "attack",
    })),
  };
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce({ ok: true, json: async () => catalog })
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({ ok: true, data: decoded }),
    });
  vi.stubGlobal("fetch", fetchMock);

  await loadAssetCatalog("https://assets.example/assets/catalog.json");
  const response = await fetchTeamCodeImportSource("#TA#CODE", {
    serviceUrl: "https://api.example/decode",
  });
  expect(response).toEqual(decoded);
  const adapted = adaptTeamCodeDocument(response, "#TA#CODE");
  const template = createBuiltinTeamTemplates().find(
    ({ id }) => id === "builtin-moon",
  )!;
  const { graph } = instantiateTeamTemplate(template, adapted.data);
  const shikigami = graph.nodes.filter(
    (node) =>
      node.type === "assetSelector" &&
      node.properties.assetLibrary === "shikigami" &&
      node.properties.meta?.visible !== false,
  );

  expect(shikigami).toHaveLength(3);
  expect(shikigami.map((node) => node.properties.templateBinding)).toEqual(
    [1, 2, 3].map((slot) => ({ kind: "asset", role: "main", index: 0, slot })),
  );
  expect(shikigami.map((node) => node.properties.selectedAsset?.name)).toEqual([
    "招福达摩",
    "招福达摩",
    "招福达摩",
  ]);
  expect(
    shikigami.map((node) => node.properties.selectedAsset?.avatar),
  ).toEqual([
    "/assets/Shikigami/material/410.png",
    "/assets/Shikigami/material/410.png",
    "/assets/Shikigami/material/410.png",
  ]);
  expect(adapted.data.members[0].skill[0].name).toBe("言灵·星 Lv5");
  expect(adapted.data.members[1].yuhun[0].name).toBe(
    "任选套装（海月火玉 / 破势）",
  );
  expect(adapted.data.members[0].fields).toEqual({ skills: "言灵·星 Lv5" });
  expect(adapted.data.members[1].fields).toEqual({
    sets: "海月火玉/破势\n攻击加成两件套",
    mainStats: "速X暴/爆伤",
    metric: "伤害输出 ≥28000",
    bonus:
      "计算加成　攻击加成 +19.3%、固定攻击 +892.8、暴击 +20%、暴击伤害 +235.5%",
    speed: "速度 210–274",
    ranges: "暴击 100–213%\n攻击 8500–9000",
    highestStat: "攻击最高",
  });
  expect(adapted.data.members[2].fields).toBeUndefined();
  expect(adapted.data.members[2].yuhun[0].name).toBe(
    "任选套装（海月火玉 / 破势）",
  );
  expect(adapted.data.members[3].fields).toEqual({
    sets: "海月火玉/破势\n攻击加成两件套",
  });
  expect(adapted.data.members[4].fields).toBeUndefined();
});

it("projects verified suit counts only for the matching slot, hero and concrete suit", () => {
  const groupsBySlot = [
    [],
    [[86], [70]],
    [[86, 48]],
    [[86]],
    [[86]],
    [[86]],
    [[86], [86, 48]],
  ];
  const decoded = {
    slotCount: groupsBySlot.length,
    teamName: "阵容",
    formation: {
      version: 1,
      teamDescription: "",
      members: groupsBySlot.map((yuhunSetGroups, index) => ({
        index,
        kind: index ? "shikigami" : "onmyoji",
        occupied: true,
        id: index ? 410 : 10,
        skills: [],
        yuhunSetGroups,
        twoPieceEffectIds: index ? [0] : [],
      })),
    },
    entities: groupsBySlot.slice(1).map((_, offset) => ({
      index: offset + 1,
      kind: "shikigami",
      shikigamiId: 410,
      occupied: true,
      yuhunConfigEnabled: offset !== 3,
    })),
    editableTargets: [6, 2, 1, 3, 4, 5].map((entityIndex) => ({
      entityIndex,
      shikigamiId: entityIndex === 3 ? 411 : 410,
      yuhunConfigEnabled: true,
      metricId: 1,
      targetScore: null,
      highestStat: null,
      suitRequirements: [
        { suitId: 300070, name: "鬼灵歌伎", count: 2 },
        { suitId: 300086, name: "隐念", count: entityIndex === 5 ? 3 : 4 },
        { suitId: 300048, name: "隐念", count: 4 },
        { effectId: 0, name: "攻击加成", count: 2 },
      ],
    })),
  };
  const { members } = resolveTeamCodeFormation(decoded);
  expect(members.map((member) => member.suitCounts)).toEqual([
    undefined,
    { "yuhun:300086": 4, "yuhun:300070": 2 },
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
  ]);
  expect(JSON.stringify(projectTeamCodeFormation(decoded))).not.toContain(
    "suitCounts",
  );
});
