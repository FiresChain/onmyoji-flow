import { describe, it, expect, vi } from "vitest";
import { dojoBuildChoices, textBuildSuits } from "@/utils/buildChoices";
import { guideBuildSummary } from "@/utils/guideLab/buildSummary";
import { parseGuideDraft } from "@/utils/guideLab/draft";
import { unlinkGuideBuild } from "@/utils/guideLab/draftEditor";
import { effectAsset } from "@/utils/yuhunEffects";
import {
  createTeamEntryDraft,
  entryTarget,
  newDojoEntry,
  replaceTeamEntryMember,
  setTeamEntrySuits,
} from "@/utils/teamEntryEdit";

vi.mock("@/configs/assetCatalog", () => ({
  getAssetDataSource(library: string) {
    if (library === "shikigami")
      return [{ id: "301", name: "鬼王酒吞童子", library, avatar: "hero.png" }];
    if (library === "yuhun")
      return [
        { id: "300000", name: "散件", library, avatar: "loose.png" },
        { id: "300021", name: "油赤子", library, avatar: "a.png" },
        { id: "300022", name: "火灵", library, avatar: "b.png" },
        { id: "300023", name: "遗念火", library, avatar: "c.png" },
        { id: "300024", name: "蚌精", library, avatar: "d.png" },
      ];
    return [];
  },
}));

describe("翻牌配置选择", () => {
  it("同一配置队的多号机分别取目标速度和区间下限，其他指标不作为速度", () => {
    const team = newDojoEntry("config", "配置甲");
    const { source } = createTeamEntryDraft(team);
    for (const slot of [1, 2, 3]) {
      replaceTeamEntryMember(source, slot, 301, true);
      const target = entryTarget(source, slot)!;
      target.metricId = slot === 3 ? 4 : 7;
      target.targetScore = slot === 3 ? 50000 : slot === 1 ? 240 : 200;
      if (slot === 2)
        target.ranges = [
          { stat: "speed", min: 210, max: 260, percentage: false },
        ];
      setTeamEntrySuits(
        source,
        slot,
        [{ count: 4, ids: [slot === 1 ? 300021 : 300022] }],
        [],
        new Map(),
      );
    }
    const choices = dojoBuildChoices([
      { ...team, source },
      { ...team, role: "battle", source },
    ]);
    expect(choices.map((c) => c.summary)).toEqual([
      "速度 ≥240 · 油赤子",
      "速度 ≥210 · 火灵",
      "火灵",
    ]);
    expect(choices.map((c) => c.ref.slot)).toEqual([1, 2, 3]);
    expect(new Set(choices.map((c) => c.key)).size).toBe(3);
  });
  it("速度下限不能误用推荐、相对速度、上限或其他数值", () => {
    const build = parseGuideDraft({
      builds: [
        {
          hero: "鬼吞",
          sets: "油赤子",
          metric: "速度",
          requirements: [
            { kind: "hard", value: "速度≤255" },
            { kind: "soft", value: "速度260+" },
            { kind: "hard", value: "生命50000+" },
            { kind: "relative", value: "比孔雀快" },
            { kind: "hard", value: "速度超过240.5" },
          ],
        },
      ],
    }).builds[0];
    expect(guideBuildSummary(build)).toBe("速度 >240.5 · 油赤子");
    build.requirements.pop();
    expect(guideBuildSummary(build)).toBe("油赤子");
    build.requirements.push({ kind: "hard", value: "240+" });
    expect(guideBuildSummary(build)).toBe("速度 ≥240 · 油赤子");
  });
  it("配码配置仅叠放确定的四件套和两件套，保留独立的候选组", () => {
    const team = newDojoEntry("config", "配置甲");
    const { source } = createTeamEntryDraft(team);
    replaceTeamEntryMember(source, 1, 301, true);
    replaceTeamEntryMember(source, 2, 301, true);
    setTeamEntrySuits(source, 1, [{ count: 4, ids: [300022] }], [7], new Map());
    setTeamEntrySuits(
      source,
      2,
      [
        { count: 4, ids: [300022, 300021] },
        { count: 2, ids: [300023, 300024] },
      ],
      [],
      new Map(),
    );

    const [paired, alternatives] = dojoBuildChoices([{ ...team, source }]);
    expect(paired.summary).toBe("火灵 + 防御加成两件套");
    expect(paired.suits).toEqual([
      {
        suit: { name: "火灵", avatar: "b.png" },
        pair: { name: "防御加成两件套", avatar: effectAsset(7)?.avatar },
      },
    ]);
    expect(alternatives.summary).toBe(
      "(火灵 / 油赤子) + (遗念火两件套 / 蚌精两件套)",
    );
    expect(
      alternatives.suits?.map(({ separator, pair }) => [separator, pair]),
    ).toEqual([
      [undefined, undefined],
      ["/", undefined],
      ["+", undefined],
      ["/", undefined],
    ]);
  });
  it("文字配置的候选与优先级按原顺序显示，不截去后面的备选", () => {
    const catalog = [
      { id: "300000", name: "散件", avatar: "loose.png" },
      { id: "300023", name: "遗念火", avatar: "c.png" },
      { id: "300022", name: "火灵", avatar: "b.png" },
      { id: "300024", name: "蚌精", avatar: "d.png" },
    ].map((item) => ({
      ...item,
      library: "yuhun" as const,
      shortName: item.name,
      type: "防御加成",
    }));
    const display = textBuildSuits("散件／遗念火＞火灵或蚌精", null, catalog);
    expect(display.summary).toBe("散件 / 遗念火 > 火灵 / 蚌精");
    expect(
      display.suits.map(({ suit, separator }) => [suit.avatar, separator]),
    ).toEqual([
      ["loose.png", undefined],
      ["c.png", "/"],
      ["b.png", ">"],
      ["d.png", "/"],
    ]);
  });
  it("删除一份配置只解绑其对应候选，保留同手另一份配装及变阵中的式神名", () => {
    const a = crypto.randomUUID(),
      b = crypto.randomUUID();
    const draft = parseGuideDraft({
      builds: [
        { hero: "鬼吞", buildId: a },
        { hero: "鬼王酒吞童子", buildId: b },
      ],
      matchups: [
        {
          base: [{ picks: [["鬼吞", "鬼吞"]], buildRefs: { 1: [a, b] } }],
          changes: [{ pickOverrides: { 4: ["鬼吞"] }, buildRefs: { 4: [a] } }],
        },
      ],
    });
    unlinkGuideBuild(draft, a);
    draft.builds.shift();
    const match = parseGuideDraft(draft).matchups[0];
    expect(match.base[0].buildRefs).toEqual({ 1: [null, b] });
    expect(match.changes[0].buildRefs).toBeUndefined();
    expect(match.changes[0].pickOverrides[4]).toEqual(["鬼吞"]);
  });
});
