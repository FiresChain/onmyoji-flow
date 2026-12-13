import { describe, expect, it } from "vitest";
import { createLegacyTemplates } from "./fixtures/legacyTemplates";
import type { GraphDocument, GraphNode } from "@/ts/schema";
import type { GuideSection, TeamTemplateData } from "@/types/teamTemplate";
import { layoutBrief } from "@/utils/briefLayout";
import { stackTeamCards, templateSourceGraph } from "@/utils/teamCardLayout";
import {
  captureTeamTemplate,
  instantiateTeamTemplate,
} from "@/utils/teamTemplate";

const design = () =>
  createLegacyTemplates().find((template) => template.id === "builtin-brief")!;

const data = (count = 6): TeamTemplateData => ({
  teamName: "爬塔 · 5s",
  teamCode: "#TA#example",
  teamQr: "data:image/png;base64,TEST",
  teamDescription: "保留备注",
  members: Array.from({ length: count }, (_, slot) => ({
    occupied: true,
    main: {
      name: slot ? `式神${slot}` : "晴明",
      assetId: String(slot),
      library: slot ? "shikigami" : "onmyoji",
    },
    skill: [],
    yuhun: [],
    fields: slot
      ? {
          mainStats: "攻攻暴",
          metric: slot === 1 ? "伤害输出 ≥21800" : "生命",
          ranges: "暴击 100–221%",
          highestStat: "攻击最高",
          speed: "速度 156–170",
        }
      : { skills: "星" },
  })),
});

const sampleGraph = (count = 6) =>
  instantiateTeamTemplate(design(), data(count), "suggested", {
    details: "team",
  }).graph;
const named = (graph: GraphDocument, name: string) =>
  graph.nodes.find((node) => node.properties.meta?.name === name)!;
const top = (node: GraphNode) => node.y! - node.properties.style.height / 2;
const bottom = (node: GraphNode) => top(node) + node.properties.style.height;
const shown = (node: GraphNode) => node.properties.meta?.visible !== false;
const dividers = (graph: GraphDocument) =>
  graph.nodes
    .filter((node) => node.properties.meta?.name === "成员分隔" && shown(node))
    .sort((a, b) => a.y! - b.y!);

const orders: GuideSection[][] = [
  ["speed", "members", "summary"],
  ["speed", "summary", "members"],
  ["members", "speed", "summary"],
  ["members", "summary", "speed"],
  ["summary", "speed", "members"],
  ["summary", "members", "speed"],
];

describe("阵容速览排版规则", () => {
  it.each(orders.map((order) => ({ order })))(
    "将完整阵容作为同一段落安装在 $order",
    ({ order }) => {
      const graph = sampleGraph();
      const paper = named(graph, "速览底纸");
      const title = named(graph, "阵容名称");
      const originalTitle = { x: title.x, y: title.y };
      layoutBrief(graph, false, { order });

      const speed = named(graph, "配速底色");
      const summaryHeading = named(graph, "全队要点标题");
      const summary = named(graph, "全队要点内容");
      const lines = dividers(graph);
      expect(lines).toHaveLength(6);
      const sections = {
        speed: { top: top(speed), bottom: bottom(speed) },
        members: { top: bottom(lines[0]) - 114, bottom: bottom(lines[5]) },
        summary: { top: top(summaryHeading), bottom: bottom(summary) },
      };
      expect(sections[order[0]].top).toBeGreaterThanOrEqual(top(paper) + 128);
      for (let i = 1; i < order.length; i++) {
        expect(sections[order[i]].top).toBeGreaterThanOrEqual(
          sections[order[i - 1]].bottom,
        );
      }
      expect(top(named(graph, "说明底色"))).toBeGreaterThanOrEqual(
        sections[order[2]].bottom,
      );
      expect(top(named(graph, "阵容原码"))).toBeGreaterThan(
        top(named(graph, "原码备注")),
      );
      expect(title).toMatchObject(originalTitle);
    },
  );

  it("收起无内容的栏目，重新显示备注时恢复二维码横向位置", () => {
    const graph = sampleGraph();
    graph.nodes = graph.nodes.filter(
      (node) => node.properties.meta?.name !== "原码标题",
    );
    const note = named(graph, "原码备注");
    const qr = named(graph, "阵容原码");
    const paper = named(graph, "速览底纸");
    const originalQrX = qr.x;
    for (const field of ["配速内容", "全队要点内容", "原码备注"]) {
      named(graph, field).properties.meta!.visible = false;
    }
    layoutBrief(graph, false, { order: ["summary", "speed", "members"] });
    expect(shown(named(graph, "配速底色"))).toBe(false);
    expect(shown(named(graph, "配速标题"))).toBe(false);
    expect(shown(named(graph, "全队要点标题"))).toBe(false);
    expect(bottom(dividers(graph)[0]) - 114 - top(paper)).toBe(136);
    expect(qr.x).toBe(paper.x);

    note.properties.meta!.visible = true;
    layoutBrief(graph, false, { order: ["summary", "speed", "members"] });
    expect(qr.x).toBe(originalQrX);
    expect(note.x! + note.properties.style.width / 2).toBeLessThan(
      qr.x! - qr.properties.style.width / 2,
    );
  });

  it("将未绑定的配速和没有可用成员的栏目折叠", () => {
    const graph = sampleGraph();
    graph.nodes = graph.nodes.filter(
      (node) => node.properties.meta?.name !== "配速内容",
    );
    const team = graph.nodes.find(
      (node) => node.properties.templateBinding?.kind === "team",
    )!;
    for (const node of graph.nodes) {
      if (node.properties.templateBinding?.kind === "member") {
        node.properties.meta!.visible = false;
      }
    }
    layoutBrief(graph, false, { order: ["members", "speed", "summary"] });

    const paper = named(graph, "速览底纸");
    expect(shown(team)).toBe(false);
    expect(team.properties.style.height).toBeGreaterThan(0);
    expect(dividers(graph)).toHaveLength(0);
    expect(shown(named(graph, "配速底色"))).toBe(false);
    expect(top(named(graph, "全队要点标题")) - top(paper)).toBe(146);
  });

  it("使用设置的强调色并保留其余文字颜色", () => {
    const graph = instantiateTeamTemplate(design(), data(), "exact").graph;
    const fields = graph.nodes.filter((node) => {
      const binding = node.properties.templateBinding;
      return binding?.kind === "memberText" && binding.slot === 1;
    });
    const field = (name: string) =>
      fields.find((node) => node.properties.meta?.name === name)!;
    const metric = field("面板指标");
    const ranges = field("面板范围");
    const highest = field("最高属性");
    const stats = field("主属性");
    const plainMetric = graph.nodes.find(
      (node) => node.properties.text?.content === "生命",
    )!;
    const color = (node: GraphNode) => node.properties.style.textStyle!.color;
    metric.properties.style.textStyle!.color = "#abcdef";
    layoutBrief(graph);
    expect(color(metric)).toBe("#abcdef");
    const originalStats = color(stats);
    const originalPlain = color(plainMetric);

    layoutBrief(graph, false, { highlight: "#224466" });
    for (const node of [metric, ranges, highest])
      expect(color(node)).toBe("#224466");
    expect(color(stats)).toBe(originalStats);
    expect(color(plainMetric)).toBe(originalPlain);
  });

  it("保留移动后的标题、底纸与行内偏移，支持从长图提取和六七槽切换", () => {
    const first = sampleGraph();
    const second = sampleGraph(7);
    const nextOrder: GuideSection[] = ["summary", "speed", "members"];
    layoutBrief(second, false, { order: ["members", "summary", "speed"] });
    const { graph } = stackTeamCards({ nodes: [], edges: [] }, [first, second]);
    const secondPaper = graph.nodes[first.nodes.length];
    const cardId = secondPaper.properties.meta?.teamCardId;
    for (const node of graph.nodes) {
      if (node.properties.meta?.teamCardId !== cardId) continue;
      node.x! += 107;
      node.y! += 121;
    }

    const selected = templateSourceGraph(graph, [secondPaper.id]);
    const moved = captureTeamTemplate("移动后的样板", selected);
    const six = instantiateTeamTemplate(moved, data(), "suggested", {
      details: "team",
    }).graph;
    const seven = instantiateTeamTemplate(moved, data(7), "suggested", {
      details: "team",
    }).graph;
    for (const next of [six, seven])
      layoutBrief(next, false, { order: nextOrder });

    expect(selected.nodes).toHaveLength(second.nodes.length);
    expect(dividers(six)).toHaveLength(6);
    expect(dividers(seven)).toHaveLength(7);
    const fresh = sampleGraph();
    layoutBrief(fresh, false, { order: nextOrder });
    for (const name of ["阵容名称", "配速底色", "全队要点标题", "阴阳师技能"]) {
      const after = top(named(six, name)) - top(named(six, "速览底纸"));
      const original = top(named(fresh, name)) - top(named(fresh, "速览底纸"));
      expect(after).toBeCloseTo(original);
    }

    const shifted = graph.nodes.filter(
      (node) => node.properties.meta?.teamCardId === cardId,
    );
    const captured = captureTeamTemplate("原坐标", {
      nodes: shifted,
      edges: [],
    });
    const absolute = instantiateTeamTemplate(captured, data(7), "suggested", {
      details: "team",
    }).graph;
    layoutBrief(absolute, false, { order: nextOrder });
    const absolutePaper = named(absolute, "速览底纸");
    expect(absolutePaper.x).toBe(secondPaper.x);
    expect(top(absolutePaper)).toBe(top(secondPaper));
  });
});
