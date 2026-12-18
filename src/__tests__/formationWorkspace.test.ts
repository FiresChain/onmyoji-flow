import { beforeEach, expect, it, vi } from "vitest";
import {
  newDojoEntry,
  replaceTeamEntryMember,
  setTeamEntrySuits,
  type TeamEntrySource,
} from "@/utils/teamEntryEdit";
import { projectFromGuide } from "@/utils/dojoProject";
import { createGuideProject } from "@/utils/guideLab/guideProject";
import { parseGuideDraft } from "@/utils/guideLab/draft";
import {
  restoreTeamOutput,
  teamOutputFor,
  workspaceProject,
} from "@/utils/guideDocument";
import { formationCatalog } from "@/utils/formationBuildRef";

const catalog = vi.hoisted(() => ({ loaded: true }));
vi.mock("@/configs/assetCatalog", () => ({
  isAssetCatalogLoaded: () => catalog.loaded,
  getAssetDataSource: (lib: string) =>
    lib === "shikigami"
      ? [{ id: "341", name: "鬼王酒吞童子", library: lib, avatar: "" }]
      : lib === "yuhun"
        ? [
            ["300019", "火灵", "火灵"],
            ["300057", "油赤子", "油赤子"],
            ["300010", "招财猫", "招财"],
            ["300101", "首领甲", "首领", "PVE"],
            ["300102", "另一套", "共名"],
            ["300103", "又一套", "共名"],
          ].map(([id, name, shortName, type]) => ({
            library: lib,
            name,
            id,
            shortName,
            type,
            avatar: "",
          }))
        : [],
}));
beforeEach(() => {
  catalog.loaded = true;
});
const fast = "00000000-0000-4000-8000-000000000001";
const slow = "00000000-0000-4000-8000-000000000002";
function makeGuide() {
  const guide = createGuideProject(
    parseGuideDraft({
      title: "鬼吞多号机",
      matchups: [
        {
          condition: "内战",
          base: [
            {
              picks: [[], [], [], ["鬼吞", "鬼吞"]],
              buildRefs: { 4: [fast, slow] },
            },
          ],
        },
      ],
      builds: [
        {
          hero: "鬼吞",
          buildId: fast,
          sets: "油赤子",
          metric: "速度",
          main246: ["速", "生", "生"],
          requirements: [{ kind: "hard", value: "指标下限≥240" }],
        },
        {
          hero: "鬼吞",
          buildId: slow,
          sets: "火灵",
          metric: "生命",
          requirements: [
            { kind: "hard", value: "速度210+" },
            { kind: "soft", value: "速度225+" },
          ],
        },
        { hero: "未收录", sets: "招财/火灵", notes: ["比石长姬快"] },
      ],
    }),
    "builtin-moon",
  );
  const output = teamOutputFor(projectFromGuide(guide));
  if (output.version !== 3) throw Error();
  return output;
}
const json = (row: unknown) => JSON.parse(JSON.stringify(row));
it("游戏配置与文字配置共用同一份配装字段和引用规则，位置调整不改指向", () => {
  const data = makeGuide();
  const entry = newDojoEntry("config", "原码");
  const source = entry.source as TeamEntrySource;
  replaceTeamEntryMember(source, 1, 341, true);
  setTeamEntrySuits(
    source,
    1,
    [{ count: 4, ids: [300057] }],
    [],
    new Map([[300057, "油赤子"]]),
  );
  Object.assign(source.editableTargets![0], {
    metricId: 7,
    targetScore: 240,
    mainStats: { 2: ["speed"], 4: ["hpPercent"], 6: ["hpPercent"] },
  });
  const saved = teamOutputFor({ ...workspaceProject(data), entries: [entry] });
  if (saved.version !== 3) throw Error();
  const [text, game] = saved.configs;
  const common = {
    shikigamiId: 341,
    yuhunConfigEnabled: true,
    metricId: 7,
    targetScore: 240,
    mainStats: { 2: ["speed"], 4: ["hpPercent"], 6: ["hpPercent"] },
    suitRequirements: [{ count: 4, suitId: 300057, name: "油赤子" }],
  };
  for (const row of [text.members[0], game.members[0]]) {
    expect(row.build).toMatchObject(common);
    for (const key of [
      "target",
      "entityIndex",
      "sets",
      "main246",
      "metric",
      "requirements",
    ])
      expect(row.build).not.toHaveProperty(key);
  }
  expect(text.members[1].build).toMatchObject({
    id: slow,
    metricId: 4,
    ranges: [{ stat: "speed", percentage: false, min: 210 }],
  });
  expect(text.members[1].build?.targetScore).toBeUndefined();
  const picks = saved.matchups[0].lineups[0].picks[3];
  expect(picks.map((p) => p.buildId)).toEqual([fast, slow]);
  picks[0].buildId = game.members[0].build!.id;
  saved.configs.reverse();
  const restored = restoreTeamOutput(json(saved));
  expect(restored).toEqual(saved);
  expect(
    workspaceProject(restored)?.guide?.draft.matchups[0].base[0].buildRefs?.[4],
  ).toEqual(["code:" + entry.id + ":1", slow]);
});
it("升级 v2 文字配装和槽位引用后，旧名称及模糊条件仍能回读", () => {
  const old = json(makeGuide());
  const expected = workspaceProject(old).guide!.draft;
  old.version = 2;
  old.configs[0].members.forEach((m, i) => {
    const { hero, ...legacy } = expected.builds[i];
    m.build = legacy;
    delete m.id;
  });
  old.matchups[0].lineups[0].picks[3] = [fast, slow].map((id) => ({
    name: "鬼吞",
    buildRef: { entryId: "text-" + id, slot: 1 },
  }));
  const saved = restoreTeamOutput(old);
  if (saved?.version !== 3) throw Error();
  expect(
    saved.matchups[0].lineups[0].picks[3].map((row) => row.buildId),
  ).toEqual([fast, slow]);
  expect(saved.configs[0].members[0].build?.targetScore).toBe(240);
  expect(workspaceProject(saved).guide!.draft).toEqual(expected);
});
it("资料暂缺时仍保留已确认的 ID、御魂备选顺序、单位与其他数值约束", () => {
  const saved = makeGuide();
  const build = saved.configs[0].members[0].build!;
  Object.assign(build, {
    highestStat: "speed",
    extraAttributes: { attackPercent: 0.1 },
    scope: "all",
    maxLevelOnly: false,
  });
  catalog.loaded = false;
  expect(restoreTeamOutput(json(saved))).toEqual(saved);
});
it("不把多个同名御魂或首领四件套误识别为可执行的配装", () => {
  const indexes = formationCatalog();
  expect(indexes.suitId("首领", 4)).toBeUndefined();
  expect(indexes.suitId("首领", 2)).toBe(300101);
  expect(indexes.suitId("共名")).toBeUndefined();
});

it("工作区按结构化套装 ID 和新门槛重建展示，不用旧文案覆盖修改", () => {
  const saved = makeGuide();
  const first = saved.configs[0].members[0].build!;
  first.suitRequirements![0].suitId = 300019;
  first.targetScore = 243.25;
  const restored = restoreTeamOutput(json(saved));
  if (restored?.version !== 3) throw Error();
  const build = restored.configs[0].members[0].build!;
  expect(build.suitRequirements).toEqual([
    { suitId: 300019, count: 4, name: "火灵" },
  ]);
  expect(workspaceProject(restored).guide!.draft.builds[0]).toMatchObject({
    sets: "火灵",
    requirements: [{ kind: "hard", value: "指标下限 ≥ 243.25" }],
  });
});
