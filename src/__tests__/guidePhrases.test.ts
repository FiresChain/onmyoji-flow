import { describe, expect, it } from "vitest";
import { guideProjectionTemplate } from "./fixtures/guideBindings";
import { createLegacyTemplates } from "./fixtures/legacyTemplates";
import type { TeamTemplateData } from "@/types/teamTemplate";
import {
  guideMainStats,
  guideMetric,
  guideRanges,
  memberSpeedLabels,
  guideSuits,
  guideStatsHtml,
} from "@/utils/guidePhrases";
import {
  instantiateTeamTemplate,
  validateTemplateGraph,
} from "@/utils/teamTemplate";

const textOf = (html: string) => {
  const node = document.createElement("div");
  node.innerHTML = html;
  return node.textContent || "";
};

function team(): TeamTemplateData {
  return {
    teamName: "示例 8s",
    teamDescription: "参考值 2.16w+，实际请看条件",
    teamCode: "#TA#unchanged",
    teamQr: "data:image/png;base64,fixture",
    members: [
      "源赖光",
      "晨晖惠比寿",
      "须佐之男",
      "龙吟铃鹿御前",
      "卑弥呼",
      "食灵",
    ].map((name, i) => ({
      occupied: true,
      main: {
        library: i ? "shikigami" : "onmyoji",
        name,
        assetId: String(i),
        avatar: "",
      },
      yuhun: [],
      skill: [],
      fields: i
        ? {
            sets: ["", "尘冢", "片叶之苇\n荒骷髅", "涂佛", "遗念火", "火灵"][i],
            speed:
              "速度 " +
              ["", "198–280", "178–190", "195–198", "190–195", "109–178"][i],
            mainStats: [
              "",
              "速X爆伤",
              "（攻/速）攻暴/爆伤",
              "速（生/防/命/抗）生/防",
              "",
              "生生生",
            ][i],
            metric: i === 2 ? "伤害输出 ≥21800" : "生命",
            highestStat: i === 2 ? "攻击最高" : undefined,
            ranges: i === 2 ? "暴击 80–220%\n攻击 3296.4–21296.4" : undefined,
          }
        : { skills: "天下布武 Lv5" },
    })),
  };
}

describe("guide presentation", () => {
  it("shortens only broad crit ranges without rounding or changing crit damage", () => {
    const raw = "暴击 100–220%\n暴击伤害 300–416%";
    expect(guideRanges(raw, "suggested")).toBe("满暴\n暴伤 300–416%");
    expect(guideRanges(raw, "exact")).toBe("暴击 100–220%\n暴伤 300–416%");
    expect(guideRanges(raw, "original")).toBe(raw);
    expect(guideRanges("暴击 98.5–220%", "suggested")).toBe("98.5暴");
    for (const range of [
      "暴击 28–32%",
      "暴击 =100%",
      "暴击 100–110%",
      "暴击 105–220%",
      "暴击 0–220%",
    ])
      expect(guideRanges(range, "suggested")).toBe(range);
  });
  it("keeps only matching, enabled soul icons and preserves alternative sets as text", () => {
    const tpl = guideProjectionTemplate(
      6,
      undefined,
      [
        { kind: "asset", role: "yuhun", slot: 2, index: 0 },
        { kind: "asset", role: "yuhun", slot: 2, index: 1 },
      ],
      { suits: "icons" },
    );
    const data = team();
    const m = data.members[2];
    m.fields!.sets = "海月火玉\n荒骷髅";
    m.fields!.ranges = "暴击 100–220%\n攻击 8500–9000";
    m.yuhun = ["海月火玉", "荒骷髅"].map((name, i) => ({
      name,
      library: "yuhun",
      assetId: "yuhun:" + i,
      avatar: name + ".png",
    }));
    const run = () => {
      const { graph } = instantiateTeamTemplate(tpl, data, "suggested");
      const visible = graph.nodes.filter(
        (n) => n.properties.meta?.visible !== false,
      );
      const icons = visible
        .filter(
          (n) =>
            n.properties.templateBinding?.kind === "asset" &&
            n.properties.templateBinding.role === "yuhun",
        )
        .map((n) => n.properties.selectedAsset?.name);
      return {
        icons,
        text: visible
          .map((n) => textOf(n.properties.text?.content || ""))
          .join(" "),
      };
    };
    const result = run();
    expect(result.icons).toEqual(["海月火玉", "荒骷髅"]);
    expect(result.text).toContain("输出 · 满暴");
    expect(result.text.match(/满暴/g)).toHaveLength(1);
    expect(result.text).toContain("8500");
    m.fields!.sets = "海月火玉/隐念\n荒骷髅";
    m.yuhun[0].avatar = "";
    expect(run().icons).toEqual(["荒骷髅"]);
    expect(run().text).toContain("海月火玉/隐念");
    m.yuhunDisabled = true;
    expect(run().icons).toEqual([]);
    expect(run().text).not.toContain("满暴");
  });
  it("abbreviates only recognized, complete combinations", () => {
    expect(guideSuits("隐念\n鬼灵歌伎")).toBe("隐歌");
    expect(guideSuits("片叶之苇\n荒骷髅")).toBe("片荒");
    for (const s of [
      "隐念/狂骨\n荒骷髅",
      "隐念\n鬼灵歌伎\n攻击加成两件套",
      "火灵",
      "鬼灵歌伎\n针女",
      "未知套装",
    ])
      expect(guideSuits(s)).toBe(s);
  });
  it("uses two separators and preserves every alternative when a slot wraps", () => {
    expect(guideMainStats("速X爆伤")).toBe("速/X/暴伤");
    expect(guideMainStats("（攻/速）攻暴/爆伤")).toBe("攻·速/攻/暴·暴伤");
    const html = guideStatsHtml("速（抗/攻/命/防）暴/攻/防/爆伤", 136, 15);
    expect(textOf(html).split("/")).toEqual([
      "速",
      "抗·攻·命·防",
      "暴·攻·防·暴伤",
    ]);
    expect(guideMainStats("按面板选择")).toBe("按面板选择");
    expect(guideStatsHtml("<img src=x>", 136, 15)).not.toContain("<img");
  });
  it("keeps non-round thresholds precise and does not infer percentages", () => {
    expect(guideMetric("伤害输出 ≥21800")).toBe("输出 ≥2.18w");
    expect(guideMetric("治疗量 ≥89000")).toBe("治疗量 ≥8.9w");
    expect(guideMetric("攻击 ≥21807")).toBe("攻击 ≥21807");
    expect(guideMetric("暴击伤害 ≥4")).toBe("暴伤 ≥4");
    expect(guideMetric("攻击 ≥8539")).toBe("攻击 ≥8539");
  });
  it.each([
    ["combined guide fields", guideProjectionTemplate(6)],
    ["per-member guide fields", guideProjectionTemplate(6, "qiling")],
  ] as const)(
    "keeps the QR, per-slot speeds and thresholds in each mode for %s",
    (_, tpl) => {
      const source = team(),
        original = JSON.stringify(source);
      for (const mode of ["suggested", "exact", "original"] as const) {
        const { graph } = instantiateTeamTemplate(tpl, source, mode);
        validateTemplateGraph(graph);
        const visible = graph.nodes.filter(
          (n) => n.properties.meta?.visible !== false,
        );
        const text = visible
          .map((n) => textOf(n.properties.text?.content ?? ""))
          .join(" ");
        expect(text).toContain("参考值 2.16w+");
        expect(text).toContain("攻击最高");
        for (const member of source.members.slice(1))
          expect(text).toContain(member.fields!.speed!.slice(3));
        expect(text).toContain("3296.4");
        expect(text).toContain("21296.4");
        expect(
          visible.find((n) => n.properties.templateBinding?.kind === "teamQr")
            ?.properties.image?.url,
        ).toBe(source.teamQr);
        if (mode === "original") {
          expect(text).toContain("片叶之苇");
          expect(text).toContain("≥21800");
        } else {
          expect(text).toContain("速/X/暴伤");
          expect(text).toContain("片荒");
          expect(text).toContain("≥2.18w");
          expect(text).toContain(mode === "suggested" ? "80暴" : "80%–220%");
        }
        if (mode === "suggested")
          expect(text).toContain(
            "建议 SP惠比寿 > 198 > SP铃鹿 > 195 > 卑弥呼 > 190 > 须佐 > 178 > 食灵",
          );
        else expect(text).not.toContain("建议 ");
      }
      expect(JSON.stringify(source)).toBe(original);
    },
  );

  it.each([
    ["combined guide fields", guideProjectionTemplate(6)],
    ["per-member guide fields", guideProjectionTemplate(6, "qiling")],
    [
      "brief member fields",
      createLegacyTemplates().find((t) => t.id === "builtin-brief")!,
    ],
  ] as const)(
    "keeps the default endpoints only in original mode in %s",
    (_, template) => {
      const source = team();
      source.members[3].main!.assetId = "shikigami:568";
      source.members[3].fields!.speed = "速度 193–282";
      source.members[5].main!.assetId = "shikigami:369";
      source.members[5].fields!.speed = "速度 119–178";
      for (const mode of ["suggested", "exact", "original"] as const) {
        const { graph } = instantiateTeamTemplate(template, source, mode);
        const text = graph.nodes
          .filter((n) => n.properties.meta?.visible !== false)
          .map((n) => textOf(n.properties.text?.content || ""))
          .join(" ");
        if (mode === "original") {
          expect(text).toContain("193–282");
          expect(text).toContain("119–178");
        } else {
          expect(text).toContain("速度 ≤178");
          expect(text).not.toContain("119–178");
          expect(text).toContain("速度 ≥193");
          expect(text).not.toContain("282");
        }
        expect(text).toContain("178–190");
      }
    },
  );

  it("does not show a superseded upper limit next to a dynamic speed chain", () => {
    const source = team();
    source.members[2].fields!.highestStat = "速度最高";
    source.members[3].fields!.speed = "速度 125–281";
    source.members[4].fields!.speed = undefined;
    source.members[5].speedTargetEnabled = false;
    expect(memberSpeedLabels(source).slice(1)).toEqual([
      "速度 198–280",
      "速度 178–190",
      "125≤速<须佐",
      "慢于须佐",
      "速度 109–178",
    ]);
    const template = guideProjectionTemplate(6);
    const field = (mode: "suggested" | "original") => {
      const node = instantiateTeamTemplate(
        template,
        source,
        mode,
      ).graph.nodes.find((n) => {
        const b = n.properties.templateBinding;
        return b?.kind === "guide" && b.field === "skill" && b.slot === 3;
      });
      return textOf(node!.properties.text!.content);
    };
    expect(field("suggested")).toBe("125≤速<须佐");
    expect(field("original")).toBe("速度 125–281");
  });
});
