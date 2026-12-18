import { expect, it } from "vitest";
import {
  effectIdFor,
  effectLabel,
  mainStatFor,
  mainStatLabel,
  metricIdFor,
  metricLabel,
} from "@/utils/formationDictionary";

it("uses the public metric IDs for full labels and unambiguous aliases", () => {
  const labels = [
    "伤害输出",
    "效果命中",
    "效果抵抗",
    "生命",
    "攻击",
    "防御",
    "速度",
    "暴击",
    "暴击伤害",
    "治疗量",
    "命抗双修",
    "防御输出",
  ];
  for (const [index, label] of labels.entries()) {
    expect(metricLabel(index + 1)).toBe(label);
    expect(metricIdFor(label)).toBe(index + 1);
  }
  expect(
    ["伤害", "命中", "抵抗", " 速 ", "暴击率", "爆伤"].map(metricIdFor),
  ).toEqual([1, 2, 3, 7, 8, 9]);
  expect([null, "不限", "速度230+", "伤害或防御"].map(metricIdFor)).toEqual([
    null,
    null,
    null,
    null,
  ]);
  expect(metricLabel(0)).toBeUndefined();
});

it("resolves main stats only on legal positions", () => {
  expect(mainStatFor(2, "速")).toBe("speed");
  expect(mainStatFor(2, "攻击％")).toBe("attackPercent");
  expect(mainStatFor(4, "命中")).toBe("effectHit");
  expect(mainStatFor(4, "抵")).toBe("effectResist");
  expect(mainStatFor(4, "抗")).toBe("effectResist");
  expect(mainStatFor(6, "生命加成")).toBe("hpPercent");
  expect(mainStatFor(6, "critDamage")).toBe("critDamage");
  expect(mainStatFor(6, "暴伤")).toBe("critDamage");
  expect(mainStatFor(4, "speed")).toBeUndefined();
  expect(mainStatFor(6, "命中")).toBeUndefined();
  expect(mainStatLabel(4, "effectResist")).toBe("抗");
  expect(mainStatLabel(6, "critDamage")).toBe("爆伤");
  expect(mainStatLabel(2, "critDamage")).toBeUndefined();
});

it("handles two-piece effect IDs including zero and rejects unrelated text", () => {
  const labels = [
    "攻击加成",
    "暴击",
    "暴击伤害",
    undefined,
    "效果命中",
    "效果抵抗",
    "生命加成",
    "防御加成",
  ];
  for (const [id, label] of labels.entries()) {
    expect(effectLabel(id)).toBe(label);
    if (label) expect(effectIdFor(label)).toBe(id);
  }
  expect(effectIdFor("攻击2")).toBe(0);
  for (const text of ["防御", "防御2", "防御两件套", "防御 ２件套"])
    expect(effectIdFor(text)).toBe(7);
  for (const text of ["速度", "生命最高", "散件防御优先", "防御输出"])
    expect(effectIdFor(text)).toBeUndefined();
});
