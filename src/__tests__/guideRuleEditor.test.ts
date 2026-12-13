import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import TeamPresentationOptions from "@/components/templates/TeamPresentationOptions.vue";
import GuideRuleEditor from "@/components/templates/GuideRuleEditor.vue";
import { createLegacyTemplates } from "./fixtures/legacyTemplates";
import type { GuidePresentation, TeamTemplateData } from "@/types/teamTemplate";

const sample: TeamTemplateData = {
  teamCode: "",
  teamName: "试套样例",
  teamDescription: "",
  members: [
    ["晴明", ""],
    ["须佐之男", "狂骨\n鬼灵歌伎"],
    ["山兔", "狂骨/针女\n荒骷髅"],
    ["食灵", "火灵\n效果命中两件套"],
    ["卑弥呼", "海月火玉\n荒骷髅\n狂骨"],
    ["天照", "狂骨\n鬼灵歌伎"],
  ].map(([name, sets], index) => ({
    occupied: true,
    main: {
      name,
      library: index ? "shikigami" : "onmyoji",
      assetId: String(index),
    },
    fields: { sets },
    yuhun: [],
    skill: [],
  })),
};

function editor(modelValue: GuidePresentation = {}, data?: TeamTemplateData) {
  const { graph } = createLegacyTemplates().find(
    ({ id }) => id === "builtin-brief",
  )!;
  const wrapper = mount(TeamPresentationOptions, {
    props: {
      data,
      graph,
      modelValue,
      "onUpdate:modelValue": (value) => wrapper.setProps({ modelValue: value }),
    },
  });
  return wrapper;
}

describe("自定义展示规则", () => {
  it("fills exact live choices and protects existing aliases from invalid edits", async () => {
    const wrapper = editor({ names: "short" }, sample);
    const [heroes, suits] = wrapper.findAll(".rule-group");
    const liveOptions = (group: typeof heroes) =>
      group
        .findAll<HTMLOptionElement>('optgroup[label="本队"] option')
        .map(({ element }) => element.value);

    expect(liveOptions(heroes)).toEqual([
      "须佐之男",
      "山兔",
      "食灵",
      "卑弥呼",
      "天照",
    ]);
    expect(liveOptions(suits)).toEqual(["狂骨\n鬼灵歌伎"]);
    const [source, alias] =
      heroes.findAll<HTMLInputElement>('input[type="text"]');
    await heroes.get("select").setValue("须佐之男");
    expect(source.element.value).toBe("须佐之男");
    await alias.setValue("须佐");
    await heroes.get(".rule-save").trigger("click");

    await heroes.get("select").setValue("山兔");
    await alias.setValue("须佐");
    await heroes.get(".rule-save").trigger("click");
    expect(heroes.get('[role="alert"]').text()).toBeTruthy();
    expect(source.element.value).toBe("山兔");
    expect(wrapper.props("modelValue").rules).toEqual({
      heroes: { 须佐之男: "须佐" },
    });

    await alias.setValue("<b>");
    await heroes.get(".rule-save").trigger("click");
    expect(heroes.get('[role="alert"]').text()).toBeTruthy();
    expect(wrapper.emitted("update:modelValue")).toHaveLength(1);

    await suits.get("select").setValue("狂骨\n鬼灵歌伎");
    const [first, second, suitAlias] =
      suits.findAll<HTMLInputElement>('input[type="text"]');
    expect([first.element.value, second.element.value]).toEqual([
      "狂骨",
      "鬼灵歌伎",
    ]);
    await suitAlias.setValue("狂歌");
    await suits.get(".rule-save").trigger("click");
    expect(wrapper.props("modelValue").rules?.suits).toEqual({
      "狂骨\n鬼灵歌伎": "狂歌",
    });
    wrapper.unmount();
  });

  it("allows manual aliases without data and removes the optional rules when empty", async () => {
    const wrapper = editor({ names: "full", details: "team" });
    const heroes = wrapper.findAll(".rule-group")[0];
    const [source, alias] = heroes.findAll('input[type="text"]');
    expect(heroes.text()).toContain("当前显示全名");
    await source.setValue("伊邪那美");
    await alias.setValue("美神");
    await heroes.get(".rule-save").trigger("click");
    expect(wrapper.props("modelValue").rules?.heroes).toEqual({
      伊邪那美: "美神",
    });

    await heroes.get('[aria-label="修改式神简称 伊邪那美"]').trigger("click");
    await alias.setValue("那美");
    await alias.trigger("keydown.enter");
    expect(wrapper.props("modelValue").rules?.heroes).toEqual({
      伊邪那美: "那美",
    });
    await heroes.get('[aria-label="移除式神简称 伊邪那美"]').trigger("click");
    expect(wrapper.props("modelValue")).toStrictEqual({
      names: "full",
      details: "team",
      rules: undefined,
    });
    wrapper.unmount();
  });

  it("shows focused hidden fields, pauses rules for original mode, and resets only custom rules", async () => {
    const wrapper = editor({
      names: "short",
      details: "focus",
      focus: ["metric"],
    });
    const rules = wrapper.getComponent(GuideRuleEditor);
    const [bounds, crit] = rules.findAll(".rule-group")[2].findAll("select");
    await bounds.setValue("full");
    await crit.setValue("numeric");
    await rules.get('[aria-label="深紫"]').trigger("click");
    const hideMetric = rules
      .findAll(".rule-checks label")
      .find((label) => label.text() === "评分及其他门槛")!;
    await hideMetric.get("input").setValue(false);
    expect(wrapper.get('[aria-label="评分门槛（已隐藏）"]').text()).toContain(
      "已隐藏",
    );
    expect(rules.get(".rule-order").text()).toContain("2. 全队要点");
    await rules.get('[aria-label="上移全队要点"]').trigger("click");
    expect(rules.get(".rule-order").text()).toContain("1. 全队要点");
    expect(wrapper.props("modelValue").rules).toEqual({
      bounds: "full",
      crit: "numeric",
      highlight: "#783f91",
      hidden: ["metric"],
      order: ["summary", "speed", "members"],
    });

    const mode = wrapper.get(".presentation-fields select");
    await mode.setValue("original");
    expect(rules.get<HTMLFieldSetElement>("fieldset").element.disabled).toBe(
      true,
    );
    expect(rules.text()).toContain("原始明细暂停应用自定义规则");
    expect(wrapper.get('[aria-label="评分门槛"]').text()).not.toContain(
      "已隐藏",
    );
    await mode.setValue("exact");
    await rules.get(".rule-reset").trigger("click");
    expect(wrapper.props("modelValue")).toStrictEqual({
      names: "short",
      mode: "exact",
      details: "focus",
      focus: ["metric"],
      rules: undefined,
    });
    wrapper.unmount();
  });
});
