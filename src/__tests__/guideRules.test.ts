import { describe, expect, it } from "vitest";
import { guideProjectionTemplate } from "./fixtures/guideBindings";
import { createLegacyTemplates } from "./fixtures/legacyTemplates";
import {
  instantiateTeamTemplate,
  parseTemplateBundle,
  captureTeamTemplate,
} from "@/utils/teamTemplate";
import { guideComparison } from "@/utils/guideComparison";
import {
  resolvePresentation,
  validatePresentation,
} from "@/utils/guidePresentation";
import { guideRanges, guideSuits } from "@/utils/guidePhrases";
import type { GuidePresentation, TeamTemplateData } from "@/types/teamTemplate";

const design = createLegacyTemplates().find((t) => t.id === "builtin-brief")!;
const data: TeamTemplateData = {
  teamCode: "#TA#test-raw-code",
  teamName: "自定义样例",
  teamDescription: "原始说明",
  teamQr: "data:image/png;base64,QR",
  members: ["晴明", "天照", "瑶音紧那罗", "因幡辉夜姬", "山兔", "山兔"].map(
    (name, i) => ({
      occupied: true,
      main: {
        name,
        library: i ? "shikigami" : "onmyoji",
        assetId: String([1, 556, 579, 372, 99, 99][i]),
      },
      yuhun: [],
      skill: [],
      fields: !i
        ? { skills: "星" }
        : i === 1
          ? {
              speed: "速度 152–284",
              sets: "海月火玉\n荒骷髅",
              highestStat: "速度最高",
              mainStats: "攻攻暴",
              bonus: "计算加成 暴击伤害 +120%",
              metric: "伤害输出 ≥21000",
              ranges: "攻击 9600–21886\n暴击 100–219%\n暴击伤害 260–292%",
            }
          : i === 2
            ? {
                speed: "速度 142–280",
                sets: "海月火玉/破势\n荒骷髅",
                ranges: "暴击 80–230%",
              }
            : { metric: "生命" },
    }),
  ),
};
const prefs: GuidePresentation = {
  names: "short",
  mode: "suggested",
  details: "focus",
  suits: "text",
  rules: {
    heroes: { 天照: "天照姐", 山兔: "兔兔" },
    suits: { "海月火玉\n荒骷髅": "月荒" },
    hidden: [
      "highestStat",
      "ranges",
      "mainStats",
      "skills",
      "note",
      "qr",
      "bonus",
    ],
    order: ["summary", "members", "speed"],
    highlight: "#783f91",
    crit: "numeric",
  },
};
const render = (settings: GuidePresentation, template = design) => {
  const { graph } = instantiateTeamTemplate(
    template,
    data,
    undefined,
    settings,
  );
  const shown = graph.nodes.filter((n) => n.properties.meta?.visible !== false);
  const node = (name: string) =>
    shown.find((n) => n.properties.meta?.name === name);
  const text = shown.map((n) => n.properties.text?.content).join("\n");
  return { graph, node, text };
};
describe("速览自定义规则", () => {
  it("uses the same aliases and visibility for the canvas, focus and comparison without hiding speed relationships", () => {
    const before = JSON.stringify({ design, data });
    const { graph, node, text } = render(prefs);
    const speed = node("配速内容")!.properties.text!.content;
    expect(speed).toContain("天照姐");
    expect(speed).toContain("SP紧");
    expect(speed).toContain("#783f91");
    expect(node("全队要点内容")!.properties.text!.content).toContain("天照姐");
    expect(node("全队要点内容")!.y).toBeLessThan(node("成员分隔")!.y!);
    expect(node("成员分隔")!.y).toBeLessThan(node("配速内容")!.y!);
    for (const value of [
      "月荒",
      "兔兔①",
      "兔兔②",
      "海月火玉/破势",
      "暴击 100–219%",
      "输出",
      "慢于天照姐",
    ])
      expect(text).toContain(value);
    for (const value of [
      "原始说明",
      "计算加成",
      "速度最高",
      "满暴",
      "暴伤",
      "攻/攻/暴",
      "21886",
    ])
      expect(text).not.toContain(value);
    expect(node("阵容原码")).toBeUndefined();
    expect(node("说明底色")).toBeUndefined();
    expect(node("阴阳师技能")).toBeUndefined();
    const comparison = guideComparison(data, prefs, graph);
    expect(
      comparison.summary!.lines.some((row) =>
        row.body.includes("暴击 100–219%"),
      ),
    ).toBe(true);
    const rows = comparison.members[1].rows;
    expect(rows.find((row) => row.key === "sets")?.displayed).toBe("月荒");
    expect(rows.find((row) => row.key === "ranges1")?.location).toBe("重点");
    expect(
      rows.filter((row) => row.reason === "作者隐藏").map((row) => row.key),
    ).toEqual(["mainStats", "highestStat", "ranges0", "ranges2", "bonus"]);
    expect(JSON.stringify({ design, data })).toBe(before);
  });
  it("retains author rules on save, applies overrides once, and suspends them in original mode", () => {
    const { graph } = render(prefs);
    const card = graph.nodes.find(
      (n) => n.properties.templateBinding?.kind === "team",
    )!;
    const settings = card.properties.meta
      ?.guidePresentation as GuidePresentation;
    const copy = captureTeamTemplate(
      "测试模板",
      graph,
      undefined,
      "template-check",
      undefined,
      settings,
    );
    const [saved] = parseTemplateBundle(JSON.parse(JSON.stringify(copy)));
    expect(saved.presentation?.rules).toEqual(prefs.rules);
    expect(JSON.stringify(saved)).not.toContain(data.teamCode);
    expect(render({}, saved).text).toContain("天照姐");
    const original = render({ mode: "original" }, saved);
    expect(original.text).toContain("攻击 9600–21886");
    expect(original.text).not.toContain("天照姐");
    expect(original.node("阵容原码")!.properties.image?.url).toBe(data.teamQr);
    const reset = render({ rules: undefined }, saved);
    expect(reset.text).toContain("满暴");
    expect(reset.text).toContain("原始说明");
    expect(reset.text).not.toContain("天照姐");
    expect(saved.presentation?.rules).toEqual(prefs.rules);
  });
  it("can show natural bounds without marking them removed or inventing a suggested chain", () => {
    const settings: GuidePresentation = {
      details: "team",
      rules: { bounds: "full", hidden: ["crit"] },
    };
    const { graph, text } = render(settings);
    expect(text).toContain("21886");
    expect(text).toContain("暴伤 260–292%");
    expect(text).not.toContain("100–219%");
    const diff = guideComparison(data, settings, graph);
    expect(diff.speed.inferred).toBe(false);
    expect(diff.speed.text).toContain("152–284");
    expect(
      diff.members[1].rows.some((row) =>
        row.parts.some((part) => part.removed),
      ),
    ).toBe(false);
    expect(
      guideRanges(
        "暴击 98.5–220%",
        "suggested",
        { library: "shikigami", assetId: "389", name: "样例" },
        { crit: "numeric" },
      ),
    ).toBe("暴击 ≥98.5%");
  });
  it("disambiguates names on the actual roster and never shortens alternatives", () => {
    const settings: GuidePresentation = {
      names: "short",
      rules: { heroes: { 天照: "SP紧" } },
    };
    const diff = guideComparison(data, settings);
    expect(diff.members.map((m) => m.name)).toEqual([
      "晴明",
      "天照",
      "瑶音紧那罗",
      "因幡",
      "山兔①",
      "山兔②",
    ]);
    expect(diff.speed.text).toContain("瑶音紧那罗");
    expect(guideSuits("海月火玉/其他\n荒骷髅", prefs.rules)).toBe(
      "海月火玉/其他\n荒骷髅",
    );
    const combined = guideProjectionTemplate(6);
    expect(resolvePresentation(combined.graph, prefs).rules).toBeUndefined();
  });
  it.each([
    { heroes: { 天照: "<b>名</b>" } },
    { heroes: { 天照: "153" } },
    { heroes: { 天照: "甲", 山兔: "甲" } },
    { heroes: JSON.parse('{"__proto__":"甲"}') },
    { suits: { "海月火玉/其他": "月" } },
    { suits: { "荒骷髅\n效果命中两件套": "荒命" } },
    { order: ["members", "members", "summary"] },
    { hidden: ["unknown"] },
    { hidden: ["ranges", "ranges"] },
    { highlight: '#000"bad' },
    { crit: "guess" },
    { bounds: "off" },
  ])(
    "rejects invalid input in template and temporary overrides %j",
    (rules) => {
      expect(() => validatePresentation({ rules })).toThrow();
      expect(() => render({ rules } as GuidePresentation)).toThrow();
    },
  );
});
