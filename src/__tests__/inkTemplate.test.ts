import { describe, expect, it } from "vitest";
import { createInk } from "@/configs/originals/ink";
import type { GraphDocument } from "@/ts/schema";
import type { TeamTemplateData } from "@/types/teamTemplate";
import { createTeamCodeQrDataUrl } from "@/utils/teamCodeQr";
import {
  captureTeamTemplate,
  instantiateTeamTemplate,
  validateTeamTemplate,
} from "@/utils/teamTemplate";

const sample = (): TeamTemplateData => ({
  teamCode: "#TA#creator-template-round-trip",
  teamName: "长标题阵容演示 · 海荒输出及御魂配置",
  teamDescription: "晴明锁星，其余妖术。",
  members: ["晴明", "须佐之男", "山兔", "山兔", "食灵", "因幡辉夜姬"].map(
    (name, slot) => ({
      occupied: true,
      main: { name, library: slot ? "shikigami" : "onmyoji", assetId: name },
      skill: [],
      yuhun:
        slot === 1
          ? ["海月火玉", "荒骷髅"].map((name) => ({
              name,
              library: "yuhun",
              assetId: name,
              avatar: "sample.png",
            }))
          : [],
      fields: !slot
        ? { skills: "言灵·星 5 级\n言灵·灭 5 级" }
        : slot === 1
          ? {
              sets: "海月火玉\n荒骷髅",
              mainStats: "（攻/速）（攻/命）攻/爆伤",
              metric: "伤害输出 ≥21800",
              bonus: "计算加成　暴击伤害 +120%",
              highestStat: "攻击最高",
              ranges: "暴击 100–220%",
              speed: "速度 160–226",
            }
          : { speed: "速度 115–128" },
    }),
  ),
});

const getNode = (graph: GraphDocument, name: string) =>
  graph.nodes.find(({ properties }) => properties.meta?.name === name)!;

describe("云岫墨卷", () => {
  it("keeps each member and each element within the ordinary graph design", () => {
    for (const slots of [6, 7] as const) {
      const { graph } = validateTeamTemplate(createInk(slots));
      expect(graph.edges).toHaveLength(0);
      expect(new Set(graph.nodes.map((node) => node.type))).toEqual(
        new Set([
          "vectorNode",
          "assetSelector",
          "textNode",
          "dynamic-group",
          "imageNode",
        ]),
      );
      const paper = getNode(graph, "底纸").properties.style;
      for (const node of graph.nodes) {
        const { width, height } = node.properties.style;
        expect(node.x! - width / 2).toBeGreaterThanOrEqual(0);
        expect(node.x! + width / 2).toBeLessThanOrEqual(paper.width);
        expect(node.y! - height / 2).toBeGreaterThanOrEqual(0);
        expect(node.y! + height / 2).toBeLessThanOrEqual(paper.height);
        expect(node.properties.text?.rich).not.toBe(true);
      }
      expect(
        graph.nodes.filter(
          (node) => node.properties.templateBinding?.kind === "member",
        ),
      ).toHaveLength(slots);
    }
  });

  it("fills editable fields and expands a saved design to six shikigami", async () => {
    const template = createInk(6);
    const data = sample();
    data.teamQr = await createTeamCodeQrDataUrl(data.teamCode);
    const { graph } = instantiateTeamTemplate(template, data);
    const content = (name: string) =>
      getNode(graph, name).properties.text?.content;

    expect(content("阵容原名")).toBe(data.teamName);
    expect(content("阵容原备注")).toBe(data.teamDescription);
    expect(content("配速链")).toContain("须佐");
    function memberText(slot: number, field: string) {
      return graph.nodes.find(
        ({ properties: { templateBinding: b } }) =>
          b?.kind === "display" && b.slot === slot && b.field === field,
      )?.properties.text?.content;
    }
    expect(memberText(2, "name")).toBe("山兔①");
    expect(memberText(3, "name")).toBe("山兔②");
    expect(content("阴阳师技能")).toContain("言灵·星");
    expect(memberText(1, "sets")).toContain("海荒");
    expect(memberText(1, "mainStats")).toContain("暴伤");
    expect(memberText(1, "bonus")).toContain("暴伤 +120%");
    expect(content("全队重点")).toContain("攻击最高");
    expect(getNode(graph, "阵容二维码").properties.image?.url).toBe(
      data.teamQr,
    );
    const firstSuit = graph.nodes.find(
      ({ properties: { templateBinding: b } }) =>
        b?.kind === "asset" &&
        b.role === "yuhun" &&
        b.slot === 1 &&
        b.index === 0,
    );
    expect(firstSuit?.properties.selectedAsset?.name).toBe("海月火玉");
    expect(
      graph.nodes.some(
        ({ properties: { templateBinding: b } }) =>
          b?.kind === "asset" && b.role === "main" && b.slot === 6,
      ),
    ).toBe(false);

    const captured = captureTeamTemplate(
      "我的设计",
      graph,
      template.repeatRules,
      undefined,
      template.memberLayout,
      template.presentation,
    );
    expect(getNode(captured.graph, "阵容二维码").properties.image?.url).toBe(
      "",
    );
    data.members.push(data.members[4]);
    const next = instantiateTeamTemplate(captured, data).graph;
    const last = next.nodes.find((node) => {
      const binding = node.properties.templateBinding;
      return (
        binding?.kind === "asset" &&
        binding.role === "main" &&
        binding.slot === 6
      );
    });
    expect(last?.properties.selectedAsset?.name).toBe("食灵");
    expect(last?.properties.meta?.visible).toBe(true);
  });

  it("handles a missing speed chain without inventing an original QR", () => {
    const data = sample();
    for (const member of data.members) delete member.fields?.speed;
    const { graph } = instantiateTeamTemplate(createInk(7), data);
    expect(getNode(graph, "配速链").properties.text?.content).toContain(
      "此阵容码未提供配速信息",
    );
    expect(getNode(graph, "阵容二维码").properties.meta?.visible).toBe(false);
  });
});
