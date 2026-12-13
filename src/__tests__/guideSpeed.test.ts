import { describe, expect, it } from "vitest";
import type { TeamTemplateData } from "@/types/teamTemplate";
import { guideSpeed, speedMembers } from "@/utils/guideSpeed";
import { memberSpeedLabels } from "@/utils/guidePhrases";

const makeData = (
  rows: {
    name: string;
    speed?: string;
    highest?: string;
    disabled?: boolean;
    occupied?: boolean;
    enabled?: boolean;
  }[],
): TeamTemplateData => ({
  teamName: "测试",
  teamDescription: "",
  teamCode: "",
  members: [
    { occupied: true, main: null, yuhun: [], skill: [] },
    ...rows.map((row, index) => ({
      occupied: row.occupied ?? true,
      yuhunDisabled: row.disabled,
      speedTargetEnabled: row.enabled,
      main: {
        assetId: `shikigami:${index}`,
        library: "shikigami" as const,
        name: row.name,
        avatar: "",
      },
      yuhun: [],
      skill: [],
      fields: { speed: row.speed, highestStat: row.highest },
    })),
  ],
});

const same = (name: string) => name;

describe("guideSpeed", () => {
  it("omits only the natural floor and keeps a common tail without repeating its cap", () => {
    const data = makeData([
      { name: "天照", speed: "速度 152–284" },
      { name: "SP紧", speed: "速度 142–280" },
      { name: "不见岳", speed: "速度 115–128" },
      { name: "因幡", speed: "速度 113–128" },
    ]);
    ["556", "579", "379", "372"].forEach(
      (id, i) => (data.members[i + 1].main!.assetId = "shikigami:" + id),
    );
    const original = JSON.stringify(data);
    expect(memberSpeedLabels(data).slice(1)).toEqual([
      "速度 ≥152",
      "速度 ≥142",
      "速度 ≤128",
      "速度 ≤128",
    ]);
    expect(guideSpeed(data, "exact", same).text).toBe(
      "天照（≥152）、SP紧（≥142） > 128 ≥ 不见岳、因幡",
    );
    expect(guideSpeed(data, "suggested", same).text).toBe(
      "天照 > 152 > SP紧 > 142 > 其他",
    );
    expect(JSON.stringify(data)).toBe(original);
  });

  it("keeps a dynamic bound when both the numeric lower bound and upper bound can be omitted", () => {
    const data = makeData([
      { name: "神无月", speed: "速度 165–170", highest: "速度最高" },
      { name: "因幡", speed: "速度 113–124" },
      { name: "寻香行", speed: "速度 163–170" },
    ]);
    data.members[2].main!.assetId = "372";
    expect(memberSpeedLabels(data)[2]).toBe("慢于神无月");
    expect(guideSpeed(data, "exact", same).text).toBe(
      "神无月（165–170） > 因幡、寻香行（≥163）",
    );
    expect(guideSpeed(data, "suggested", same)).toMatchObject({
      text: "神无月（165–170） > 因幡、寻香行（≥163）",
      note: "因幡、寻香行先后未定",
      inferred: false,
    });
    data.members[3].fields!.speed = "速度 163–282";
    expect(guideSpeed(data, "suggested", same).note).toContain("因幡 < 神无月");
  });

  it("drops a full default interval without hiding an explicit exact or fractional limit", () => {
    const data = makeData([{ name: "因幡", speed: "速度 113–278" }]);
    data.members[1].main!.assetId = "372";
    expect(memberSpeedLabels(data)[1]).toBeUndefined();
    expect(guideSpeed(data, "suggested", same).text).toBe("");
    data.members[1].fields!.speed = "速度 =113";
    expect(memberSpeedLabels(data)[1]).toBe("速度 =113");
    data.members[1].fields!.speed = "速度 113.5–124";
    expect(memberSpeedLabels(data)[1]).toBe("速度 113.5–124");
    data.members[1].fields!.speed = "速度 113–121.4";
    expect(memberSpeedLabels(data)[1]).toBe("速度 ≤121.4");
    expect(guideSpeed(data, "suggested", same).text).toBe("因幡（≤121.4）");
    data.members[1].main!.assetId = "custom:372";
    expect(memberSpeedLabels(data)[1]).toBe("速度 113–121.4");
  });

  it("shortens only an ID-matched ceiling, without changing the input or sorting bounds", () => {
    const data = makeData([
      { name: "天照", speed: "速度 152.5–284" },
      { name: "雪御前", speed: "速度 173–284" },
      { name: "须佐之男", speed: "速度 178–275" },
      { name: "山兔", speed: "速度 135–177" },
      { name: "天照", speed: "速度 152–284" },
    ]);
    ["shikigami:556", "591", "389", "237", "custom:556"].forEach((id, i) => {
      data.members[i + 1].main!.assetId = id;
    });
    const before = JSON.stringify(data);
    expect(memberSpeedLabels(data, same).slice(1)).toEqual([
      "速度 ≥152.5",
      "速度 173–284",
      "速度 178–275",
      "速度 135–177",
      "速度 152–284",
    ]);
    const exact = guideSpeed(data, "exact", same).text;
    expect(exact).toContain("天照①（≥152.5）");
    expect(exact).toContain("天照②（152–284）");
    expect(exact).toContain("雪御前（173–284）");
    expect(speedMembers(data, same)[0].max).toBe(284);
    expect(JSON.stringify(data)).toBe(before);
  });

  it("uses awakened speed and keeps fixed speeds and real dynamic constraints", () => {
    const data = makeData([
      { name: "甲", speed: "速度 160–287" },
      { name: "乙", speed: "速度 =284" },
      { name: "SP铃鹿", speed: "速度 193–282", highest: "速度最高" },
      { name: "卑弥呼", speed: "速度 190–284" },
    ]);
    ["202", "556", "568", "583"].forEach((id, i) => {
      data.members[i + 1].main!.assetId = id;
    });
    expect(memberSpeedLabels(data, same).slice(1)).toEqual([
      "速度 ≥160",
      "速度 =284",
      "速度 ≥193",
      "190≤速<SP铃鹿",
    ]);
    const result = guideSpeed(data, "exact", same);
    expect(result.text).toContain("SP铃鹿（≥193） > 卑弥呼（≥190）");
    expect(result.note).toContain("乙（=284）");
  });

  it("suggests a feasible #44 split while preserving the original ranges in exact mode", () => {
    const data = makeData([
      { name: "天照", speed: "速度 152–284", highest: "攻击最高" },
      { name: "瑶音紧那罗", speed: "速度 142–280" },
      { name: "不见岳", speed: "速度 115–128" },
      { name: "因幡辉夜姬", speed: "速度 113–128" },
      { name: "梦引蝴蝶精", speed: "速度 113–128" },
    ]);
    expect(
      guideSpeed(data, "suggested", (name) =>
        name === "瑶音紧那罗" ? "SP紧" : name,
      ),
    ).toMatchObject({ text: "天照 > 152 > SP紧 > 142 > 其他", inferred: true });
    const exact = guideSpeed(data, "exact", same);
    expect(exact.inferred).toBe(false);
    expect(exact.text).toContain("152–284");
    expect(exact.text).toContain("142–280");
    expect(exact.text).toContain("128");
  });

  it("propagates the latest marked speed to every enabled follower without using their raw upper bounds", () => {
    const data = makeData([
      { name: "伊邪那美", speed: "速度 175–281", highest: "速度最高" },
      { name: "雪御前", speed: "速度 173–282", highest: "攻击最高" },
      { name: "思金神" },
      { name: "因幡辉夜姬" },
    ]);
    const exact = guideSpeed(data, "exact", (name) =>
      name === "伊邪那美" ? "那美" : name,
    );
    expect(exact.text).toContain("那美（175–281） > 雪御前（≥173）");
    expect(exact.text).not.toContain("282");
    expect(exact.text).toContain("思金神");
    expect(exact.inferred).toBe(false);
    expect(
      guideSpeed(data, "suggested", (name) =>
        name === "伊邪那美" ? "那美" : name,
      ),
    ).toMatchObject({ text: "那美 > 175 > 雪御前 > 173", inferred: true });
  });

  it("keeps #167 left-side ranges independent and applies the mark only to slots on its right", () => {
    const data = makeData([
      { name: "葛叶", speed: "速度 174–190" },
      { name: "蝎女", speed: "速度 190–193" },
      { name: "神无月", speed: "速度 165–170", highest: "速度最高" },
      { name: "寻香行", speed: "速度 163–170" },
      { name: "因幡辉夜姬", speed: "速度 113–124" },
    ]);
    const result = guideSpeed(data, "exact", same);
    expect(result.text).toContain(
      "蝎女（190–193） ≥ 葛叶（174–190） > 神无月（165–170）",
    );
    expect(result.text).toContain("寻香行（≥163）、因幡辉夜姬（≥113）");
    expect(result.text).not.toContain("124");
    expect(result.inferred).toBe(false);
    expect(guideSpeed(data, "suggested", same).inferred).toBe(false);
  });

  it("keeps every threshold in #84 even when display order differs from source slots", () => {
    const data = makeData([
      { name: "晨晖惠比寿", speed: "速度 198–280" },
      { name: "须佐之男", speed: "速度 178–190" },
      { name: "龙吟铃鹿御前", speed: "速度 195–198" },
      { name: "卑弥呼", speed: "速度 190–195" },
      { name: "食灵", speed: "速度 109–178" },
    ]);
    const short = (name: string) =>
      ({
        晨晖惠比寿: "SP惠比寿",
        龙吟铃鹿御前: "SP铃鹿",
        须佐之男: "须佐",
      })[name as "晨晖惠比寿" | "龙吟铃鹿御前" | "须佐之男"] ?? name;
    expect(guideSpeed(data, "suggested", short).text).toBe(
      "SP惠比寿 > 198 > SP铃鹿 > 195 > 卑弥呼 > 190 > 须佐 > 178 > 食灵",
    );
  });

  it("collapses an equal-cap tail and keeps repeated candidates distinct", () => {
    const data = makeData([
      { name: "祸津神", speed: "速度 135–281" },
      { name: "须佐之男", speed: "速度 128–135" },
      { name: "梦引蝴蝶精", speed: "速度 113–128" },
      { name: "因幡辉夜姬", speed: "速度 113–128" },
      { name: "不见岳", speed: "速度 115–128" },
    ]);
    const short = (name: string) => (name === "须佐之男" ? "须佐" : name);
    expect(guideSpeed(data, "suggested", short).text).toBe(
      "祸津神 > 135 > 须佐 > 128 > 其他",
    );
    data.members[1].main!.name = "须佐之男";
    data.members[1].fields!.speed = "速度 131–277";
    data.members[2].fields!.speed = "速度 128–131";
    expect(guideSpeed(data, "suggested", short).text).toBe(
      "须佐① > 131 > 须佐② > 128 > 其他",
    );
  });

  it("offers a multi-mark chain and excludes targets explicitly disabled for speed", () => {
    const data = makeData([
      { name: "山兔", speed: "速度 173–280", highest: "速度最高" },
      { name: "丑时之女", speed: "速度 135–282", highest: "速度最高" },
      { name: "铁鼠", speed: "速度 128–173" },
      { name: "天照", speed: "速度 122–128", highest: "速度最高" },
      { name: "蟹姬", enabled: false },
    ]);
    const result = guideSpeed(data, "suggested", same);
    expect(result.inferred).toBe(false);
    expect(result.text).toContain("山兔（173–280） > 丑时之女（≥135）");
    expect(result.text).toContain("铁鼠（≥128）、天照（≥122）");
    expect(result.text + result.note).not.toContain("蟹姬");
    expect(result.text + result.note).not.toContain("282");
  });

  it("suggests a single leader above 128 and leaves empty input blank", () => {
    const data = makeData([
      { name: "天照", speed: "速度 128–284" },
      { name: "须佐", speed: "速度 112–128" },
      { name: "鬼吞", speed: "速度 109–128" },
      { name: "因幡", speed: "速度 113–128" },
      { name: "SP铃鹿", speed: "速度 117–128" },
    ]);
    expect(guideSpeed(data, "suggested", same)).toMatchObject({
      text: "天照 > 128 > 其他",
      note: "",
      inferred: true,
    });
    data.members[2].yuhunDisabled = true;
    expect(guideSpeed(data, "suggested", same).text).not.toContain("其他");
    expect(guideSpeed(makeData([{ name: "甲" }]), "exact", same)).toEqual({
      text: "",
      note: "",
      inferred: false,
    });
  });

  it("skips disabled values, preserves repeated slots and does not guess missing ranges", () => {
    const data = makeData([
      {
        name: "甲",
        speed: "速度 160–180",
        highest: "速度最高",
        disabled: true,
      },
      { name: "乙", speed: "速度 140.5–150.5" },
      { name: "乙", speed: "速度 130.25–145.75" },
      { name: "丙" },
      { name: "丁", speed: "速度 1–999", occupied: false },
    ]);
    const result = guideSpeed(data, "exact", same);
    expect(result.text).toContain("乙①（140.5–150.5）");
    expect(result.text).toContain("乙②（130.25–145.75）");
    expect(result.text).not.toContain("甲");
    expect(result.text).not.toContain("999");
    expect(result.note).toBe("");
  });
});
