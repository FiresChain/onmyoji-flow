import { describe, expect, it } from "vitest";
import { parseGuideDraft } from "@/utils/guideLab/draft";
import { selectGuideExcerpt } from "@/utils/guideLab/draftEditor";
import { examples } from "@/utils/guideLab/examples";

describe("攻略原文定位", () => {
  it("保留全部对局备注与原始段落，遇到下个对局或配装标题停止", () => {
    const first = [
      "【VS 火山】",
      "我方：鬼吞＋奶切",
      "",
      "备注：先补刀。保持血线；先手别开大。",
      "回合二：留疾风。回合三：等对方交技能。",
      "括号和全角空格　（照录）。",
      "最后补充：" + "等机会。".repeat(300),
    ].join("\r\n");
    const second = "vs 离封\n我方：孔雀＋星熊\n最后再开大。";
    const source = [
      "一篇攻略",
      first,
      second,
      "【御魂配置】\n鬼吞：油赤子",
    ].join("\r\n\r\n");
    const draft = parseGuideDraft({
      matchups: [{ condition: "火山" }, { condition: "离封" }],
    });

    expect(
      selectGuideExcerpt(source, draft, { kind: "matchup", index: 0 }),
    ).toBe(first);
    expect(
      selectGuideExcerpt(source, draft, { kind: "matchup", index: 1 }),
    ).toBe(second);
  });

  it("内置多阵容示例保留最后一条备注与独立的御魂属性", () => {
    const source = examples[2].text;
    const draft = parseGuideDraft({
      matchups: [{ condition: "离封" }],
      builds: [{ hero: "鬼王酒吞童子", sets: "油赤子" }],
    });

    expect(
      selectGuideExcerpt(source, draft, { kind: "matchup", index: 0 }),
    ).toBe(source.split("\n御魂", 1)[0]);
    expect(selectGuideExcerpt(source, draft, { kind: "build", index: 0 })).toBe(
      "1. 鬼吞：油赤子，速生生+防御2，速度230+。属性：生命。",
    );
  });

  it("识别带实际配装证据的独立记录", () => {
    const first = "天照带网切\n属性：攻攻暴伤\n备注：建议155速。";
    const source = `${first}\n鬼吞：招财`;
    const draft = parseGuideDraft({
      builds: [
        { hero: "天照", sets: "网切" },
        { hero: "鬼吞", sets: "招财" },
      ],
    });

    expect(selectGuideExcerpt(source, draft, { kind: "build", index: 0 })).toBe(
      first,
    );
  });

  it("编号与无编号配装都保留跨行属性及备注，后接技能时按段落分隔", () => {
    const fast =
      "１、鬼吞（先手）：油赤子\n属性：速生生\n二号位：速度\n\n备注：230速起步。";
    const slow = "星熊：魅妖\n两件套：防御\n补充：不要抢速。";
    const skill =
      "（1）道长：掌中流光＋律令\n适用：火山。\n备注：星熊在场时留技能。";
    const source = `【御魂搭配】\n${fast}\n${slow}\n阴阳师技能选择：\n${skill}\n晴明：言灵·守\n`;
    const draft = parseGuideDraft({
      builds: [
        { hero: "鬼王酒吞童子", sets: "油赤子" },
        { hero: "星熊", sets: "魅妖" },
      ],
      onmyoji: [
        { name: "藤原道长", skills: ["律令"] },
        { name: "晴明", skills: ["言灵·守"] },
      ],
    });

    expect(selectGuideExcerpt(source, draft, { kind: "build", index: 0 })).toBe(
      fast,
    );
    expect(selectGuideExcerpt(source, draft, { kind: "build", index: 1 })).toBe(
      slow,
    );
    expect(
      selectGuideExcerpt(source, draft, { kind: "onmyoji", index: 0 }),
    ).toBe(skill);
    expect(
      selectGuideExcerpt(source, draft, { kind: "onmyoji", index: 1 }),
    ).toBe("晴明：言灵·守");
  });

  it("根据套装和速度区分顺序颠倒的同名配装", () => {
    const source =
      "御魂：鬼吞：火灵，速度至少230.5；鬼吞：火灵，速度210+；鬼吞：油赤子 速度210+";
    const draft = parseGuideDraft({
      builds: [
        { hero: "鬼吞", sets: "油赤子", requirements: [{ value: "速度210+" }] },
        {
          hero: "鬼王酒吞童子",
          sets: "火灵",
          requirements: [{ value: "速度210+" }],
        },
        { hero: "鬼吞", sets: "火灵", requirements: [{ value: "速度≥230.5" }] },
      ],
    });

    const excerpts = draft.builds.map((_, index) =>
      selectGuideExcerpt(source, draft, { kind: "build", index }),
    );
    expect(excerpts).toEqual([
      "鬼吞：油赤子 速度210+",
      "鬼吞：火灵，速度210+；",
      "鬼吞：火灵，速度至少230.5；",
    ]);
    expect(excerpts.every((excerpt) => source.includes(excerpt))).toBe(true);
  });

  it("用阵容区分重复对局条件，用明确的同组条目顺序区分同名同套", () => {
    const source =
      "vs 离封 我方：鬼吞+奶切 备注：先补刀 vs 离封 我方：星熊+孔雀 御魂 鬼吞：招财 备注：先手 鬼吞：招财 备注：后手";
    const draft = parseGuideDraft({
      matchups: [
        { condition: "离封", base: [{ picks: [["星熊"], ["孔雀"]] }] },
        { condition: "离封", base: [{ picks: [["鬼王酒吞童子"], ["奶切"]] }] },
      ],
      builds: [
        { hero: "鬼吞", sets: "招财" },
        { hero: "鬼吞", sets: "招财" },
      ],
    });

    expect(
      selectGuideExcerpt(source, draft, { kind: "matchup", index: 0 }),
    ).toBe("vs 离封 我方：星熊+孔雀");
    expect(
      selectGuideExcerpt(source, draft, { kind: "matchup", index: 1 }),
    ).toBe("vs 离封 我方：鬼吞+奶切 备注：先补刀");
    expect(selectGuideExcerpt(source, draft, { kind: "build", index: 1 })).toBe(
      "鬼吞：招财 备注：后手",
    );
  });

  it("不以相似标题、其他分区或冲突的同名片段代替原文", () => {
    const source =
      "鬼吞：先出手\nvs 真火山 我方：鬼吞+孔雀 备注：用油赤子\n御魂\n鬼吞：招财\n鬼吞：招财\n阴阳师技能\n晴明：守";
    const draft = parseGuideDraft({
      matchups: [
        { condition: "火山", base: [{ picks: [["鬼吞"], ["孔雀"]] }] },
      ],
      builds: [
        { hero: "鬼吞", sets: "招财" },
        { hero: "晴明", sets: "油赤子" },
      ],
      onmyoji: [{ name: "鬼吞", skills: ["招财"] }],
    });

    expect(
      selectGuideExcerpt(source, draft, { kind: "matchup", index: 0 }),
    ).toBe("");
    expect(selectGuideExcerpt(source, draft, { kind: "build", index: 0 })).toBe(
      "",
    );
    expect(selectGuideExcerpt(source, draft, { kind: "build", index: 1 })).toBe(
      "",
    );
    expect(
      selectGuideExcerpt(source, draft, { kind: "onmyoji", index: 0 }),
    ).toBe("");
  });
});
