import { beforeAll, describe, expect, it, vi } from "vitest";
import { loadAssetCatalog } from "@/configs/assetCatalog";
import { createBuiltinTeamTemplates } from "@/configs/teamTemplates";
import { validateRootDocumentV1, type GraphDocument } from "@/ts/schema";
import type { DojoEntry, DojoProject } from "@/types/dojo";
import { mergeDojoGraph } from "@/utils/dojoMerge";
import { buildRegularGraph } from "@/utils/regularWorkspaceGraph";
import { bounds, importedCard } from "@/utils/teamCardLayout";
import { graphAsRoot } from "@/utils/teamTemplate";

beforeAll(async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        schemaVersion: 1,
        catalogVersion: "regular-graph-test",
        libraries: {
          shikigami: [{ id: "389", names: { zh: "须佐之男" } }],
          onmyoji: [{ id: "10", names: { zh: "晴明" } }],
          onmyojiSkill: [],
          yuhun: [{ id: "300047", names: { zh: "狂骨" } }],
          hunling: [],
        },
      }),
    }),
  );
  try {
    await loadAssetCatalog();
  } finally {
    vi.unstubAllGlobals();
  }
});

function entry(id: string, title: string, slots = 6): DojoEntry {
  return {
    id,
    title,
    role: "config",
    source: {
      teamName: "原始阵容",
      slotCount: slots,
      formation: {
        version: 1,
        teamDescription: "",
        members: Array.from({ length: slots }, (_, index) => ({
          index,
          kind: index ? "shikigami" : "onmyoji",
          occupied: index < 2 || index === 6,
          id: index === 0 ? 10 : index === 1 || index === 6 ? 389 : null,
          skills: [],
          yuhunSetGroups: index === 1 ? [[47]] : [],
          twoPieceEffectIds: [],
        })),
      },
      editableTargets: [
        {
          entityIndex: 1,
          shikigamiId: 389,
          yuhunConfigEnabled: true,
          ranges: [{ stat: "speed", min: 210, max: 274, percentage: false }],
        },
      ],
    },
  };
}

const first = entry("entry-a", "先手");
const second = entry("entry-b", "后手", 7);
const project: DojoProject = {
  version: 1,
  entries: [first, second],
  theme: "builtin-moon",
  title: "",
  note: "",
  presentation: { mode: "suggested", names: "full" },
  showNames: true,
  showSpeed: true,
  showQr: true,
};
const qr = "data:image/png;base64,YQ==";
const images = new Map([[first.id, qr]]);

const titleNode = (graph: GraphDocument) =>
  graph.nodes.find(
    ({ properties: { templateBinding: b } }) =>
      b?.kind === "text" && b.field === "teamName",
  )!;

describe("buildRegularGraph", () => {
  it("生成稳定、可校验的独立节点，并从原点以 24 像素间距纵排", () => {
    const graph = buildRegularGraph(project, images);
    expect(buildRegularGraph(project, images)).toEqual(graph);
    expect(validateRootDocumentV1(graphAsRoot(graph)).valid).toBe(true);
    expect(new Set(graph.nodes.map(({ id }) => id)).size).toBe(
      graph.nodes.length,
    );
    const a = importedCard(graph, first.id);
    const b = importedCard(graph, second.id);
    expect(titleNode(a).properties.text?.content).toBe(first.title);
    expect(titleNode(b).properties.text?.content).toBe(second.title);
    expect(bounds(a)).toMatchObject({ left: 0, top: 0 });
    expect(bounds(b)).toMatchObject({ left: 0, top: bounds(a)!.bottom + 24 });
    expect(
      b.nodes.some(
        ({ properties: { templateBinding: bind, selectedAsset } }) =>
          bind?.kind === "asset" &&
          bind.role === "main" &&
          bind.slot === 6 &&
          selectedAsset,
      ),
    ).toBe(true);
    expect(buildRegularGraph({ ...project, entries: [] }, images)).toEqual({
      nodes: [],
      edges: [],
    });
  });

  it("保留换主题和重新排序后仍存在的绑定节点的手工位移", () => {
    const before = buildRegularGraph(project, images);
    const live = buildRegularGraph(project, images);
    const title = titleNode(importedCard(live, first.id));
    title.x! += 31;
    const desired = buildRegularGraph(
      {
        ...project,
        theme: "builtin-palace",
        entries: [second, { ...first, title: "新标题" }],
      },
      images,
    );
    const nextTitle = titleNode(importedCard(desired, first.id));
    const resultTitle = titleNode(
      importedCard(mergeDojoGraph(before, live, desired), first.id),
    );
    expect(nextTitle.id).toBe(title.id);
    expect(resultTitle.x).toBe(nextTitle.x! + 31);
    expect(resultTitle.properties.text?.content).toBe("新标题");
  });

  it("显示名称和配速链的开关相互独立，并允许没有原码的队伍照常排版", () => {
    const one = { ...project, entries: [first] };
    const visible = buildRegularGraph(one, images);
    const hidden = buildRegularGraph(
      {
        ...one,
        showNames: false,
        showSpeed: false,
        showQr: false,
      },
      images,
    );
    const withoutQr = buildRegularGraph(one, new Map());
    const field = (
      graph: GraphDocument,
      field: "name" | "speedChain",
      slot?: number,
    ) =>
      graph.nodes.find(
        ({ properties: { templateBinding: b } }) =>
          b?.kind === "display" && b.field === field && b.slot === slot,
      )!;
    const qrNode = (graph: GraphDocument) =>
      graph.nodes.find(
        ({ properties }) => properties.templateBinding?.kind === "teamQr",
      )!;
    expect(field(visible, "name", 1).properties.meta?.visible).toBe(true);
    expect(field(visible, "speedChain").properties.meta?.visible).toBe(true);
    expect(field(hidden, "name", 1).properties.meta?.visible).toBe(false);
    expect(field(hidden, "name", 0).properties.meta?.visible).toBe(true);
    expect(field(hidden, "speedChain").properties.meta?.visible).toBe(false);
    expect(qrNode(visible).properties.image?.url).toBe(qr);
    expect(qrNode(hidden)).toEqual(qrNode(withoutQr));
    expect(qrNode(hidden).properties.meta?.visible).toBe(false);
    expect(qrNode(hidden).properties.image?.url).toBe("");
    expect(
      hidden.nodes
        .filter((n) => n.properties.meta?.visible !== false)
        .some((n) => n.properties.text?.content.includes("识别本图")),
    ).toBe(false);
  });

  it("保持横版分页前缀与名称标签的双向引用", () => {
    const cover = { ...project, layout: "cover" } as const;
    const graph = buildRegularGraph(cover, images);
    const next = buildRegularGraph(
      { ...cover, theme: "builtin-sakura", showNames: false },
      images,
    );
    expect(buildRegularGraph(cover, images)).toEqual(graph);
    expect(graph.nodes.map(({ id }) => id)).toEqual(
      next.nodes.map(({ id }) => id),
    );
    const papers = graph.nodes.filter(({ id }) => id.startsWith("videoCover_"));
    expect(papers.map(({ y, width, height }) => [y, width, height])).toEqual([
      [360, 1280, 720],
      [1104, 1280, 720],
    ]);
    const avatar = next.nodes.find(
      ({ properties: { assetLibrary } }) => assetLibrary === "shikigami",
    )!;
    const label = next.nodes.find(
      ({ id }) => id === avatar.properties.assetName?.labelNodeId,
    )!;
    expect(label.properties.templateBinding).toEqual({
      kind: "assetName",
      ownerId: avatar.id,
    });
    expect(label.properties.meta).toMatchObject({
      assetNameOwnerId: avatar.id,
      visible: false,
    });
  });

  it("保留自定义模板连线的端点、锚点和走线偏移", () => {
    const template = createBuiltinTeamTemplates().find(
      (item) => item.id === project.theme,
    )!;
    const title = titleNode(template.graph);
    const avatar = template.graph.nodes.find(
      ({ properties: { templateBinding: b } }) =>
        b?.kind === "asset" && b.slot === 1 && b.role === "main",
    )!;
    const edge = {
      id: "route",
      type: "polyline",
      sourceNodeId: title.id,
      sourceAnchorId: title.id + "_1",
      targetNodeId: avatar.id,
      targetAnchorId: avatar.id + "_0",
      startPoint: { x: title.x!, y: title.y! },
      endPoint: { x: avatar.x!, y: avatar.y! },
      pointsList: [{ x: 540, y: 380 }],
      text: { x: 540, y: 370, value: "攻略" },
    };
    template.graph.edges.push(edge);
    const both = {
      ...project,
      entries: [first, { ...first, id: second.id }],
      customTemplate: template,
    };
    const graph = buildRegularGraph(both, images);
    expect(buildRegularGraph(both, images)).toEqual(graph);
    const card = importedCard(graph, second.id);
    const [route] = card.edges as (typeof edge)[];
    const cardTitle = titleNode(card);
    const target = card.nodes.find(({ id }) => id === route.targetNodeId)!;
    const dx = cardTitle.x! - title.x!;
    const dy = cardTitle.y! - title.y!;
    expect(route).toMatchObject({
      sourceNodeId: cardTitle.id,
      sourceAnchorId: cardTitle.id + "_1",
      targetAnchorId: target.id + "_0",
      startPoint: { x: cardTitle.x, y: cardTitle.y },
      endPoint: { x: target.x, y: target.y },
      pointsList: [{ x: 540 + dx, y: 380 + dy }],
      text: { x: 540 + dx, y: 370 + dy, value: "攻略" },
    });
  });

  it("显式无模板时沿用原始图标布局，并为标题和图标保留稳定 ID", () => {
    const basic = { ...project, theme: "" };
    const graph = buildRegularGraph(basic, images);
    expect(buildRegularGraph(basic, images)).toEqual(graph);
    expect(
      titleNode(importedCard(graph, first.id)).properties.text?.content,
    ).toBe(first.title);
    expect(
      graph.nodes.every(
        ({ type }) => type === "textNode" || type === "assetSelector",
      ),
    ).toBe(true);
  });
});
