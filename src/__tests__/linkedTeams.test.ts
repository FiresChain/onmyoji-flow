import { beforeAll, expect, it, vi } from "vitest";
import { loadAssetCatalog } from "@/configs/assetCatalog";
import type { DecodedTarget } from "@/utils/teamCodeConstraints";
import {
  detectLinkedRole,
  linkTeams,
  type LinkedEntry,
} from "@/utils/linkedTeams";

beforeAll(async () => {
  const item = (id: string, name: string) => ({
    id,
    names: { zh: name },
    avatar: `/${id}.png`,
  });
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        schemaVersion: 1,
        catalogVersion: "linked-teams-test",
        libraries: {
          shikigami: [
            item("372", "因幡辉夜姬"),
            item("389", "须佐之男"),
            item("999", "须佐之男"),
          ],
          onmyoji: [item("10", "晴明")],
          onmyojiSkill: [
            { ...item("10:1008", "言灵·星"), onmyojiId: "10", skillId: "1008" },
          ],
          yuhun: [
            item("300000", "散件"),
            item("300047", "狂骨"),
            item("300048", "荒骷髅"),
          ],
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

type Shikigami = {
  id: number;
  enabled: boolean;
  groups?: number[][];
  effects?: number[];
  target?: Partial<DecodedTarget>;
};

function entry(
  teamName: string,
  slots: (Shikigami | null)[],
  description = "",
): LinkedEntry {
  const configured = slots.flatMap((slot, index) =>
    slot ? [{ ...slot, index: index + 1 }] : [],
  );
  const members = Array.from(
    { length: slots.length === 6 ? 7 : 6 },
    (_, index) => {
      const member = slots[index - 1];
      return {
        index,
        kind: index === 0 ? "onmyoji" : "shikigami",
        occupied: index === 0 || !!member,
        id: index === 0 ? 10 : (member?.id ?? null),
        skills: index === 0 ? [{ id: 8, level: 5 }] : [],
        yuhunSetGroups: member?.groups ?? [],
        twoPieceEffectIds: member?.effects ?? [],
      };
    },
  );
  return {
    code: `test:${teamName}`,
    source: {
      teamName,
      slotCount: members.length,
      formation: { version: 1, members, teamDescription: description },
      entities: configured.map(({ id, enabled, index }) => ({
        index,
        occupied: true,
        kind: "shikigami",
        shikigamiId: id,
        yuhunConfigEnabled: enabled,
      })),
      editableTargets: configured.map(({ id, enabled, index, target }) => ({
        entityIndex: index,
        shikigamiId: id,
        yuhunConfigEnabled: enabled,
        metricId: 7,
        targetScore: null,
        highestStat: null,
        ...target,
      })),
    },
  };
}

const speed = (min: number, max: number) => ({
  stat: "speed",
  min,
  max,
  percentage: false,
});

it("links by decoded ID, keeps battle order and does not copy hidden config from disabled slots", () => {
  const setups = entry("配装码", [
    {
      id: 389,
      enabled: true,
      groups: [[47], [48]],
      target: {
        metricId: 1,
        targetScore: 1200000,
        mainStats: { 2: ["speed"], 4: ["attackPercent"], 6: ["critDamage"] },
        ranges: [
          speed(120, 123),
          { stat: "crit", min: 100, max: 200, percentage: true },
        ],
      },
    },
    { id: 372, enabled: true, target: { ranges: [speed(142, 278)] } },
  ]);
  const battle = entry(
    "出战码",
    [
      { id: 372, enabled: false },
      null,
      { id: 999, enabled: false, groups: [[47]], target: { targetScore: 999 } },
      { id: 389, enabled: false },
    ],
    "按用户填写的操作",
  );
  const original = structuredClone([battle, setups]);
  expect(detectLinkedRole(setups.source)).toBe("config");
  expect(detectLinkedRole(battle.source)).toBe("battle");

  const result = linkTeams([battle, setups]);
  expect(result.configs[0].members.map(({ asset }) => asset.id)).toEqual([
    "389",
    "372",
  ]);
  expect(result.battles[0].members.map(({ asset }) => asset.id)).toEqual([
    "10",
    "372",
    "999",
    "389",
  ]);
  expect(result.battles[0].members[0].skills).toBe("言灵·星 Lv5");
  expect(result.battles[0].members[1]).toMatchObject({
    name: "因幡",
    sets: "散件",
    sourceTitle: "配装码",
    requirements: "速度 ≥142",
  });
  expect(result.battles[0].members[2]).toMatchObject({
    sets: "",
    metric: "",
    requirements: "",
  });
  expect(result.battles[0].members[3]).toMatchObject({
    sets: "狂荒",
    mainStats: "速/攻/暴伤",
    metric: "输出 ≥120w",
    requirements: "满暴\n速度 120–123",
  });
  expect(result.battles[0]).toMatchObject({
    operation: "按用户填写的操作",
    speed: expect.stringMatching(/^建议 /),
  });
  expect(result).toMatchObject({
    matched: 2,
    total: 3,
    warnings: [expect.stringContaining("第 3 位")],
  });
  expect([battle, setups]).toEqual(original);
});

it("accepts identical repeated builds and leaves conflicting builds unlinked", () => {
  const a = entry("配装 A", [{ id: 389, enabled: true, groups: [[47, 48]] }]);
  const b = entry("配装 B", [
    null,
    { id: 389, enabled: true, groups: [[47, 48]] },
  ]);
  const c = entry("配装 C", [{ id: 389, enabled: true, groups: [[47]] }]);
  const battle = entry("出战", [{ id: 389, enabled: false }]);

  const repeated = linkTeams([a, b, battle]);
  expect(repeated).toMatchObject({ matched: 1, total: 1, warnings: [] });
  expect(repeated.battles[0].members[1]).toMatchObject({
    sets: "狂骨/荒骷髅",
    sourceTitle: "配装 A",
  });

  const conflict = linkTeams([a, b, c, battle]);
  expect(conflict).toMatchObject({
    matched: 0,
    total: 1,
    warnings: [expect.stringContaining("配装 C")],
  });
  expect(conflict.battles[0].members[1]).toMatchObject({
    sets: "",
    requirements: "",
  });
});

it("uses the selected configuration entry and slot despite competing builds for the same ID", () => {
  const first = {
    ...entry("同名配置", [
      { id: 389, enabled: true, groups: [[47]] },
      {
        id: 389,
        enabled: true,
        groups: [[48]],
        target: { ranges: [speed(210, 214)] },
      },
    ]),
    id: "first-config",
  };
  const second = {
    ...entry("同名配置", [
      null,
      {
        id: 389,
        enabled: true,
        groups: [[47]],
        target: { ranges: [speed(240, 244)] },
      },
    ]),
    id: "second-config",
  };
  const battle = {
    ...entry("出战", [{ id: 389, enabled: false }]),
    buildRefs: { "1": { entryId: first.id, slot: 2 } },
  };

  const result = linkTeams([second, battle, first]);
  expect(result).toMatchObject({ matched: 1, total: 1, warnings: [] });
  expect(result.battles[0].members[1]).toMatchObject({
    sets: "荒骷髅",
    requirements: "速度 210–214",
    sourceTitle: "同名配置",
  });

  const invalidFirstSources: LinkedEntry[][] = [
    [],
    [{ ...first, role: "battle" }],
    [{ ...first, ...entry("同名配置", [{ id: 389, enabled: true }]) }],
    [
      {
        ...first,
        ...entry("同名配置", [null, { id: 999, enabled: true }]),
      },
    ],
    [
      {
        ...first,
        ...entry("同名配置", [null, { id: 389, enabled: false }]),
        role: "config",
      },
    ],
    [first, first],
  ];
  for (const stale of invalidFirstSources) {
    const invalid = linkTeams([...stale, second, battle]);
    expect(invalid.warnings).toContainEqual(
      expect.stringContaining("指定的配装已失效"),
    );
    const member = invalid.battles[invalid.battles.length - 1]?.members[1];
    expect(member).toMatchObject({
      sets: "",
      requirements: "",
    });
    expect(member?.sourceTitle).toBeUndefined();
  }
});

it("retains locally enabled slots in mixed teams and honors explicit role and notes", () => {
  const donor = entry("配装", [
    { id: 389, enabled: true, groups: [[47]] },
    { id: 372, enabled: true, groups: [[48]], effects: [7] },
  ]);
  const mixed = entry(
    "混合",
    [
      { id: 389, enabled: true, groups: [[48]] },
      { id: 372, enabled: false },
    ],
    "码内说明",
  );
  expect(detectLinkedRole(mixed.source)).toBe("battle");
  const result = linkTeams([
    donor,
    {
      ...mixed,
      title: "展示名",
      scene: "手动场景",
      speed: "手动配速",
      operation: "手动操作",
    },
  ]);
  expect(result).toMatchObject({ matched: 2, total: 2, warnings: [] });
  const [battle] = result.battles;
  expect(battle).toMatchObject({
    title: "展示名",
    scene: "手动场景",
    speed: "手动配速",
    operation: "手动操作",
  });
  expect(battle.members[1]).toMatchObject({ sets: "荒骷髅" });
  expect(battle.members[1].sourceTitle).toBeUndefined();
  expect(battle.members[2]).toMatchObject({
    sets: "荒骷髅",
    twoPiece: "防御加成两件套",
    sourceTitle: "配装",
  });

  const override = linkTeams([
    { ...mixed, role: "config" },
    { ...donor, role: "battle" },
  ]);
  expect(override.configs[0].members.map(({ asset }) => asset.id)).toEqual([
    "389",
  ]);
  expect(override.battles[0].members.map(({ asset }) => asset.id)).toEqual([
    "10",
    "389",
    "372",
  ]);
});

it("does not apply a speed marker or its position-bound range to a different formation", () => {
  const donor = entry("配装", [
    {
      id: 389,
      enabled: true,
      target: { highestStat: "speed", ranges: [speed(160, 175)] },
    },
    { id: 372, enabled: true, target: { ranges: [speed(150, 163)] } },
  ]);
  const battle = entry("出战", [
    { id: 372, enabled: false },
    { id: 389, enabled: false },
  ]);
  for (const buildRefs of [
    undefined,
    { "1": { entryId: "donor", slot: 2 }, "2": { entryId: "donor", slot: 1 } },
  ]) {
    const result = linkTeams([
      { ...donor, id: "donor" },
      { ...battle, buildRefs },
    ]);
    expect(result.configs[0].members[0].requirements).toContain("速度最高");
    expect(result.battles[0].speed).toBe("建议 须佐（160–175）");
    expect(result.battles[0].members[1].requirements).toBe("");
    expect(result.battles[0].members[2].requirements).toBe("速度 160–175");
  }
});

it("keeps display overrides on the intended row across reordering and repeated titles", async () => {
  const { useLinkedBatch } =
    await import("@/components/composables/useLinkedBatch");
  const { reactive, effectScope } = await import("vue");
  const rows = [true, false, false, false].map((enabled, id) => {
    const { source } = entry("同名", [
      { id: 389, enabled, groups: enabled ? [[47]] : [] },
    ]);
    return {
      id,
      code: "code-" + id,
      preview: { source, members: [], defaultTitle: "同名" },
      status: "ready" as const,
      file: new File([], id + ".png"),
      filename: id + ".png",
    };
  });
  const props = reactive({ rows, linked: true, pending: false });
  const scope = effectScope();
  try {
    const batch = scope.run(() => useLinkedBatch(props))!;
    const last = props.rows[3];
    batch.change(last, { operation: "只补第三队" });
    batch.showRow(last);
    expect(batch.page.value).toBe(1);
    expect(batch.result.value?.battles.map((g) => g.operation)).toEqual([
      "",
      "",
      "只补第三队",
    ]);
    props.rows.reverse();
    expect(batch.result.value?.battles.map((g) => g.operation)).toEqual([
      "只补第三队",
      "",
      "",
    ]);
    batch.showRow(props.rows[3]);
    expect(batch.page.value).toBe(2);
    props.linked = false;
    expect(batch.pages.value).toHaveLength(0);
    props.linked = true;
    expect(batch.result.value?.matched).toBe(3);
    expect(JSON.stringify(batch.pages.value)).not.toContain("code-3");
    batch.change(props.rows[3], { role: "battle" });
    expect(batch.result.value?.configs.length).toBe(0);
    expect(batch.result.value?.matched).toBe(1);
  } finally {
    scope.stop();
  }
});
