import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import TeamGuideComparison from "@/components/templates/TeamGuideComparison.vue";
import { createLegacyTemplates } from "./fixtures/legacyTemplates";
import type { TeamTemplateData } from "@/types/teamTemplate";
import { guideComparison } from "@/utils/guideComparison";
import { instantiateTeamTemplate } from "@/utils/teamTemplate";

type Member = TeamTemplateData["members"][number];
const suit = (name: string) => ({
  assetId: `yuhun:${name}`,
  library: "yuhun" as const,
  name,
  avatar: `/assets/${name}.png`,
});
const hero = (id: number, name: string, fields: Member["fields"]): Member => ({
  occupied: true,
  main: { assetId: `shikigami:${id}`, library: "shikigami", name },
  skill: [],
  yuhun: [],
  fields,
});
const team = (...members: Member[]): TeamTemplateData => ({
  teamName: "示例",
  teamDescription: "<b>作者原码备注</b>",
  teamCode: "#TA#not-for-this-view",
  members: [{ occupied: false, main: null, yuhun: [], skill: [] }, ...members],
});

describe("阵容速览的逐位成员对照", () => {
  it("marks only the omitted endpoints and identifies broad crit shorthand as a suggestion", () => {
    const data = team(
      hero(556, "天照", {
        ranges: "攻击 9600–21886\n暴击 100–219%\n防御 668–900",
      }),
      hero(579, "瑶音紧那罗", { ranges: "攻击 3296.4–21296.4" }),
      hero(555, "渺念萤草", { ranges: "攻击 3135.6–9100" }),
    );
    const before = JSON.stringify(data);
    const { members } = guideComparison(data, { mode: "suggested" });
    const [attack, crit, defense] = members[0].rows.slice(1);
    const deleted = (row: typeof attack) =>
      row.parts
        .filter((part) => part.removed)
        .map(({ text }) => text)
        .join("");
    expect(attack.displayed).toBe("攻击 ≥9600");
    expect(deleted(attack)).toBe("–21886");
    expect(crit.displayed).toBe("满暴");
    expect(crit.original).toBe("暴击 100–219%");
    expect(crit.reason).toContain("攻略建议");
    expect(deleted(crit)).toBe("–219");
    expect(defense.changed).toBe(false);
    const fullDefault = members[1].rows[1];
    expect(fullDefault.displayed).toBe("");
    expect(deleted(fullDefault)).toBe("3296.4–21296.4");
    const upper = members[2].rows[1];
    expect(upper.displayed).toBe("攻击 ≤9100");
    expect(deleted(upper)).toBe("3135.6–");
    expect(
      guideComparison(data, { mode: "exact" }).members[0].rows[2],
    ).toMatchObject({
      displayed: "暴击 100–219%",
      changed: false,
    });
    expect(JSON.stringify(data)).toBe(before);
  });

  it("keeps the authored speed limits beside suggested ordering", () => {
    const data = team(
      hero(556, "天照", { speed: "速度 152–284" }),
      hero(579, "瑶音紧那罗", { speed: "速度 142–280" }),
      hero(379, "不见岳", { speed: "速度 115–128" }),
      hero(372, "因幡辉夜姬", { speed: "速度 113–128" }),
    );
    const result = guideComparison(data, { mode: "suggested", speed: "chain" });
    expect(result.speed).toMatchObject({
      text: "天照 > 152 > SP紧 > 142 > 其他",
      inferred: true,
    });
    expect(result.exactSpeed?.text).toContain("天照（≥152）、SP紧（≥142）");
    expect(result.members[1].rows[1]).toMatchObject({
      original: "速度 142–280",
      displayed: "",
      location: "仅配速栏",
    });
  });

  it("reflects abbreviated sets, actual icon-only substitution and multi-choice fallback", () => {
    const two = hero(579, "瑶音紧那罗", {
      sets: "隐念\n荒骷髅",
      mainStats: "（攻/速）攻暴/爆伤",
    });
    two.yuhun = [suit("隐念"), suit("荒骷髅")];
    const fallback = hero(372, "因幡辉夜姬", { sets: "火灵/招财猫\n蚌精" });
    fallback.yuhun = [suit("火灵"), suit("蚌精")];
    const data = team(two, fallback);
    expect(
      guideComparison(data, { mode: "exact", suits: "both" }).members[0]
        .rows[1],
    ).toMatchObject({
      displayed: "隐荒",
      icons: [
        expect.objectContaining({ name: "隐念" }),
        expect.objectContaining({ name: "荒骷髅" }),
      ],
    });
    const template = createLegacyTemplates().find(
      ({ id }) => id === "builtin-brief",
    )!;
    const presentation = { mode: "exact", suits: "icons" } as const;
    const { graph } = instantiateTeamTemplate(
      template,
      data,
      undefined,
      presentation,
    );
    const [first, second] = guideComparison(data, presentation, graph).members;
    expect(first.rows[1]).toMatchObject({
      original: "隐念\n荒骷髅",
      displayed: "以图标显示",
    });
    expect(first.rows[2].displayed).toBe("攻·速/攻/暴·暴伤");
    expect(second.rows[1]).toMatchObject({
      displayed: "火灵/招财猫\n蚌精",
      icons: [expect.objectContaining({ name: "蚌精" })],
    });
  });

  it("does not claim a removed template binding is in the rendered card", () => {
    const data = team(hero(579, "瑶音紧那罗", { mainStats: "攻攻暴" }));
    const template = createLegacyTemplates().find(
      ({ id }) => id === "builtin-brief",
    )!;
    const presentation = { mode: "exact" } as const;
    const { graph } = instantiateTeamTemplate(
      template,
      data,
      undefined,
      presentation,
    );
    graph.nodes = graph.nodes.filter((node) => {
      const binding = node.properties.templateBinding;
      return binding?.kind !== "memberText" || binding.field !== "mainStats";
    });
    expect(
      guideComparison(data, presentation, graph).members[0].rows[1],
    ).toMatchObject({
      original: "攻攻暴",
      displayed: "",
      reason: "当前样板未绑定此项",
    });
  });

  it("keeps loose conditions in member rows when only selected fields move to 重点", () => {
    const data = team(
      hero(579, "瑶音紧那罗", {
        highestStat: "攻击最高",
        metric: "伤害输出 ≥25200",
        ranges: "攻击 9000–21296.4\n暴击 100–220%",
        bonus: "计算加成　暴击伤害 +120%",
      }),
    );
    const { members, summary } = guideComparison(data, {
      mode: "exact",
      details: "focus",
      focus: ["metric", "crit"],
    });
    expect(summary).toMatchObject({
      heading: "重点",
      lines: [{ names: "SP紧", body: "输出 ≥2.52w · 暴击 100–220%" }],
    });
    expect(members[0].rows).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ key: "metric", location: "重点" }),
        expect.objectContaining({
          label: "攻击",
          displayed: "攻击 ≥9000",
          location: undefined,
        }),
        expect.objectContaining({ label: "暴击", location: "重点" }),
        expect.objectContaining({
          key: "bonus",
          displayed: "计算加成　暴伤 +120%",
          location: undefined,
        }),
      ]),
    );
  });

  it("lets the reader reveal unchanged rows and handles names as plain text", async () => {
    const component = mount(TeamGuideComparison, {
      props: {
        data: team(hero(0, "<b>测试</b>", { speed: "速度 100–120" })),
        presentation: { mode: "original", names: "full" },
      },
    });
    expect(component.get('[role="status"]').text()).toBe(
      "逐位成员的显示值没有变化。",
    );
    await component.get('input[type="checkbox"]').setValue(true);
    expect(component.get("table").text()).toContain("<b>测试</b>");
    expect(component.get("table").find("b").exists()).toBe(false);
    expect(component.text()).not.toContain("#TA#not-for-this-view");
    expect(component.text()).not.toContain("作者原码备注");
  });
});
