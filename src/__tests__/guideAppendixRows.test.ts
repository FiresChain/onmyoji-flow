import { expect, it, vi } from "vitest";
import { projectTextGuide } from "@/utils/dojoTextProjection";
import { guideBuildRows, guideMasterRows } from "@/utils/guideAppendixRows";
import { createGuideProject } from "@/utils/guideLab/guideProject";
import { linkedTeamTheme } from "@/utils/linkedTeamArt";
import { linkedPage } from "@/utils/linkedTeamLayout";
import type { LinkedGroup, LinkedMember } from "@/utils/linkedTeams";

vi.mock("@/configs/assetCatalog", () => ({
  isAssetCatalogLoaded: () => true,
  getAssetDataSource: (library: string) =>
    ({
      shikigami: [{ id: "389", name: "须佐之男", avatar: "/389.png" }],
      onmyoji: [{ id: "10", name: "晴明", avatar: "/10.png" }],
      yuhun: [
        { id: "300000", name: "散件", avatar: "/300000.png" },
        { id: "300084", name: "出世螺", avatar: "/300084.png" },
        {
          id: "300003",
          name: "地藏像",
          shortName: "地藏",
          avatar: "/300003.png",
        },
      ],
      onmyojiSkill: [
        {
          id: "10:1001",
          name: "言灵·守",
          onmyojiId: "10",
          avatar: "/hero_10_skill_1001.png",
        },
      ],
    })[library] ?? [],
}));

function fixture() {
  const build = {
    hero: "须佐之男",
    sets: "出世螺>地藏",
    main246: [["速度"], ["攻击"], ["暴击"]],
    twoPiece: "攻击加成",
    metric: "伤害输出 ≥18000",
    requirements: [
      { value: "攻击 ≥7000", kind: "hard" as const },
      { value: "速度 ≥150", kind: "hard" as const },
      { value: "满暴", kind: "hard" as const },
    ],
    notes: ["先换二号位，确认面板后再调四号位"],
  };
  return projectTextGuide(
    createGuideProject(
      {
        title: "斗技攻略",
        builds: [build, { ...build, sets: "散件 / 地藏", notes: [] }],
        onmyoji: [{ name: "晴明", skills: ["守"], when: "先手开盾" }],
        unresolved: [],
        matchups: [],
      },
      "builtin-ink",
    ),
    {},
  );
}

const theme = linkedTeamTheme("builtin-ink");

it("配装按来源顺序编号，保留御魂优先顺序和测量后的独立备注", () => {
  const { configs } = fixture();
  const c = linkedPage(theme, configs[0], undefined, false, (_, key) =>
    key.endsWith("_notes") ? 140 : undefined,
  );
  const bottom = guideBuildRows(c, theme, 0, configs, {
    longDisplay: { soul: "icons" },
    longDetails: { requirements: true },
  });
  const visible = c
    .finish("御魂配置", bottom)
    .nodes.filter(({ properties }) => properties.meta?.visible);
  const texts = visible.flatMap(({ properties }) =>
    properties.text ? [properties.text.content] : [],
  );
  expect(texts).toEqual(
    expect.arrayContaining([
      "01",
      "02",
      ">",
      "满暴\n速度 ≥150\n攻击 ≥7000",
      "先换二号位，确认面板后再调四号位",
    ]),
  );
  const spirit = visible.find(
    ({ properties }) => properties.selectedAsset?.assetId === "yuhun:300084",
  )!;
  const statue = visible.find(
    ({ properties }) => properties.selectedAsset?.assetId === "yuhun:300003",
  )!;
  expect(
    visible.filter(
      ({ properties }) => properties.selectedAsset?.assetId === "yuhun:300003",
    ),
  ).toHaveLength(2);
  const remark = visible.find(({ properties }) =>
    properties.text?.content.startsWith("先换"),
  )!;
  const next = visible.find(
    ({ properties }) => properties.text?.content === "02",
  )!;
  expect(spirit).toMatchObject({
    type: "assetSelector",
    properties: { assetLibrary: "yuhun", selectedAsset: { name: "出世螺" } },
  });
  expect(spirit.x!).toBeLessThan(statue.x!);
  expect(statue.x! - spirit.x!).toBeGreaterThanOrEqual(spirit.width!);
  expect(statue.y).toBe(spirit.y);
  const effect = visible.find(
    (n) =>
      n.properties.selectedAsset?.assetId ===
      "yuhun:team-code-two-piece-effect-0",
  )!;
  expect(effect.type).toBe("assetSelector");
  expect(effect.y! - effect.height! / 2).toBeGreaterThanOrEqual(
    statue.y! + statue.height! / 2,
  );
  expect(texts).toContain("+");
  const slash = visible.find((n) => n.properties.text?.content === "/")!;
  const loose = visible.find(
    (n) => n.properties.selectedAsset?.id === "300000",
  )!;
  const other = visible.find(
    (n) => n.properties.selectedAsset?.id === "300003" && n !== statue,
  )!;
  expect(loose.x! + loose.width! / 2).toBeLessThanOrEqual(
    slash.x! - slash.width! / 2,
  );
  expect(slash.x! + slash.width! / 2).toBeLessThanOrEqual(
    other.x! - other.width! / 2,
  );

  const limits = visible.find((n) =>
    n.properties.text?.content.startsWith("满暴"),
  )!;
  const stats = visible.find((n) =>
    n.properties.meta?.name.endsWith("二四六号位"),
  )!;
  const portrait = visible.find((n) => n.type === "assetSelector")!;
  const metric = visible.find(
    (n) => n.properties.text?.content === "伤害输出 ≥18000",
  )!;
  expect(portrait.y).toBe(metric.y);
  expect(metric.y).toBe(limits.y);
  expect(metric.y).toBe(stats.y);
  expect(metric.x! + metric.width! / 2).toBeLessThanOrEqual(
    stats.x! - stats.width! / 2,
  );
  expect(stats.x! + stats.width! / 2).toBeLessThanOrEqual(
    limits.x! - limits.width! / 2,
  );
  expect(remark.y! - remark.height! / 2).toBeGreaterThanOrEqual(
    limits.y! + limits.height! / 2,
  );
  expect(remark.y! - remark.height! / 2).toBeGreaterThanOrEqual(
    metric.y! + metric.height! / 2,
  );
  expect(remark.height).toBe(140);
  expect(remark.y! + remark.height! / 2).toBeLessThan(
    next.y! - next.height! / 2,
  );
});

it("同时穿戴的两件套与四件套等大，同高轻叠且两件套处于下层", () => {
  const {
    configs: [a, b],
  } = fixture();
  Object.assign(a.members[0], { sets: "出世螺", twoPiece: "防御两件套" });
  Object.assign(b.members[0], {
    sets: "地藏\n出世螺",
    twoPiece: "",
    suitCounts: { "yuhun:300003": 2, "yuhun:300084": 4 },
  });
  for (const group of [a, b]) {
    const c = linkedPage(theme, group);
    const bottom = guideBuildRows(c, theme, 0, [group], {
      longDisplay: { soul: "icons" },
    });
    const icons = c
      .finish("配置", bottom)
      .nodes.filter(
        (n) =>
          n.properties.meta?.visible && n.properties.assetLibrary === "yuhun",
      );
    expect(icons).toHaveLength(2);
    const main = icons.find(
      (n) => n.properties.selectedAsset?.id === "300084",
    )!;
    const pair = icons.find((n) => n !== main)!;
    expect(pair.width).toEqual(main.width);
    expect(pair.height).toEqual(main.height);
    expect(pair.zIndex).toBeLessThan(main.zIndex!);
    expect(pair.x!).toBeGreaterThan(main.x!);
    expect(pair.x! - main.x!).toBeLessThan(main.width!);
    expect(pair.y).toBe(main.y);
    expect(pair.x! - main.x!).toBeGreaterThan(main.width! / 2);
  }
});

it("未指定四件套时仅展示散件，未识别的御魂名称不会被替代", () => {
  const { configs } = fixture();
  const [a, b] = configs;
  Object.assign(a.members[0], { sets: "", twoPiece: "" });
  Object.assign(b.members[0], { sets: "待核实的套装", twoPiece: "防御两件套" });
  const c = linkedPage(theme, a);
  const bottom = guideBuildRows(c, theme, 0, configs, {
    longDisplay: { soul: "icons" },
  });
  const visible = c
    .finish("配置", bottom)
    .nodes.filter((n) => n.properties.meta?.visible);
  const ids = visible
    .filter((n) => n.properties.assetLibrary === "yuhun")
    .map((n) => n.properties.selectedAsset?.assetId);
  expect(ids).toEqual(["yuhun:300000", "yuhun:team-code-two-piece-effect-7"]);
  expect(
    visible.some((n) => n.properties.text?.content === "待核实的套装"),
  ).toBe(true);
});

it("同一阴阳师的同一技能合并原码和文字条目，保留已知等级和适用说明", () => {
  const { skills } = fixture();
  const master = skills[0].members[0];
  const decoded: LinkedMember = {
    ...master,
    skills: "言灵·守 Lv5",
    skillAssets: [
      {
        id: "10:1001",
        assetId: "onmyojiSkill:10:1001",
        library: "onmyojiSkill",
        avatar: "/hero_10_skill_1001.png",
        name: "言灵·守 Lv5",
      },
    ],
  };
  const group: LinkedGroup = {
    ...skills[0],
    entryId: "code",
    members: [decoded],
  };
  const another = { ...group, entryId: "code-2" };
  const c = linkedPage(theme, group);
  const bottom = guideMasterRows(
    c,
    theme,
    0,
    [group, another],
    skills,
    new Map([
      [group, "01"],
      [another, "02-1"],
    ]),
    { longDetails: { skillLevels: true } },
  );
  const visible = c
    .finish("阴阳师技能", bottom)
    .nodes.filter(({ properties }) => properties.meta?.visible);
  const content = visible.flatMap(({ properties }) =>
    properties.text ? [properties.text.content] : [],
  );
  expect(content).toEqual([
    "晴明",
    "言灵·守",
    "言灵·守 Lv5",
    "阵容 01、02-1",
    "先手开盾",
  ]);
  expect(
    visible.filter(
      ({ properties }) => properties.image?.url === "/hero_10_skill_1001.png",
    ),
  ).toHaveLength(1);
  const skillIcon = visible.find(
    ({ properties }) => properties.image?.url === "/hero_10_skill_1001.png",
  )!;
  const skillLabel = visible.find(
    ({ properties }) => properties.text?.content === "言灵·守",
  )!;
  expect(skillIcon.x! + skillIcon.width! / 2).toBeLessThan(
    skillLabel.x! - skillLabel.width! / 2,
  );
});
