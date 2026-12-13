import { describe, expect, it } from "vitest";
import { guideProjectionTemplate } from "./fixtures/guideBindings";
import type { TeamTemplateData } from "@/types/teamTemplate";
import {
  captureTeamTemplate,
  instantiateTeamTemplate,
  validateTeamTemplate,
} from "@/utils/teamTemplate";

const template = (slots = 6) => guideProjectionTemplate(slots);
const formation = (): TeamTemplateData => ({
  teamName: "六人示例 12s",
  teamDescription: "加成：活动增益\r\n操作：先标记目标\r\n备注：示例说明\u0016",
  teamCode: "#TA#EXAMPLE",
  teamQr: "data:image/png;base64,source",
  members: ["1", "613", "99", "200", "389", "556"].map((id, slot) => ({
    occupied: true,
    main: {
      assetId: (slot ? "shikigami:" : "onmyoji:") + id,
      library: slot ? "shikigami" : "onmyoji",
      name: slot === 1 ? "刻世命" : id,
    },
    yuhun: [],
    skill: [],
    yuhunDisabled: slot > 1,
    fields:
      slot === 1
        ? {
            sets: "片叶之苇\n荒骷髅",
            mainStats: "生生暴/爆伤",
            metric: "治疗量 ≥89000",
            speed: "速度 142–213",
            ranges: "暴击 80–213%\n攻击 3244–20653.2",
            highestStat: "攻击最高",
          }
        : undefined,
  })),
});
describe("combined guide bindings", () => {
  it("keeps source slot ownership and exposes trial origins separately", () => {
    const data = formation();
    const source = template();
    const origins = new Map<string, string>();
    const { graph } = instantiateTeamTemplate(
      source,
      data,
      "suggested",
      undefined,
      origins,
    );
    const portraits = graph.nodes.filter(
      (node) => node.properties.templateBinding?.kind === "asset",
    );
    expect(
      portraits.map((node) => node.properties.selectedAsset?.assetId),
    ).toEqual(data.members.map((member) => member.main?.assetId));
    expect(portraits.map((node) => origins.get(node.id))).toEqual(
      source.graph.nodes
        .filter((node) => node.properties.templateBinding?.kind === "asset")
        .map((node) => node.id),
    );
    expect(JSON.stringify(graph)).not.toContain("trialOrder");
  });

  it("binds all seven source slots and the last member's constraints", () => {
    const source = template(7);
    const data = formation();
    data.members.push({
      occupied: true,
      main: {
        assetId: "shikigami:999",
        library: "shikigami",
        name: "第六式神",
      },
      yuhun: [],
      skill: [],
      fields: {
        sets: "招财猫",
        mainStats: "攻攻暴",
        speed: "速度 180–220",
        metric: "伤害输出 ≥21000",
      },
    });
    const { graph } = instantiateTeamTemplate(source, data);
    const portraits = graph.nodes.filter(
      (node) => node.properties.templateBinding?.kind === "asset",
    );
    expect(portraits).toHaveLength(7);
    expect(portraits[6].properties.selectedAsset?.name).toBe("第六式神");
    expect(
      graph.nodes.map((node) => node.properties.text?.content).join(""),
    ).toContain("第六式神");
  });
  it("keeps each slot's build with its portrait and formats the decoded limits", () => {
    const data = formation();
    const { graph } = instantiateTeamTemplate(template(), data, "suggested");
    const portraits = graph.nodes
      .filter((n) => n.properties.templateBinding?.kind === "asset")
      .map((n) => n.properties.selectedAsset?.assetId);
    expect(portraits).toEqual(
      data.members.map((member) => member.main?.assetId),
    );
    const texts = graph.nodes.map((n) => n.properties.text?.content);
    expect(texts.filter((t) => t?.includes("配装关闭"))).toHaveLength(4);
    for (const value of [
      "片荒",
      "80暴",
      "≥8.9w",
      "3244",
      "142",
      "攻击最高",
      "先标记目标",
    ])
      expect(texts.join("")).toContain(value);
    data.members[1].fields!.metric = "治疗量 ≥96000";
    const updated = JSON.stringify(
      instantiateTeamTemplate(template(), data, "suggested").graph,
    );
    expect(updated).toContain("≥9.6w");
    expect(updated).not.toContain("≥8.9w");
  });
  it("removes the scannable source when saved and does not carry guide instructions into another team", () => {
    const data = formation();
    const { graph } = instantiateTeamTemplate(template(), data);
    const qr = graph.nodes.find(
      (n) => n.properties.templateBinding?.kind === "teamQr",
    )!;
    expect(qr.properties.image?.url).toBe(data.teamQr);
    qr.x = 800;
    const saved = captureTeamTemplate("我的版式", graph);
    expect(JSON.stringify(saved)).not.toContain(data.teamQr);
    expect(qr.properties.image?.url).toBe(data.teamQr);
    const second = formation();
    second.teamName = "其他 <img src=x>";
    second.teamDescription = "换码";
    second.teamQr = "data:image/png;base64,next";
    second.members[1].fields = undefined;
    const next = instantiateTeamTemplate(saved, second).graph;
    const image = next.nodes.find(
      (n) => n.properties.templateBinding?.kind === "teamQr",
    )!;
    expect(image.x).toBe(800);
    expect(image.properties.image?.url).toBe(second.teamQr);
    const visible = next.nodes
      .filter((n) => n.properties.meta?.visible !== false)
      .map((n) => n.properties.text?.content)
      .join("");
    expect(visible).toContain("&lt;img src=x&gt;");
    expect(visible).not.toMatch(/<img|示例说明|活动增益|先标记目标|89000/);
    expect(visible).toContain("换码");
  });
  it("rejects a QR binding attached to a non-image node", () => {
    const invalid = template();
    invalid.graph.nodes[0].properties.templateBinding = { kind: "teamQr" };
    expect(() => validateTeamTemplate(invalid)).toThrow(/阵容二维码/);
  });
  it("keeps every enabled panel's limits and the complete build", () => {
    const data = formation();
    data.teamName = "多面板示例 9s";
    data.teamDescription += "\n操作：标记 <目标>\n备注：测试说明";
    const fieldsBySlot = [
      undefined,
      {
        sets: "隐念\n荒骷髅",
        mainStats: "攻攻暴/爆伤",
        metric: "伤害输出 ≥25300",
        speed: "速度 142–228",
        ranges: "暴击 80–213%",
        highestStat: "攻击最高",
      },
      {
        sets: "火灵",
        mainStats: "生生生",
        metric: "生命",
        speed: "速度 114–128",
      },
      {
        mainStats: "防防防",
        metric: "防御",
        speed: "速度 115–128",
        ranges: "防御 2400–3338",
      },
      {
        sets: "隐念\n鬼灵歌伎\n暴击伤害两件套",
        mainStats: "（攻/防/生）（攻/防/生）攻/防/生",
        metric: "攻击",
        ranges: "攻击 8000–20144",
      },
      {
        mainStats: "（攻/防/生）X爆伤",
        metric: "暴击伤害",
        speed: "速度 113–128",
        ranges: "暴击伤害 380–432%",
      },
    ];
    const names = [
      "源赖光",
      "雪御前",
      "笼梦祸津神",
      "不见岳",
      "思金神",
      "因幡辉夜姬",
    ];
    data.members = data.members.map((member, slot) => ({
      ...member,
      main: { ...member.main!, name: names[slot] },
      yuhunDisabled: false,
      fields: fieldsBySlot[slot],
    }));
    const { graph } = instantiateTeamTemplate(template(), data);
    const find = (field: string, slot?: number) =>
      graph.nodes.find(({ properties }) => {
        const b = properties.templateBinding;
        return (
          b?.kind === "guide" &&
          b.field === field &&
          b.slot === slot &&
          !b.decoration
        );
      })!;
    const limits = find("limits").properties.text!.content;
    for (const value of [
      "雪御前",
      "80%–213%",
      "不见岳",
      "2400–3338",
      "思金神",
      "8000–20144",
      "因幡辉夜姬",
      "380%–432%",
    ])
      expect(limits).toContain(value);
    expect(find("config").properties.text!.content).toContain("≥25300");
    expect(find("config").properties.text!.content).toContain("攻击最高");
    expect(find("operation").properties.text!.content).toContain(
      "标记 &lt;目标&gt;",
    );
    const build = find("build", 4);
    expect(build.properties.text!.content).toContain("暴击伤害两件套");
    expect(build.properties.text!.content).toContain("4位 攻/防/生");
    expect(find("note").properties.text!.content).toContain("测试说明");
  });
});
