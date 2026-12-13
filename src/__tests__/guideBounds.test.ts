import { describe, expect, it } from "vitest";
import type { TemplateAsset, TeamTemplateData } from "@/types/teamTemplate";
import { guideRanges } from "@/utils/guidePhrases";
import { guideSummary } from "@/utils/guideSummary";
import {
  bindingTemplate,
  guideProjectionTemplate,
} from "./fixtures/guideBindings";
import { instantiateTeamTemplate } from "@/utils/teamTemplate";

const hero = (id: number, name = "式神"): TemplateAsset => ({
  assetId: "shikigami:" + id,
  library: "shikigami",
  name,
});
describe("member-specific panel endpoints", () => {
  it.each([
    [556, "攻击 9600–21886", "攻击 ≥9600"],
    [579, "攻击 9100–9600", "攻击 9100–9600"],
    [579, "攻击 3296.4–21296.4", ""],
    [555, "攻击 3135.6–9100", "攻击 ≤9100"],
    [372, "攻击 2949.1–7700", "攻击 ≤7700"],
    [200, "生命 14300–86393", "生命 ≥14300"],
    [579, "生命 11165.2–14300", "生命 ≤14300"],
    [596, "防御 650–3254.2", "防御 ≥650"],
    [399, "效果命中 90–238%", "效果命中 ≥90%"],
    [399, "效果抵抗 30–238%", "效果抵抗 ≥30%"],
    [391, "效果抵抗 0–30%", "效果抵抗 ≤30%"],
    [372, "暴击伤害 380–432%", "暴伤 ≥380%"],
    [372, "暴击伤害 165–300%", "暴伤 ≤300%"],
    [389, "暴击 98.5–220%", "暴击 ≥98.5%"],
    [389, "暴击 12–220%", ""],
    [613, "攻击 3244–20653.2", "攻击 ≥3244"],
    [350, "生命 1056.3–6000", "生命 1056.3–6000"],
    [350, "攻击 141–2200", "攻击 141–2200"],
    [556, "攻击 6382–21912.8", "攻击 6382–21912.8"],
    [556, "攻击 9599.95–21885.99", "攻击 9599.95–21885.99"],
    [556, "攻击 3886–3886", "攻击 3886–3886"],
    [556, "攻击 =3886", "攻击 =3886"],
    [556, "攻击 3886–21886%", "攻击 3886–21886%"],
    [592, "防御 1300–3383.2", "防御 1300–3383.2"],
    [99999, "攻击 3886–21886", "攻击 3886–21886"],
    [362, "攻击 2680–20680", "攻击 2680–20680"],
  ] as const)(
    "projects %i %s without rewriting raw data",
    (id, raw, expected) => {
      expect(guideRanges(raw, "exact", hero(id))).toBe(expected);
      expect(guideRanges(raw, "original", hero(id))).toBe(raw);
    },
  );
  it("keeps decimal crit and fixed scores distinct from matching default lines", () => {
    const input = "攻击 4154–22154\n暴击 98.5–220%\n暴击伤害 302–340%";
    expect(guideRanges(input, "suggested", hero(389))).toBe(
      "98.5暴\n暴伤 302–340%",
    );
    expect(guideRanges("暴击 100–218%", "exact", hero(389))).toBe(
      "暴击 100–218%",
    );
    expect(
      guideRanges("攻击 3886–21886", "suggested", {
        ...hero(556),
        library: "onmyoji",
      }),
    ).toBe("攻击 3886–21886");
  });
  const data: TeamTemplateData = {
    teamName: "示例",
    teamDescription: "参考 3886–21886",
    teamCode: "#TA#original",
    teamQr: "data:image/png;base64,x",
    members: [
      { occupied: true, main: null, skill: [], yuhun: [] },
      {
        occupied: true,
        main: hero(556, "天照"),
        skill: [],
        yuhun: [],
        fields: { ranges: "攻击 9600–21886", bonus: "计算加成　固定攻击 +900" },
      },
      {
        occupied: true,
        main: hero(389, "须佐之男"),
        skill: [],
        yuhun: [],
        fields: { ranges: "攻击 9600–22154" },
      },
      {
        occupied: true,
        main: hero(579, "瑶音紧那罗"),
        skill: [],
        yuhun: [],
        fields: { ranges: "攻击 3296.4–21296.4" },
      },
    ],
  };
  it("groups only matching requirements and keeps calculation bonuses separate", () => {
    expect(guideSummary(data, "exact").text).toBe(
      "天照、须佐 攻击 ≥9600\n天照 计算加成　固定攻击 +900",
    );
    expect(guideSummary(data, "original").text).toContain("3296.4–21296.4");
  });
  it.each([
    [
      "individual fields",
      bindingTemplate(
        [1, 2, 3].map((slot) => ({
          kind: "memberText",
          slot,
          field: "ranges",
        })),
      ),
    ],
    ["combined guide fields", guideProjectionTemplate(6)],
    ["per-member guide fields", guideProjectionTemplate(6, "qiling")],
  ] as const)(
    "hides empty projections and preserves raw fields in %s",
    (_, t) => {
      const before = JSON.stringify(data);
      for (const mode of ["exact", "suggested", "original"] as const) {
        const { graph } = instantiateTeamTemplate(t, data, mode);
        const visible = graph.nodes.filter(
          (n) => n.properties.meta?.visible !== false,
        );
        const text = visible
          .map((n) => n.properties.text?.content ?? "")
          .join("")
          .replace(/<[^>]+>/g, "");
        if (mode === "original") expect(text).toContain("3296.4–21296.4");
        else {
          expect(text).toContain("攻击 ≥9600");
          expect(text).not.toContain("21296.4");
          expect(
            visible.some((n) => {
              const b = n.properties.templateBinding;
              return (
                b?.kind === "memberText" && b.slot === 3 && b.field === "ranges"
              );
            }),
          ).toBe(false);
        }
      }
      expect(JSON.stringify(data)).toBe(before);
    },
  );
});
