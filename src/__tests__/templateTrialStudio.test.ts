import { mount } from "@vue/test-utils";
import { computed, defineComponent, ref } from "vue";
import { describe, it, expect } from "vitest";
import TemplateTrialStudio from "@/components/templates/TemplateTrialStudio.vue";
import { createMoon } from "@/configs/originals/moon";
import { createSakura } from "@/configs/originals/sakura";
import {
  captureTeamTemplate,
  instantiateTeamTemplate,
  cloneTemplateValue,
} from "@/utils/teamTemplate";
import { trialEntries, trialPeers } from "@/utils/trialFields";
import type {
  TeamTemplate,
  TeamTemplateData,
  GuidePresentation,
} from "@/types/teamTemplate";
import { resolvePresentation } from "@/utils/guidePresentation";

const sample: TeamTemplateData = {
  teamCode: "#TA#not-for-view",
  teamQr: "data:image/png;base64,DO-NOT-SHOW",
  teamName: "试套",
  teamDescription: "",
  members: ["晴明", "天照", "瑶音紧那罗", "山兔", "山兔", "食灵"].map(
    (name, i) => ({
      main: { assetId: String(i), name, library: i ? "shikigami" : "onmyoji" },
      occupied: true,
      skill: [],
      yuhun: [],
      fields:
        i === 0
          ? { skills: "言灵·星" }
          : i === 1
            ? {
                speed: "速度 152–284",
                metric: "伤害输出",
                highestStat: "攻击最高",
                sets: "隐念\n鬼灵歌伎",
                mainStats: "攻攻暴/爆伤",
                ranges: "暴击 100–220%\n攻击 9600–21886",
              }
            : { metric: "攻击", sets: "隐念\n荒骷髅", speed: "速度 114–128" },
    }),
  ),
};

function createRepeatedTemplate() {
  const design = createMoon(6);
  const prototype = design.graph.nodes.find((node) => {
    const binding = node.properties.templateBinding;
    return binding?.kind === "member" && binding.slot === 1;
  })!;
  return captureTeamTemplate(
    "竖排原型",
    design.graph,
    design.repeatRules,
    "fixture-vertical-repeat",
    {
      mode: "repeat",
      direction: "vertical",
      gap: 12,
      prototypeGroupId: prototype.id,
    },
    design.presentation,
  );
}

function preview(template: TeamTemplate, data = sample) {
  const origins = new Map<string, string>();
  const result = instantiateTeamTemplate(
    template,
    data,
    undefined,
    undefined,
    origins,
  );
  return {
    result,
    origins,
    entries: trialEntries(
      template.graph,
      result.graph,
      data,
      origins,
      resolvePresentation(template.graph, template.presentation),
    ),
  };
}
function studio(template: TeamTemplate, input = sample) {
  const draft = ref(cloneTemplateValue(template.graph));
  const preferences = ref<GuidePresentation>(
    cloneTemplateValue(template.presentation ?? {}),
  );
  const current = computed(() =>
    preview(
      {
        ...template,
        graph: draft.value,
        presentation: preferences.value,
      },
      input,
    ),
  );
  const wrapper = mount(
    defineComponent({
      components: { TemplateTrialStudio },
      setup: () => ({ draft, preferences, current, data: input }),
      template: `<TemplateTrialStudio v-model:draft="draft" v-model:preferences="preferences" :graph="current.result.graph" :data="data" :origins="current.origins"/>`,
    }),
  );
  return { wrapper, draft, preferences, current };
}
describe("按阵容试套", () => {
  it("keeps references stable through fresh IDs, automatic seventh columns and repeated prototypes", () => {
    const data = { ...sample, members: [...sample.members, sample.members[4]] };
    for (const t of [createRepeatedTemplate(), createSakura(6)]) {
      const a = preview(t, data),
        b = preview(t, data);
      const last = a.entries.find((e) => e.slot === 6 && e.field === "sets")!;
      const first = a.entries.find((e) => e.slot === 1 && e.field === "sets")!;
      const corresponding = b.entries.find((e) => e.id === last.id)!;
      expect(last.previewId).not.toBe(corresponding.previewId);
      expect(last.sourceId).toBe(
        a.entries.find((e) => e.slot === 5 && e.field === "sets")!.sourceId,
      );
      expect(last.linked).toBe(t.memberLayout?.mode === "repeat" ? 6 : 2);
      expect(last.original).toContain("荒骷髅");
      expect(last.value).toBe("隐荒");
      expect(trialPeers(a.entries, last, t.graph)).toEqual([]);
      expect(first.linked).toBe(t.memberLayout?.mode === "repeat" ? 6 : 1);
      expect(JSON.stringify(a.entries)).not.toMatch(/DO-NOT-SHOW|#TA#/);
      expect(JSON.stringify(a.result.graph)).not.toContain("sourceId");
    }
  });
  it("does not broadcast to another copy of a duplicated field, and excludes the onmyoji", () => {
    const t = createSakura(6);
    const copy = cloneTemplateValue(
      t.graph.nodes.find((n) => {
        const b = n.properties.templateBinding;
        return b?.kind === "display" && b.slot === 2 && b.field === "name";
      })!,
    );
    copy.id = "second-label";
    t.graph.nodes.push(copy);
    const { entries } = preview(t);
    const peers = trialPeers(
      entries,
      entries.find((e) => e.field === "name" && e.slot === 1)!,
      t.graph,
    );
    expect(peers.map((n) => n.properties.templateBinding)).toEqual(
      [3, 4, 5].map((slot) => ({ kind: "display", slot, field: "name" })),
    );
    expect(
      trialPeers(
        entries,
        entries.find((e) => e.sourceId === copy.id)!,
        t.graph,
      ),
    ).toEqual([]);
  });
  it("changes the team's suit display from an icon and returns to that member’s text without losing source data", async () => {
    const input = cloneTemplateValue(sample);
    input.members[1].yuhun = ["隐念", "鬼灵歌伎"].map((name, i) => ({
      assetId: "yuhun:" + i,
      library: "yuhun",
      name,
      avatar: "local.png",
    }));
    const { wrapper, current, preferences } = studio(createSakura(6), input);
    await wrapper
      .findAll(".field-row")
      .find((r) => r.text().includes("御魂图标 1"))!
      .trigger("click");
    await wrapper
      .findAll(".suit-choices button")
      .find((b) => b.text() === "仅图标")!
      .trigger("click");
    expect(preferences.value.suits).toBe("icons");
    expect(
      current.value.entries.find((e) => e.field === "sets" && e.slot === 1)
        ?.visible,
    ).toBe(false);
    await wrapper.get(".studio-action").trigger("click");
    expect(wrapper.get(".editor-title").text()).toContain("御魂套装");
    expect(wrapper.get(".current-value").text()).toContain("仅显示图标");
    expect(input.members[1].fields?.sets).toBe("隐念\n鬼灵歌伎");
    wrapper.unmount();
  });
  it("updates only the draft, synchronizes on request, then restores each peer and the original source", async () => {
    const t = createSakura(6);
    const original = JSON.stringify(t);
    const { wrapper, current, preferences } = studio(t);
    const row = wrapper
      .findAll(".field-row")
      .find((n) => n.text().includes("御魂套装"))!;
    await row.trigger("click");
    await wrapper.get('[aria-label="当前御魂简称"]').setValue("隐念歌");
    await wrapper.get(".trial-alias button").trigger("click");
    expect(preferences.value.rules?.suits?.["隐念\n鬼灵歌伎"]).toBe("隐念歌");
    const field = (n: number) =>
      current.value.entries.find((e) => e.slot === n && e.field === "sets")!;
    await wrapper.get(".field-pair textarea").setValue("套装 · ");
    expect(field(1).value).toBe("套装 · 隐念歌");
    expect(field(2).value).toBe("隐荒");
    await wrapper.get(".apply-field").trigger("click");
    expect(field(2).value).toBe("套装 · 隐荒");
    await wrapper.get(".studio-feedback button").trigger("click");
    expect(field(2).value).toBe("隐荒");
    await wrapper.get(".editor-actions button:last-child").trigger("click");
    expect(field(1).value).toBe("隐念歌");
    expect(JSON.stringify(t)).toBe(original);
    wrapper.unmount();
  });
  it("lets a repeated field follow the selected hero without leaking the previous hero's alias", async () => {
    const { wrapper, current } = studio(createRepeatedTemplate());
    const row = wrapper
      .findAll(".field-row")
      .find((n) => n.text().includes("御魂套装"))!;
    await row.trigger("click");
    await wrapper.get(".field-pair textarea").setValue("配装 ");
    await wrapper.get('[data-slot="2"]').trigger("click");
    expect(wrapper.get(".current-value").text()).toContain("配装 隐荒");
    expect(wrapper.find(".apply-field").exists()).toBe(false);
    expect(
      current.value.entries.filter(
        (e) => e.field === "sets" && e.value.startsWith("配装 "),
      ),
    ).toHaveLength(5);
    await wrapper.get(".editor-back").trigger("click");
    await wrapper.get('[data-slot="1"]').trigger("click");
    await wrapper
      .findAll(".field-row")
      .find((n) => n.text().includes("暴击要求"))!
      .trigger("click");
    expect(wrapper.get(".current-value").text()).toContain("满暴");
    await wrapper.get(".studio-action").trigger("click");
    expect(wrapper.get('[data-slot="team"]').attributes("aria-pressed")).toBe(
      "true",
    );
    expect(wrapper.get(".editor-title").text()).toContain("全队要点");
    wrapper.unmount();
  });
});
