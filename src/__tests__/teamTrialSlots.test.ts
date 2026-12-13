import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import TeamSlotFields from "@/components/templates/TeamSlotFields.vue";
import TeamSlotStrip from "@/components/templates/TeamSlotStrip.vue";
import type { TeamTemplateData } from "@/types/teamTemplate";
import type { TrialFieldEntry } from "@/types/templateTrial";

const spiritAvatar = "https://onmyoji-assets.fireschain.org/assets/hero.png";
const onmyojiAvatar = "data:image/png;base64,c2FtcGxl";
const rawCode = "example-private-team-code";
const team: TeamTemplateData = {
  teamName: "示例阵容",
  teamDescription: "",
  teamCode: rawCode,
  members: Array.from({ length: 7 }, (_, slot) => ({
    occupied: slot !== 4,
    main: {
      assetId: slot ? "shikigami:1" : "onmyoji:1",
      library: slot ? "shikigami" : "onmyoji",
      name: slot ? "须佐之男" : "晴明",
      avatar: slot ? spiritAvatar : onmyojiAvatar,
    },
    yuhun: [
      {
        assetId: "yuhun:1",
        library: "yuhun",
        avatar: "/assets/yuhun.png",
        name: "狂骨",
      },
    ],
    skill: [],
    yuhunDisabled: slot === 2,
    fields: { metric: "伤害输出 ≥2100000" },
  })),
};

const field = (
  id: string,
  field: string,
  label: string,
  value: string,
  override: Partial<TrialFieldEntry> = {},
): TrialFieldEntry => ({
  id,
  slot: 1,
  field,
  label,
  value,
  original: value,
  visible: true,
  linked: 1,
  editable: true,
  ...override,
});

describe("trial slot navigation", () => {
  it("keeps repeated members separate and supports pointer and keyboard selection", async () => {
    const wrapper = mount(TeamSlotStrip, {
      attachTo: document.body,
      props: { data: team, modelValue: null },
    });
    try {
      const button = (slot: number | "team") =>
        wrapper.get(`button[data-slot="${slot}"]`);
      expect(wrapper.get('[role="toolbar"]').attributes("aria-label")).toBe(
        "阵容槽位",
      );
      expect(button("team").attributes("tabindex")).toBe("0");
      expect(button(0).get("img").attributes("src")).toBe(onmyojiAvatar);
      expect(button(0).find(".team-slot-number").exists()).toBe(false);
      expect(button(1).get("img").attributes("src")).toBe(spiritAvatar);
      expect(button(1).attributes("aria-label")).toContain(
        "1号位，须佐之男，伤害输出",
      );
      expect(button(2).attributes("aria-label")).toBe(
        "2号位，须佐之男，配装关闭",
      );
      expect(button(4).attributes("aria-label")).toBe("4号位，空位");
      expect(button(4).find("img").exists()).toBe(false);

      await button(2).trigger("click");
      expect(wrapper.emitted("update:modelValue")).toEqual([[2]]);
      await wrapper.setProps({ modelValue: 2 });
      expect(button(2).attributes("aria-pressed")).toBe("true");
      await button(2).trigger("keydown", { key: "End" });
      expect(document.activeElement).toBe(button(6).element);
      expect(wrapper.emitted("update:modelValue")).toEqual([[2], [6]]);
      await wrapper.setProps({ modelValue: 6 });
      await button(6).trigger("keydown", { key: "Home" });
      expect(document.activeElement).toBe(button("team").element);
      expect(wrapper.emitted("update:modelValue")).toEqual([[2], [6], [null]]);
    } finally {
      wrapper.unmount();
    }
  });

  it("returns to the team when the current slot disappears", async () => {
    const wrapper = mount(TeamSlotStrip, {
      props: { data: team, modelValue: 6 },
    });
    await wrapper.setProps({
      data: { ...team, members: team.members.slice(0, 6) },
    });
    expect(wrapper.emitted("update:modelValue")).toEqual([[null]]);
    expect(wrapper.get('[data-slot="team"]').attributes("aria-pressed")).toBe(
      "true",
    );
    wrapper.unmount();
  });
});

describe("trial slot fields", () => {
  it("shows grouped trial values and emits stable IDs for repeated bindings", async () => {
    const wrapper = mount(TeamSlotFields, {
      props: {
        data: team,
        slot: 1,
        selectedId: "stat-1",
        entries: [
          field("condition", "speed", "个人速度", "速度 ≥170", {
            visible: false,
            reason: "已合并到配速链",
          }),
          field("suit", "sets", "御魂套装", "狂骨"),
          field("stat-1", "mainStats", "二四六号位", "（攻/速）攻暴/爆伤", {
            linked: 5,
          }),
          field("stat-2", "mainStats", "二四六号位", "主属性 攻/攻/暴伤"),
          field("metric", "metric", "计算指标", "输出 ≥2.1w", {
            reason: "见全队要点",
          }),
          field("other", "metric", "计算指标", "另一个成员的内容", { slot: 2 }),
        ],
      },
    });
    expect(
      wrapper
        .findAll("section")
        .map((section) => section.attributes("aria-label")),
    ).toEqual(["御魂", "主属性", "指标与门槛", "隐藏或缺失字段"]);
    expect(wrapper.get('[data-field-id="suit"] img').attributes("src")).toBe(
      "/assets/yuhun.png",
    );
    expect(
      wrapper.get('[data-field-id="stat-1"]').attributes("aria-pressed"),
    ).toBe("true");
    expect(
      wrapper
        .findAll('[data-field-id="stat-1"] .field-stat')
        .map((entry) => entry.text()),
    ).toEqual(["2 号位攻·速", "4 号位攻", "6 号位暴·暴伤"]);
    expect(wrapper.get(".linked-caption").text()).toContain(
      "一处改动同步 5 位",
    );
    expect(wrapper.get('[data-field-id="stat-2"]').text()).toContain(
      "主属性 攻/攻/暴伤",
    );
    expect(wrapper.get('[data-field-id="metric"] .field-value').text()).toBe(
      "输出 ≥2.1w",
    );
    expect(wrapper.get('[data-field-id="metric"] .field-hint').text()).toBe(
      "见全队要点",
    );
    expect(wrapper.find('[data-field-id="condition"]').exists()).toBe(false);
    expect(wrapper.find('[data-field-id="other"]').exists()).toBe(false);
    await wrapper.get('[data-field-id="stat-2"]').trigger("click");
    expect(wrapper.emitted("select")).toEqual([["stat-2"]]);
    wrapper.unmount();
  });

  it("labels verified suits and preserves hidden image rows as selectable recovery paths", async () => {
    const member = {
      ...team.members[1],
      yuhun: [
        team.members[1].yuhun[0],
        { assetId: "yuhun:2", library: "yuhun" as const, name: "鬼灵歌伎" },
        { assetId: "yuhun:3", library: "yuhun" as const, name: "候选套装" },
      ],
      suitCounts: { "yuhun:1": 4, "yuhun:2": 2 } as const,
    };
    const wrapper = mount(TeamSlotFields, {
      props: {
        data: { ...team, members: [team.members[0], member] },
        slot: 1,
        entries: [
          field("text", "sets", "御魂套装", "狂歌"),
          field("icon-1", "yuhun-0", "御魂图标 1", "狂骨"),
          field("icon-2", "yuhun-1", "御魂图标 2", "", {
            original: "鬼灵歌伎",
            visible: false,
            reason: "仅显示套装文字",
          }),
          field("icon-3", "yuhun-2", "御魂图标 3", "候选套装"),
          field("icon-4", "yuhun-3", "御魂图标 4", "", {
            visible: false,
            reason: "码中未填写",
          }),
        ],
      },
    });
    expect(wrapper.get('[data-field-id="icon-1"] .field-label').text()).toBe(
      "4件套",
    );
    expect(wrapper.get('[data-field-id="icon-3"] .field-label').text()).toBe(
      "御魂图标 3",
    );
    expect(wrapper.get('[data-field-id="text"] .field-hint').text()).toBe(
      "2件套 · 鬼灵歌伎",
    );
    const disclosure = wrapper.get(
      'section[aria-label="隐藏或缺失字段"] button',
    );
    expect(disclosure.attributes("aria-expanded")).toBe("false");
    expect(wrapper.find('[data-field-id="icon-4"]').exists()).toBe(false);
    await disclosure.trigger("click");
    expect(disclosure.attributes("aria-expanded")).toBe("true");
    expect(wrapper.get('[data-field-id="icon-2"]').text()).toContain(
      "仅显示套装文字",
    );
    await wrapper.get('[data-field-id="icon-4"]').trigger("click");
    expect(wrapper.emitted("select")).toEqual([["icon-4"]]);
    await disclosure.trigger("click");
    await wrapper.setProps({ selectedId: "icon-2" });
    expect(disclosure.attributes("aria-expanded")).toBe("true");
    expect(wrapper.get('[data-field-id="icon-2"] .field-label').text()).toBe(
      "2件套",
    );
    wrapper.unmount();
  });

  it("shows the QR field as a status and keeps the raw code out of the list", () => {
    const wrapper = mount(TeamSlotFields, {
      props: {
        data: team,
        slot: null,
        entries: [
          field("qr", "teamQr", "阵容二维码", rawCode, {
            slot: null,
            icon: onmyojiAvatar,
          }),
          field(
            "description",
            "teamDescription",
            "阵容说明",
            `试排${rawCode}`,
            { slot: null },
          ),
        ],
      },
    });
    expect(wrapper.get('[data-field-id="qr"]').text()).toContain(
      "已生成二维码",
    );
    expect(wrapper.find("img").exists()).toBe(false);
    expect(wrapper.html()).not.toContain(rawCode);
    wrapper.unmount();
  });
});
