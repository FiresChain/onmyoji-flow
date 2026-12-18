import { describe, expect, it } from "vitest";
import {
  analyzeGuide,
  GUIDE_LAB_MAX_TEXT_LENGTH,
  scoreLine,
} from "../utils/guideLab/engine";
import { extractGuide } from "../utils/guideLab/extractor.js";

describe("Guide Lab offline engine", () => {
  it("matches the supplied routing and pair-weight reference scores", () => {
    const sample = "辅助白无常凑树妖，四号位优先生命。";
    const [row] = analyzeGuide(sample).rows;
    expect(row.route.label).toBe("build");
    expect(row.route.score).toBeCloseTo(0.804, 4);

    const text = "离封：对方协战，我方4孔雀5奶切。";
    const { scores } = scoreLine(text, ["奶切", "孔雀"]);
    expect(scores.map(({ score }) => Number(score.toFixed(4)))).toEqual([
      0.0025, 0.9889, 0.9891, 0.004,
    ]);
    expect(
      scores
        .filter(({ suggested }) => suggested)
        .map(({ slot, hero }) => [slot, hero]),
    ).toEqual([
      [5, "奶切"],
      [4, "孔雀"],
    ]);
  });

  it("uses the same rule evidence from the right matchup for identical sentences", () => {
    const note = "对方出阎魔，我们补孔雀。";
    const source = [
      `vs一队 我方：不知火+鬼吞+石长姬+阎魔+孔雀/奶切+神乐 备注：${note}`,
      `vs二队 我方：不知火+鬼吞+石长姬+孔雀+奶切+神乐 备注：${note}`,
      "先开大，用鬼吞拉孔雀，别换人。",
    ].join("\n");

    const result = analyzeGuide(source);
    expect(result.draft).toEqual(extractGuide(source));
    expect(
      result.rows.filter(({ text }) => text === note).map(({ rule }) => rule),
    ).toEqual([[{ slot: 5, hero: "孔雀" }], [{ slot: 4, hero: "孔雀" }]]);
    const combat = result.rows[result.rows.length - 1];
    expect(combat.rule).toEqual([]);
    expect(combat.scores.some(({ suggested }) => suggested)).toBe(false);
    expect(analyzeGuide("对方亮阎魔，我方4孔雀.").rows[0].rule).toEqual([
      { slot: 4, hero: "孔雀" },
    ]);
  });

  it("keeps condition commas, numbered builds and decimal values in compact guides", () => {
    const source =
      "BV1hjy6zfEXxvs离封我方1（抢速）：不知火＋鬼吞＋石长姬＋阎魔＋孔雀／奶切＋神乐" +
      "备注：对方协战，我方4孔雀5奶切；只开技能。御魂1.咲耶：散件，速度至少157。2.阎魔：散件，命中1.8万。";

    const { rows } = analyzeGuide(source);
    expect(rows.map(({ text }) => text)).toEqual([
      "BV1hjy6zfEXx",
      "vs离封",
      "我方1（抢速）：不知火＋鬼吞＋石长姬＋阎魔＋孔雀／奶切＋神乐",
      "对方协战，我方4孔雀5奶切；",
      "只开技能。",
      "御魂",
      "1.咲耶：散件，速度至少157。",
      "2.阎魔：散件，命中1.8万。",
    ]);
    expect(rows[3].rule).toEqual([
      { slot: 4, hero: "孔雀" },
      { slot: 5, hero: "奶切" },
    ]);
  });

  it("keeps list numbers in equipment and skill sections out of slot suggestions", () => {
    const numberedBuilds = [
      "4. 奶切：薙魂/随意，速生攻。",
      "5. 禅镜：招财，速抗生+防御2。",
    ];
    const skill = "5. 神乐：通灵·疾风。";
    const matchup = "对方协战，我方4孔雀5奶切。";
    const source = [
      "御魂配置",
      ...numberedBuilds,
      "阴阳师技能",
      skill,
      "vs 离封",
      matchup,
    ].join("\n");
    const { rows } = analyzeGuide(source);
    for (const text of [...numberedBuilds, skill]) {
      expect(rows.find((row) => row.text === text)?.scores).toEqual([]);
    }
    for (const text of numberedBuilds) {
      expect(analyzeGuide(text).rows[0].scores).toEqual([]);
    }
    expect(
      rows
        .find((row) => row.text === matchup)
        ?.scores.filter((p) => p.suggested),
    ).toMatchObject([
      { hero: "奶切", slot: 5 },
      { hero: "孔雀", slot: 4 },
    ]);
  });

  it("preserves literal names and reruns the model with edited candidates", () => {
    const text = "荒四手用 SP 雪女，五手换特殊式神，先拉石长姬。";
    const [row] = analyzeGuide(text, ["特殊式神", "拉石", "荒"]).rows;
    expect(row.names).toEqual(["SP 雪女", "特殊式神", "石长姬"]);
    expect(row.scores.map(({ hero }) => hero)).toContain("SP 雪女");

    const rescored = scoreLine(text, ["SP 雪女", "荒"]);
    expect(new Set(rescored.scores.map(({ hero }) => hero))).toEqual(
      new Set(["SP 雪女", "荒"]),
    );
  });

  it("reports text, fragment and candidate limits before scoring", () => {
    const longText = analyzeGuide("字".repeat(GUIDE_LAB_MAX_TEXT_LENGTH + 1));
    expect(longText.rows).toEqual([]);
    expect(longText.warning).toBeTruthy();
    const [longRow] = analyzeGuide(`咲耶${"、".repeat(1200)}。`).rows;
    expect(longRow.warning).toBeTruthy();
    expect(longRow.scores).toEqual([]);

    const names = Array.from({ length: 25 }, (_, index) => `式神${index}`);
    const warning = scoreLine(names.join("，"), names);
    expect(warning.warning).toBeTruthy();
    expect(warning.scores).toEqual([]);
  });
});
