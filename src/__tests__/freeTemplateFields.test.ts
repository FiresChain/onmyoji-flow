import { describe, it, expect } from "vitest";
import type { GraphDocument, GraphNode } from "@/ts/schema";
import type {
  DisplayBinding,
  GuidePresentation,
  TeamTemplateData,
} from "@/types/teamTemplate";
import {
  captureTeamTemplate,
  createMemberPrototype,
  instantiateTeamTemplate,
  parseTemplateBundle,
  validateTeamTemplate,
} from "@/utils/teamTemplate";
import { templateFields } from "@/utils/templateFields";
import {
  createTemplateFieldNode,
  memberCombination,
} from "@/utils/templateFieldNodes";
import { guideComparison } from "@/utils/guideComparison";
import {
  guideCapabilities,
  resolvePresentation,
} from "@/utils/guidePresentation";
import { toTextStyle } from "@/ts/nodeStyle";

const input: TeamTemplateData = {
  teamName: "原始队名",
  teamDescription: "未写攻略",
  teamCode: "#TA#sample",
  teamQr: "data:image/png;base64,test",
  members: ["晴明", "须佐之男", "瑶音紧那罗", "山兔", "山兔", "食灵"].map(
    (name, i) => ({
      occupied: true,
      main: {
        name,
        assetId: String(i === 1 ? 389 : i),
        library: i ? "shikigami" : "onmyoji",
      },
      skill: [],
      yuhun: [],
      fields:
        i === 0
          ? { skills: "星" }
          : i === 1
            ? {
                mainStats: "攻攻爆伤",
                sets: "海月火玉\n荒骷髅",
                highestStat: "速度最高",
                metric: "伤害输出 ≥21000",
                ranges: "暴击 100–220%\n暴击伤害 210–290%\n防御 ≥700",
                speed: "速度 152–283",
              }
            : i === 2
              ? { speed: "速度 148–224" }
              : { metric: "生命" },
    }),
  ),
};
function field(
  id: string,
  slot: number | null,
  options: Partial<DisplayBinding> = {},
): GraphNode {
  const item = templateFields(slot).find((f) => f.id === id)!;
  const n = createTemplateFieldNode(item, slot);
  return {
    id: crypto.randomUUID(),
    x: 82,
    y: 77,
    ...n,
    properties: {
      ...n.properties,
      templateBinding: { ...item.binding, ...options } as DisplayBinding,
      meta: { ...n.properties.meta, name: id },
    },
  };
}
const get = (graph: GraphDocument, name: string) =>
  graph.nodes.find((node) => node.properties.meta?.name === name)!;
const content = (graph: GraphDocument, name: string) =>
  get(graph, name).properties.text!.content;
const design = (nodes: GraphNode[], presentation?: GuidePresentation) =>
  captureTeamTemplate(
    "自由画布",
    { nodes, edges: [] },
    [],
    "author",
    undefined,
    presentation,
  );

describe("画布字段自由组合", () => {
  it("offers only valid bindings by owner, including independent name, crit, bonus and whole team fields", () => {
    for (const slot of [null, 0, 1, 6]) {
      const fields = templateFields(slot);
      expect(new Set(fields.map((x) => x.id)).size).toBe(fields.length);
      const match = fields.map((f) => field(f.id, slot));
      expect(() => validateTeamTemplate(design(match))).not.toThrow();
    }
    expect(templateFields(0).some((f) => f.id === "crit")).toBe(false);
    expect(templateFields(7)).toEqual([]);
  });
  it("keeps free positions and independently formats the same data twice, including the raw comparison", () => {
    const nodes = [
      field("name", 1, { prefix: "主力 · ", format: "original" }),
      field("name", 1, { suffix: "①", format: "exact" }),
      field("mainStats", 1),
      field("sets", 1),
      field("ranges", 1),
      field("crit", 1),
      field("speedChain", null, { prefix: "配速　" }),
      field("summary", null, { prefix: "清单\n" }),
      field("metric", 1),
      field("teamQr", null),
    ];
    const custom = design(nodes, {
      names: "full",
      rules: {
        heroes: { 须佐之男: "小须" },
        suits: { "海月火玉\n荒骷髅": "月荒" },
        order: ["summary", "members", "speed"],
      },
    });
    const before = JSON.stringify({ custom, input });
    const options = resolvePresentation(custom.graph, custom.presentation);
    expect(options.details).toBe("both");
    expect(options.rules?.order).toBeUndefined();
    const { graph } = instantiateTeamTemplate(custom, input);
    expect(
      graph.nodes.slice(0, 2).map((node) => node.properties.text?.content),
    ).toEqual(["主力 · 须佐之男", "小须①"]);
    expect(content(graph, "sets")).toBe("月荒");
    expect(content(graph, "crit")).toBe("满暴");
    expect(content(graph, "ranges")).toBe("暴伤 210–290%\n防御 ≥700");
    expect(content(graph, "summary")).toContain("清单\n须佐之男");
    expect(content(graph, "metric")).toBe("输出 ≥2.1w");
    expect(content(graph, "speedChain")).toContain("配速　");
    expect(graph.nodes.map((n) => [n.x, n.y])).toEqual(
      nodes.map((n) => [n.x, n.y]),
    );
    const diff = guideComparison(input, options, graph);
    expect(
      diff.members[1].rows
        .filter((r) => r.label.startsWith("名称"))
        .map((r) => r.displayed),
    ).toEqual(["主力 · 须佐之男", "小须①"]);
    expect(diff.speed.text).toBe(content(graph, "speedChain"));
    expect(diff.summary!.lines[0].body).toBe("清单");
    expect(JSON.stringify({ custom, input })).toBe(before);
  });
  it("selectively promotes bound conditions and never displays an orphan prefix or loses the original speed relation", () => {
    const custom = design(
      [
        field("summary", null),
        field("speedChain", null),
        field("speed", 2),
        field("crit", 1, { prefix: "暴击：" }),
        field("ranges", 1),
        field("bonus", 2, { prefix: "加成：" }),
        field("highestStat", 1),
        field("name", 6),
      ],
      { details: "focus", focus: ["crit"], rules: { hidden: ["highestStat"] } },
    );
    const { graph } = instantiateTeamTemplate(custom, input);
    for (const id of ["bonus", "name", "highestStat", "crit"])
      expect(get(graph, id).properties.meta?.visible).toBe(false);
    expect(content(graph, "summary")).toContain("满暴");
    expect(content(graph, "speed")).toContain("须佐");
    expect(content(graph, "ranges")).toContain("暴伤");
    expect(content(graph, "summary")).not.toContain("防御");
    const { graph: raw } = instantiateTeamTemplate(custom, input, "original", {
      details: "both",
    });
    expect(content(raw, "highestStat")).toBe("速度最高");
    expect(content(raw, "crit")).toBe("暴击：暴击 100–220%");
  });
  it("escapes user input when applying highlights and drops stale markup when recaptured and reset", () => {
    const custom = design(
      [
        field("speedChain", null, { prefix: "<i> ", suffix: " & 备注" }),
        field("summary", null, { prefix: "<b>\n" }),
      ],
      { rules: { highlight: "#a04020" } },
    );
    const { graph } = instantiateTeamTemplate(custom, input);
    expect(content(graph, "summary")).toContain("&lt;b&gt;<br>");
    expect(content(graph, "summary")).not.toContain("<b>");
    expect(content(graph, "speedChain")).toContain("color:#a04020");
    const copy = design(graph.nodes);
    const refreshed = instantiateTeamTemplate(copy, input);
    expect(get(refreshed.graph, "speedChain").properties.text?.rich).toBe(
      false,
    );
    expect(content(refreshed.graph, "speedChain")).not.toContain("color:");
  });
  it("replicates independent boxes by slot, preserves fixed siblings and restores decorations after a missing slot", () => {
    const nodes: GraphNode[] = memberCombination(1).map((n) => ({
      ...n,
      id: crypto.randomUUID(),
    }));
    nodes.push(
      field("crit", 1, { suffix: "！" }),
      field("name", 1, { format: "original" }),
      field("teamQr", null),
    );
    const raw = { nodes, edges: [] };
    const group = createMemberPrototype(raw);
    const tpl = captureTeamTemplate("横向", raw, undefined, "repeat", {
      mode: "repeat",
      prototypeGroupId: group.id,
      direction: "horizontal",
      gap: 14,
    });
    const [copy] = parseTemplateBundle(JSON.parse(JSON.stringify(tpl)));
    const out = instantiateTeamTemplate(copy, {
      ...input,
      members: [...input.members, input.members[5]],
    }).graph;
    const names = out.nodes.filter(
      (n) =>
        n.properties.templateBinding?.kind === "display" &&
        n.properties.templateBinding.field === "name",
    );
    expect(names).toHaveLength(12);
    expect(
      names
        .filter(
          (n) =>
            n.properties.templateBinding?.kind === "display" &&
            n.properties.templateBinding.slot === 2,
        )
        .map((n) => n.properties.text?.content),
    ).toEqual(["SP紧", "瑶音紧那罗"]);
    expect(names[2].x!).toBeGreaterThan(names[0].x!);
    const decor = field("name", 1);
    decor.properties.templateBinding = { kind: "fixed" };
    decor.properties.templateScope = { kind: "member", slot: 6 };
    const permanentlyHidden = structuredClone(decor);
    permanentlyHidden.id = "hidden";
    permanentlyHidden.properties.meta!.visible = false;
    const partial = instantiateTeamTemplate(
      design([decor, permanentlyHidden]),
      input,
    ).graph;
    expect(partial.nodes.map((n) => n.properties.meta?.visible)).toEqual([
      false,
      false,
    ]);
    const next = instantiateTeamTemplate(design(partial.nodes), {
      ...input,
      members: [...input.members, input.members[4]],
    }).graph;
    expect(next.nodes.map((n) => n.properties.meta?.visible)).toEqual([
      true,
      false,
    ]);
  });
  it("only uses the author's missing-value copy for empty input, never for hidden data, empty slots or omitted defaults", () => {
    const template = design([
      field("teamDescription", null, { emptyText: "扫码步骤" }),
      field("bonus", 2, { prefix: "加成 ", emptyText: "自行调整" }),
      field("name", 6, { emptyText: "看不到我" }),
      field("crit", 1, { emptyText: "未设置暴击" }),
    ]);
    const data = structuredClone(input);
    data.teamDescription = "";
    data.members[1].fields!.ranges = "暴击 12–220%";
    const { graph } = instantiateTeamTemplate(template, data);
    expect(content(graph, "teamDescription")).toBe("扫码步骤");
    expect(content(graph, "bonus")).toBe("自行调整");
    expect(
      guideComparison(data, {}, graph).members[2].rows.find(
        (r) => r.reason === "模板缺值文案",
      )?.displayed,
    ).toBe("自行调整");
    expect(get(graph, "name").properties.meta?.visible).toBe(false);
    expect(get(graph, "crit").properties.meta?.visible).toBe(false);
    const hidden = instantiateTeamTemplate(template, data, undefined, {
      rules: { hidden: ["note", "bonus", "crit"] },
    }).graph;
    for (const name of ["teamDescription", "bonus", "crit"])
      expect(get(hidden, name).properties.meta?.visible).toBe(false);
    data.members[2].yuhunDisabled = true;
    data.teamDescription = "<img src=x>";
    const other = instantiateTeamTemplate(template, data).graph;
    expect(content(other, "teamDescription")).toBe(data.teamDescription);
    expect(get(other, "teamDescription").properties.text?.rich).toBe(false);
    expect(get(other, "bonus").properties.meta?.visible).toBe(false);
  });

  it("rejects unknown projections and invalid owner/field pairs before import", () => {
    for (const invalid of [
      { slot: 0, field: "mainStats" },
      { slot: 1, field: "skills" },
      { field: "name", slot: 7 },
      { field: "speedChain", slot: 0 },
      { field: "name", slot: null },
      { field: "hero" },
      { format: "guess" },
      { suffix: "长".repeat(25) },
      { emptyText: "文".repeat(121) },
      { prefix: "\u0000" },
    ])
      expect(() =>
        design([field("name", 1, invalid as Partial<DisplayBinding>)]),
      ).toThrow("阵容字段");
    expect(
      guideCapabilities(design([field("summary", null)]).graph).focus,
    ).toBe(true);
    expect(
      toTextStyle({
        width: 70,
        height: 44,
        textStyle: { verticalAlign: "middle" },
      }).alignContent,
    ).toBe("safe center");
  });
});
