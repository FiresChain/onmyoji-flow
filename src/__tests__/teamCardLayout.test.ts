import { describe, it, expect } from "vitest";
import type { GraphDocument } from "@/ts/schema";
import {
  importedCard,
  cardMoveRoots,
  templateSourceGraph,
  setCardTitle,
  stackTeamCards,
} from "@/utils/teamCardLayout";
import {
  captureTeamTemplate,
  parseTemplateBundle,
  instantiateTeamTemplate,
} from "@/utils/teamTemplate";
import { createOriginalBundle } from "@/utils/teamTemplateStorage";

const card = (): GraphDocument => ({
  nodes: [
    {
      id: "a",
      type: "textNode",
      x: 35,
      y: 50,
      properties: {
        templateBinding: { kind: "guide", field: "title" },
        style: { width: 70, height: 100 },
        text: { content: "5s", rich: false },
      },
    },
    {
      id: "b",
      type: "imageNode",
      x: 110,
      y: 50,
      properties: {
        style: { width: 80, height: 100 },
        templateBinding: { kind: "teamQr" },
        image: { url: "data:image/png;base64,original" },
      },
    },
  ],
  edges: [
    {
      id: "ab",
      sourceNodeId: "a",
      targetNodeId: "b",
      ...{
        sourceAnchorId: "a_0",
        targetAnchorId: "b_2",
        pointsList: [
          { x: 35, y: 20 },
          { x: 110, y: 85 },
        ],
        startPoint: { x: 35, y: 20 },
        endPoint: { x: 110, y: 85 },
        text: { x: 62, y: 40, value: "说明" },
      },
    },
  ],
});
describe("single-use team cards", () => {
  it("moves labels, routes and anchors with repeated cards and leaves the original alone", () => {
    const base = card();
    base.nodes.push({
      id: "extra",
      type: "textNode",
      x: 25,
      y: 332,
      properties: { style: { width: 150, height: 40 } },
    });
    const source = card();
    const { graph, addedBounds } = stackTeamCards(base, [source, source]);
    expect(graph.nodes.slice(0, 3)).toEqual(base.nodes);
    expect(source).toEqual(card());
    expect(addedBounds).toEqual({
      left: -50,
      right: 100,
      top: 376,
      bottom: 600,
    });
    const a = graph.nodes[3],
      b = graph.nodes[4];
    expect(graph.edges[1]).toMatchObject({
      sourceNodeId: a.id,
      targetNodeId: b.id,
      sourceAnchorId: a.id + "_0",
      targetAnchorId: b.id + "_2",
      pointsList: [
        { x: -15, y: 396 },
        { x: 60, y: 461 },
      ],
      text: { x: 12, y: 416 },
    });
    expect(new Set(graph.nodes.map((n) => n.id)).size).toBe(7);
  });
  it("edits only escaped visible titles, keeping the QR and original code independent", () => {
    const g = card();
    setCardTitle(g, "<img src=x> 8s · 铁鼠");
    expect(g.nodes[0].properties.text?.content).toContain("&lt;img src=x&gt;");
    expect(g.nodes[0].properties.text?.content).toContain("8s");
    expect(g.nodes[1]).toEqual(card().nodes[1]);
  });
  it("refuses edges from another card", () => {
    const g = card();
    g.edges[0].sourceNodeId = "prior-node";
    expect(() => stackTeamCards({ nodes: [], edges: [] }, [g])).toThrow(/连线/);
  });
  it("accepts the six distributed presets and independently binds repeated members", () => {
    const templates = parseTemplateBundle(createOriginalBundle());
    expect(templates).toHaveLength(6);
    for (const tpl of templates) {
      const { graph } = instantiateTeamTemplate(
        tpl,
        {
          teamName: "同关卡 · 多队",
          teamCode: "original",
          teamDescription: "",
          members: Array.from({ length: 6 }, (_, i) => ({
            occupied: true,
            main: {
              assetId: i ? "410" : "15",
              library: i ? ("shikigami" as const) : ("onmyoji" as const),
              name: i ? "招福达摩" : "源赖光",
            },
            skill: [],
            yuhun: [],
            fields: i ? { ranges: "攻击 " + i + "000–9999" } : undefined,
          })),
        },
        "original",
      );
      const body = graph.nodes
        .map((n) => n.properties.text?.content ?? "")
        .join("");
      expect(body).toContain("同关卡 · 多队");
      for (let i = 1; i <= 5; i++) expect(body).toContain(i + "000–9999");
      expect(
        graph.nodes.filter(
          (n) => n.properties.selectedAsset?.name === "招福达摩",
        ),
      ).toHaveLength(5);
    }
  });
});

describe("editing one card inside a poster", () => {
  it("extracts just the picked instance and strips its runtime ownership and QR when saved", () => {
    const { graph } = stackTeamCards({ nodes: [], edges: [] }, [
      card(),
      card(),
      card(),
    ]);
    const middle = graph.nodes[2];
    const ids = new Set(graph.nodes.map((n) => n.properties.meta?.teamCardId));
    expect(ids.size).toBe(3);
    const note = {
      id: "manual",
      type: "textNode",
      x: middle.x,
      y: middle.y,
      properties: {
        style: { width: 120, height: 50 },
        text: { content: "不跟随卡片", rich: false },
      },
    };
    graph.nodes.push(note);
    const copy = JSON.parse(JSON.stringify(graph));
    const selected = templateSourceGraph(copy, [middle.id]);
    expect(selected.nodes).toHaveLength(2);
    expect(selected.edges).toHaveLength(1);
    expect(selected.nodes[0].properties.meta?.teamCardId).toBe(
      middle.properties.meta?.teamCardId,
    );
    expect(selected.nodes[0].y).toBe(50);
    expect(selected.edges[0]).toMatchObject({ startPoint: { x: 35, y: 20 } });
    const saved = captureTeamTemplate("新模板", selected);
    expect(JSON.stringify(saved)).not.toMatch(
      /teamCardId|base64,original|不跟随卡片/,
    );
    expect(copy).toEqual(graph);
    expect(() => templateSourceGraph(graph, [])).toThrow("点选");
    expect(() => templateSourceGraph(graph, [note.id])).toThrow("点选");
    expect(() =>
      templateSourceGraph(graph, [graph.nodes[0].id, middle.id]),
    ).toThrow("点选");
  });
  it("refuses to cascade an action into unrelated notes or external connections", () => {
    const { graph } = stackTeamCards({ nodes: [], edges: [] }, [
      card(),
      card(),
    ]);
    const id = graph.nodes[0].properties.meta!.teamCardId!;
    expect(importedCard(graph, id).nodes).toHaveLength(2);
    graph.nodes[0].children = [graph.nodes[2].id];
    expect(() => importedCard(graph, id)).toThrow("跨卡组合");
    graph.nodes[0].children = [];
    graph.edges[0].targetNodeId = graph.nodes[2].id;
    expect(() => importedCard(graph, id)).toThrow("跨卡连线");
  });
  it("keeps decorations on a single manually customized design", () => {
    const { graph } = stackTeamCards({ nodes: [], edges: [] }, [card()]);
    graph.nodes.push({
      id: "new",
      type: "textNode",
      x: 0,
      y: 0,
      properties: { style: { width: 100, height: 20 } },
    });
    expect(templateSourceGraph(graph, []).nodes).toHaveLength(3);
  });
  it("moves the outer team group once, alongside independent card decorations", () => {
    const graph = card();
    graph.nodes.push(
      {
        type: "dynamic-group",
        id: "member",
        properties: { style: { width: 90, height: 90 }, children: ["a"] },
      },
      {
        type: "dynamic-group",
        id: "team",
        children: ["member"],
        properties: { style: { width: 400, height: 300 } },
      },
    );
    expect(cardMoveRoots(graph)).toEqual(["b", "team"]);
  });
});
