import { describe, expect, it } from "vitest";
import type {
  FocusField,
  GuideMode,
  TeamTemplateData,
} from "@/types/teamTemplate";
import { guideFocus } from "@/utils/guideFocus";

type Member = TeamTemplateData["members"][number];
const empty: Member = { occupied: false, main: null, yuhun: [], skill: [] };
const member = (
  id: number,
  name: string,
  fields: Member["fields"],
  yuhunDisabled?: boolean,
): Member => ({
  ...empty,
  occupied: true,
  main: { assetId: `shikigami:${id}`, library: "shikigami", name },
  fields,
  yuhunDisabled,
});
const team = (...members: Member[]): TeamTemplateData => ({
  teamName: "示例",
  teamDescription: "备注中有输出 ≥2.16w",
  teamCode: "#TA#example",
  teamQr: "data:image/png;base64,x",
  members: [empty, ...members],
});
const selection: FocusField[] = ["highestStat", "metric", "ranges", "crit"];
const output = (data: TeamTemplateData, mode: GuideMode = "suggested") =>
  guideFocus(data, mode, "short", selection).lines.map(({ names, body }) =>
    names ? `${names} ${body}` : body,
  );

describe("重点前置", () => {
  it("仅移出选中的非空条件，保留成员目标、计算加成、速度、默认端点和停用数据", () => {
    const data = team(
      member(591, "雪御前", {
        metric: "伤害输出 ≥48000",
        highestStat: "攻击最高",
        ranges:
          "攻击 8824–21912.8\r\n暴击 100–221%\r\n暴击伤害 185–200%\r\n自订备注",
        bonus: "计算加成　暴击伤害 +235.5%",
        speed: "速度 158–282",
        mainStats: "攻攻爆伤",
        sets: "狂骨\n荒骷髅",
      }),
      member(579, "瑶音紧那罗", {
        metric: "伤害输出",
        ranges: "攻击 3296.4–21296.4\n暴击 100–223%",
        bonus: "计算加成　固定攻击 +892.8",
      }),
      member(
        232,
        "铁鼠",
        { metric: "攻击 ≥2345", ranges: "暴击 100–218%" },
        true,
      ),
    );
    const before = structuredClone(data);
    const { lines, remaining } = guideFocus(
      data,
      "suggested",
      "short",
      selection,
    );
    expect(lines).toEqual([
      {
        names: "雪御前",
        body: "攻击最高 · 输出 ≥4.8w · 攻击 ≥8824 · 暴伤 185–200%",
      },
      { names: "雪御前、SP紧", body: "满暴" },
    ]);
    expect(remaining).toEqual({
      ...data,
      members: [
        empty,
        {
          ...data.members[1],
          fields: {
            ranges: "自订备注",
            bonus: "计算加成　暴击伤害 +235.5%",
            speed: "速度 158–282",
            mainStats: "攻攻爆伤",
            sets: "狂骨\n荒骷髅",
          },
        },
        {
          ...data.members[2],
          fields: {
            metric: "伤害输出",
            ranges: "攻击 3296.4–21296.4",
            bonus: "计算加成　固定攻击 +892.8",
          },
        },
        data.members[3],
      ],
    });
    expect(data).toEqual(before);
    expect(guideFocus(data, "exact", "short", [])).toEqual({
      lines: [],
      remaining: data,
    });
  });

  it("按所选顺序显示小数阈值，暴伤与暴击可分别前置", () => {
    const data = team(
      member(389, "须佐之男", {
        highestStat: "暴击伤害最高",
        metric: "伤害输出 ≥21800.5",
        ranges: "暴击 28–32%\n暴击伤害 302–340%",
      }),
    );
    const { lines, remaining } = guideFocus(data, "exact", "full", [
      "crit",
      "metric",
      "highestStat",
      "crit",
    ]);
    expect(lines).toEqual([
      { names: "须佐之男", body: "暴击 28–32% · 输出 ≥21800.5 · 暴伤最高" },
    ]);
    expect(remaining.members[1].fields).toEqual({
      ranges: "暴击伤害 302–340%",
    });
  });

  it("合并同一条件的成员，并给无条件的同名角色保留原槽序号", () => {
    const data = team(
      member(591, "雪御前", {
        highestStat: "攻击最高",
        ranges: "暴击 80–220%",
      }),
      empty,
      member(591, "雪御前", { ranges: "暴击 80–220%" }),
      member(591, "雪御前", { metric: "攻击" }),
      member(579, "瑶音紧那罗", { ranges: "暴击 80–220%" }),
      member(1000, "SP紧", { ranges: "暴击 80–220%" }),
    );
    expect(output(data)).toEqual([
      "雪御前① 攻击最高",
      "雪御前①、雪御前②、瑶音紧那罗、SP紧 80暴",
    ]);
  });

  it("以共有闭区间边界串联实际样例 #46，并保留单独的上限分支", () => {
    const data = team(
      member(556, "天照", { ranges: "攻击 9600–21886" }),
      member(579, "瑶音紧那罗", { ranges: "攻击 9100–9600" }),
      member(568, "龙吟铃鹿御前", { ranges: "攻击 8950–9100" }),
      member(555, "渺念萤草", { ranges: "攻击 3135.6–9100" }),
    );
    expect(output(data, "exact")).toEqual([
      "攻击 天照 ≥9600 ≥ SP紧 ≥9100 ≥ SP铃鹿 ≥8950；SP草 ≤9100",
    ]);
    expect(output(data, "original")).toEqual([
      "天照 攻击 9600–21886",
      "SP紧 攻击 9100–9600",
      "SP铃鹿 攻击 8950–9100",
      "SP草 攻击 3135.6–9100",
    ]);
  });

  it("合并实际样例 #76 的生命门槛，防御只属于有该门槛的成员", () => {
    const data = team(
      member(339, "烬天玉藻前", { ranges: "生命 12532.2–15000" }),
      member(586, "云间不见岳", {
        ranges: "生命 15000–85253.8\n防御 1600–3395.3",
      }),
      member(583, "卑弥呼", { ranges: "生命 15000–87304.4" }),
      member(369, "食灵", { ranges: "生命 15000–86393" }),
      member(232, "铁鼠", { ranges: "生命 15000–85709.5" }),
    );
    expect(output(data)).toEqual([
      "生命 SP岳、卑弥呼、食灵、铁鼠 ≥15000 ≥ 烬天玉藻前",
      "SP岳 防御 ≥1600",
    ]);
  });

  it("可归并防御的双方两端，保留定值并拒绝重叠或有歧义的链", () => {
    const one = member(1000, "甲", { ranges: "防御 800.2–1100.4" });
    const two = member(1001, "乙", { ranges: "防御 600.2–800.2" });
    const exact = member(1002, "丙", { ranges: "防御 =800.2" });
    expect(output(team(one, two, exact), "exact")).toEqual([
      "防御 1100.4 ≥ 甲 ≥800.2 ≥ 乙 ≥600.2；丙 =800.2",
    ]);

    const branch = member(1003, "丁", { ranges: "防御 700.5–800.2" });
    const overlap = member(1004, "戊", { ranges: "防御 500.1–850.2" });
    expect(output(team(one, two, exact, branch, overlap), "exact")).toEqual([
      "甲 防御 800.2–1100.4",
      "乙 防御 600.2–800.2",
      "丙 防御 =800.2",
      "丁 防御 700.5–800.2",
      "戊 防御 500.1–850.2",
    ]);
    expect(output(team(one, overlap), "exact")).toEqual([
      "甲 防御 800.2–1100.4",
      "戊 防御 500.1–850.2",
    ]);
  });

  it("从实际样例 #167 只前置数值条件，速度源保留在原始输入", () => {
    const data = team(
      member(597, "葛叶", { ranges: "暴击 98.5–220%", speed: "速度 174–190" }),
      member(350, "蝎女", { ranges: "攻击 141–2200\n生命 1056.3–6000" }),
      member(596, "神无月", { highestStat: "速度最高", speed: "速度 165–170" }),
    );
    expect(output(data)).toEqual([
      "神无月 速度最高",
      "蝎女 攻击 141–2200 · 生命 1056.3–6000",
      "葛叶 98.5暴",
    ]);
    expect(output(data, "exact").slice(-1)[0]).toBe("葛叶 暴击 ≥98.5%");
    expect(output(data, "original").slice(-1)[0]).toBe("葛叶 暴击 98.5–220%");
    const { remaining } = guideFocus(data, "suggested", "short", selection);
    expect(remaining.members[3].fields).toEqual({ speed: "速度 165–170" });
    expect(data.members[3].fields?.highestStat).toBe("速度最高");
  });
});
