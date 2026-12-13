import { describe, expect, it } from "vitest";
import type { TeamTemplateData } from "@/types/teamTemplate";
import { guideMemberNames, guideSummary } from "@/utils/guideSummary";

type Member = TeamTemplateData["members"][number];

function member(name: string, fields?: Member["fields"]): Member {
  return {
    occupied: true,
    main: { name, assetId: name, library: "shikigami", avatar: "" },
    yuhun: [],
    skill: [],
    fields,
  };
}

function team(...members: Member[]): TeamTemplateData {
  return {
    teamName: "示例队伍",
    teamDescription: "参考面板 3w+",
    teamCode: "",
    members: [member("阴阳师", { metric: "治疗量" }), ...members],
  };
}

describe("guideSummary", () => {
  it("groups suggested crit and shared scoring thresholds while keeping individual conditions specific", () => {
    const data = team(
      member("天照", {
        metric: "伤害输出 ≥21800",
        highestStat: "攻击最高",
        ranges: "暴击 100–221%",
      }),
      member("须佐之男", {
        metric: "伤害输出 ≥21800",
        ranges: "暴击 100–223%",
      }),
    );
    const before = JSON.stringify(data);
    expect(guideSummary(data, "suggested")).toEqual({
      lines: [
        { names: "天照、须佐", body: "输出 ≥2.18w · 满暴" },
        { names: "天照", body: "攻击最高" },
      ],
      text: "天照、须佐 输出 ≥2.18w · 满暴\n天照 攻击最高",
    });
    expect(guideSummary(data, "exact").lines).toEqual([
      { names: "天照", body: "输出 ≥2.18w · 攻击最高 · 暴击 100–221%" },
      { names: "须佐", body: "输出 ≥2.18w · 暴击 100–223%" },
    ]);
    expect(guideSummary(data, "original", "full").lines).toEqual([
      { names: "天照", body: "伤害输出 ≥21800 · 攻击最高 · 暴击 100–221%" },
      { names: "须佐之男", body: "伤害输出 ≥21800 · 暴击 100–223%" },
    ]);
    expect(JSON.stringify(data)).toBe(before);
  });

  it("retains exact narrow caps, multi-attribute limits and units", () => {
    const data = team(
      member("须佐之男", {
        metric: "暴击伤害 ≥4.13",
        highestStat: "暴击伤害最高",
        ranges: "暴击 80–110%\n攻击 3296.4–21296.4\n生命 =12000",
        mainStats: "速X爆伤",
        sets: "片叶之苇",
        speed: "速度 178–190",
        skills: "二技能 Lv5",
      }),
    );
    expect(guideSummary(data, "suggested").text).toBe(
      "须佐 暴伤 ≥4.13 · 暴伤最高 · 暴击 80–110% · 攻击 3296.4–21296.4 · 生命 =12000",
    );
  });

  it("groups explicit opt-outs and skips absent conditions and unoccupied slots", () => {
    const data = team(
      { ...member("须佐之男", { metric: "伤害输出" }), yuhunDisabled: true },
      { ...member("食灵", { ranges: "暴击 100–220%" }), yuhunDisabled: true },
      { ...member("天照", { metric: "攻击" }), occupied: false },
      member("因幡辉夜姬"),
    );
    for (const mode of ["suggested", "exact", "original"] as const) {
      expect(guideSummary(data, mode).lines).toEqual([
        { names: "须佐、食灵", body: "配装关闭" },
      ]);
    }
    expect(guideSummary(team(member("因幡辉夜姬")), "exact")).toEqual({
      lines: [],
      text: "",
    });
  });

  it("uses full names on alias collision and counts named copies in slot order", () => {
    const data = team(
      member("须佐之男"),
      { ...member("须佐"), yuhunDisabled: true },
      member("须佐之男", { highestStat: "速度最高" }),
      { ...member(""), main: null, yuhunDisabled: true },
      member("大天狗", { ranges: "暴击 =100%" }),
      member("少羽大天狗", { ranges: "暴击 =100%" }),
    );
    expect(guideSummary(data, "exact").lines).toEqual([
      { names: "须佐、第4位", body: "配装关闭" },
      { names: "须佐之男②", body: "速度最高" },
      { names: "大天狗、SP小天狗", body: "暴击 =100%" },
    ]);
  });
});

describe("guideMemberNames", () => {
  it("preserves the original onmyoji label and numbers seven-slot copies across gaps", () => {
    const data = team(
      { ...member("须佐之男"), yuhunDisabled: true },
      { ...member("须佐之男"), occupied: false },
      member("须佐之男"),
      member("丑时之女"),
      member("天照"),
      member("龙吟铃鹿御前"),
    );
    data.members[0] = member("须佐之男");
    expect(guideMemberNames(data)).toEqual([
      "须佐之男",
      "须佐①",
      "",
      "须佐②",
      "丑女",
      "天照",
      "SP铃鹿",
    ]);
    expect(guideMemberNames(data, "full")).toEqual([
      "须佐之男",
      "须佐之男①",
      "",
      "须佐之男②",
      "丑时之女",
      "天照",
      "龙吟铃鹿御前",
    ]);
  });
});
