import { mount } from "@vue/test-utils";
import { ElInputNumber } from "element-plus";
import { nextTick, reactive } from "vue";
import { expect, it } from "vitest";
import FormationAssetPicker from "@/components/common/FormationAssetPicker.vue";
import GuideDraftConfig from "@/components/guideLab/GuideDraftConfig.vue";
import FormationPanelConditions from "@/components/templates/FormationPanelConditions.vue";
import { guideBuildSummary } from "@/utils/guideLab/buildSummary";
import { readGuideRange } from "@/utils/guideLab/buildFields";
import { blankBuild } from "@/utils/guideLab/draftEditor";
import { formationStats } from "@/utils/formationStats";

it("斗技配装通过统一控件设置套装和下限，保留未改动的原文", async () => {
  const suits = [
    { name: "招财猫", shortName: "招财", id: "300030", type: "PVP" },
    { name: "魅妖", shortName: "魅妖", id: "300031", type: "PVP" },
    { name: "鬼灵歌伎", shortName: "歌伎", id: "300032", type: "PVE" },
  ].map((suit) => ({ ...suit, library: "yuhun" as const, avatar: "" }));
  const original = [
    { kind: "hard", value: "暴击：90% 到 100%（适用低分段）" },
    { kind: "hard", value: "攻击：8000~9000" },
    { kind: "relative", value: "速度比鬼吞慢" },
  ];
  const build = reactive({
    ...blankBuild(),
    metric: "速度",
    sets: "招财",
    twoPiece: "散件防御优先",
    requirements: original.map((item) => ({ ...item })),
  });
  const wrapper = mount(GuideDraftConfig, {
    props: { heroes: [], suits, modelValue: build },
    global: { stubs: { FormationAssetPicker: true } },
  });
  try {
    const four = wrapper.get('[aria-label="四件套（多选为任选）"]');
    const picker = () => wrapper.getComponent(FormationAssetPicker);
    expect(four.text()).toContain("招财猫");
    expect(four.find("input").exists()).toBe(false);
    await four.get('button[aria-haspopup="dialog"]').trigger("click");
    expect(picker().props("items")).toEqual([suits[1]]);
    picker().vm.$emit("select", suits[1]);
    picker().vm.$emit("close");
    await nextTick();
    expect(build.sets).toBe("招财或魅妖");
    await four.get('button[aria-label="移除招财猫"]').trigger("click");
    expect(build.sets).toBe("魅妖");

    const two = wrapper.get('[aria-label="两件套（多选为任选）"]');
    expect(two.find("input").exists()).toBe(false);
    expect(two.text()).toContain("散件防御优先");
    await two.get('button[aria-label="清除两件套原文"]').trigger("click");
    await two.get('button[aria-haspopup="dialog"]').trigger("click");
    expect(picker().props("items")).toEqual(suits);
    picker().vm.$emit("select", suits[2]);
    picker().vm.$emit("close");
    await nextTick();
    expect(build.twoPiece).toBe("鬼灵歌伎");

    const panel = wrapper.getComponent(FormationPanelConditions);
    const [speed] = formationStats;
    panel.vm.$emit("add:range", speed);
    await nextTick();
    await panel.get('input[aria-label="速度下限"]').setValue("190.5");
    await panel.get('input[aria-label="速度上限"]').setValue("220");
    expect(guideBuildSummary(build)).toBe("速度 ≥190.5 · 魅妖");
    await panel.get('button[aria-label="移除速度范围"]').trigger("click");
    panel.getComponent(ElInputNumber).vm.$emit("update:modelValue", 200);
    await nextTick();
    expect(guideBuildSummary(build)).toBe("速度 ≥200 · 魅妖");
    expect(build.requirements).toEqual([
      ...original,
      { kind: "hard", value: "指标下限 ≥ 200" },
    ]);
    expect(
      panel.get<HTMLInputElement>('input[aria-label="攻击下限"]').element.value,
    ).toBe("8000");
    expect(wrapper.find(".requirement-row input, textarea").exists()).toBe(
      false,
    );
    expect(wrapper.text()).not.toMatch(
      /新增要求|填写原文|编辑原文|适用低分段|速度比鬼吞慢/,
    );
  } finally {
    wrapper.unmount();
  }
});

it("导入速度简写时将明确下限交给范围控件，建议和速度关系仍用原文", () => {
  for (const value of ["速度230+", "速度至少230", "总速230以上"])
    expect(readGuideRange(value)).toMatchObject({
      stat: "speed",
      min: 230,
      max: "",
    });
  for (const value of [
    "速度建议230+",
    "速度快于鬼吞",
    "速度超过230",
    "速度230+，抢速局适用",
  ])
    expect(readGuideRange(value)).toBeNull();
});
