import { mergeDojoGraph } from "@/utils/dojoMerge";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { loadAssetCatalog } from "@/configs/assetCatalog";
import { validateRootDocumentV1, type GraphDocument } from "@/ts/schema";
import type { DojoEntry, DojoProject } from "@/types/dojo";
import { buildDojoGraph, hasGroupedLongConfigs } from "@/utils/dojoGraph";
import { restoreDojo } from "@/utils/dojoProject";
import { createDojoSources } from "@/utils/dojoSources";
import { createTeamCodeQrDataUrl } from "@/utils/teamCodeQr";
import { graphAsRoot } from "@/utils/teamTemplate";

beforeAll(async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        schemaVersion: 1,
        catalogVersion: "dojo-graph-test",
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

function entry(
  id: string,
  role: DojoEntry["role"],
  enabled = role === "config",
): DojoEntry {
  const members = Array.from({ length: 6 }, (_, index) => ({
    index,
    kind: index === 0 ? "onmyoji" : "shikigami",
    occupied: index < 2,
    id: index === 0 ? 10 : index === 1 ? 389 : null,
    skills: [],
    yuhunSetGroups: index === 1 && enabled ? [[47]] : [],
    twoPieceEffectIds: [],
  }));
  return {
    id,
    role,
    title: "同名阵容",
    speed: "晴明 > 136",
    operation: "先标记首领",
    source: {
      teamName: "原队名",
      slotCount: members.length,
      formation: { version: 1, members, teamDescription: "" },
      entities: [
        {
          index: 1,
          occupied: true,
          kind: "shikigami",
          shikigamiId: 389,
          yuhunConfigEnabled: enabled,
        },
      ],
      editableTargets: [
        {
          entityIndex: 1,
          shikigamiId: 389,
          yuhunConfigEnabled: enabled,
          metricId: 7,
        },
      ],
    },
  };
}

const config = entry("00000000-0000-4000-8000-000000000001", "config");
const first = entry("00000000-0000-4000-8000-000000000002", "battle");
const second = entry("00000000-0000-4000-8000-000000000003", "battle");
const project: DojoProject = {
  version: 1,
  entries: [config, first, second],
  theme: "builtin-white",
  title: "道馆攻略",
  note: "适用当前版本",
  presentation: { mode: "original", names: "full" },
  showNames: true,
  showSpeed: true,
  showQr: true,
};

const ownNodes = (graph: GraphDocument, entry: DojoEntry) =>
  graph.nodes.filter(
    ({ properties: { meta } }) =>
      meta?.dojoEntryId === entry.id && !meta.dojoShared,
  );

describe("buildDojoGraph", () => {
  it("相同原码可用于不同的翻牌策略，隐藏码重开后补回原图不会新增或覆盖策略", async () => {
    const code = "#TA#battle-dojo";
    const input = {
      ...first,
      code,
      source: { ...first.source, raw: code, extra: "not-for-export" },
    };
    const cache = createDojoSources();
    const { entries } = await cache.append(
      [],
      [
        { ...config, code: "#TA#config-dojo" },
        { ...input, title: "速攻", scene: "先手" },
        { ...input, title: "中速", operation: "先标记" },
      ],
    );
    expect(new Set(entries.map((e) => e.id)).size).toBe(3);
    const saved = JSON.stringify({ ...project, entries, showQr: false });
    expect(saved).not.toMatch(/#TA#|not-for-export|data:image/);
    const restored = restoreDojo(JSON.parse(saved))!;
    const { graph, result } = buildDojoGraph(restored);
    expect(result.matched).toBe(2);
    expect(result.battles[0]).toMatchObject({ title: "速攻", scene: "先手" });
    expect(result.battles[1]).toMatchObject({
      title: "中速",
      operation: "先标记",
    });
    const reloaded = createDojoSources();
    expect(reloaded.urls(restored, graph).size).toBe(0);
    expect(await reloaded.lookup(restored.entries, code)).toEqual(entries[1]);
    expect(
      await reloaded.lookup(restored.entries, "#TA#different"),
    ).toBeUndefined();
    const attached = await reloaded.append(restored.entries, [input], true);
    expect(attached.entries).toEqual(entries);
    expect(attached.restored).toBe(1);
    const urls = reloaded.urls(restored, graph);
    expect(urls.size).toBe(2);
    expect(urls.get(entries[1].id)).toBe(urls.get(entries[2].id));
    const visible = buildDojoGraph({ ...restored, showQr: true }, urls).graph;
    expect(createDojoSources().urls(restored, visible)).toEqual(urls);
    for (const row of restored.entries.slice(1)) {
      const qr = ownNodes(visible, row).find(
        (n) => n.properties.templateBinding?.kind === "teamQr",
      )!;
      expect(qr.width! % row.qrModules!).toBe(0);
      expect(qr.width! / row.qrModules!).toBeGreaterThanOrEqual(4);
      expect(Number.isInteger(qr.x! - qr.width! / 2)).toBe(true);
      expect(Number.isInteger(qr.y! - qr.height! / 2)).toBe(true);
    }
  });

  it("无法还原来源时不生成错误的关联", () => {
    for (const row of [
      { ...first, id: undefined },
      { ...first, role: "unknown" },
      { ...first, source: {} },
      config,
    ]) {
      expect(
        restoreDojo({ ...project, entries: [config, row] }),
      ).toBeUndefined();
    }
  });

  it("将重名的配置码和翻牌码排在同一画布并保留各自归属", () => {
    const { graph, result } = buildDojoGraph(project);
    expect(result.matched).toBe(2);
    expect(result.battles[0].members[1].sets).toBe("狂骨");
    expect(validateRootDocumentV1(graphAsRoot(graph)).valid).toBe(true);
    expect(new Set(graph.nodes.map(({ id }) => id)).size).toBe(
      graph.nodes.length,
    );
    const papers = graph.nodes.filter((node) =>
      node.id.startsWith("linkedPaper_"),
    );
    expect(papers.map((node) => node.properties.meta)).toMatchObject([
      { dojoEntryId: first.id, dojoShared: true },
      { dojoEntryId: config.id, dojoShared: true },
    ]);
    expect(papers[0].y! - papers[0].height! / 2).toBe(0);
    expect(papers[1].y! - papers[1].height! / 2).toBe(papers[0].height);
    expect(
      graph.nodes.every(({ properties: { meta } }) => meta?.dojoEntryId),
    ).toBe(true);
    for (const row of project.entries) {
      expect(
        ownNodes(graph, row).some(({ type }) => type === "assetSelector"),
      ).toBe(true);
    }
    const redrawn = buildDojoGraph({
      ...project,
      title: "不同的标题",
      theme: "builtin-ink",
      entries: [{ ...second, title: "改名" }, config, first],
    }).graph;
    for (const row of project.entries) {
      expect(ownNodes(redrawn, row).map(({ id }) => id)).toEqual(
        ownNodes(graph, row).map(({ id }) => id),
      );
    }
  });

  it("每队使用对应二维码，名称和配速链可独立关闭", async () => {
    const images = new Map([
      [first.id, await createTeamCodeQrDataUrl("#TA#battle-one")],
      [second.id, await createTeamCodeQrDataUrl("#TA#battle-two")],
    ]);
    const graph = buildDojoGraph(project, images).graph;
    for (const row of project.entries) {
      const qr = ownNodes(graph, row).find(
        ({ properties }) => properties.templateBinding?.kind === "teamQr",
      );
      expect(qr?.properties.image?.url).toBe(images.get(row.id));
    }
    const hidden = buildDojoGraph(
      { ...project, showNames: false, showSpeed: false, showQr: false },
      images,
    ).graph;
    const texts = hidden.nodes.flatMap(({ properties }) =>
      properties.text ? [properties.text.content] : [],
    );
    expect(texts).toContain("晴明");
    expect(texts).toContain("先标记首领");
    expect(texts).not.toContain("须佐之男");
    expect(texts).not.toContain("配速");
    expect(
      hidden.nodes.some(
        ({ properties }) => properties.templateBinding?.kind === "teamQr",
      ),
    ).toBe(false);
  });

  it("显式配置组没有启用配装时仍可通过阵容定位", () => {
    const empty = entry(config.id, "config", false);
    const { graph, result } = buildDojoGraph({ ...project, entries: [empty] });
    expect(result.configs[0].members).toHaveLength(0);
    expect(ownNodes(graph, empty)).toHaveLength(1);
    expect(ownNodes(graph, empty)[0].properties.text?.content).toBe(
      "没有已开启配装的式神",
    );
  });
});

it("长图移动首队后共用题图和手改标题保留，码区独立于树的正文定位", async () => {
  const long = {
    ...project,
    layout: "dojo" as const,
    dojoLayout: "long" as const,
  };
  const urls = new Map([
    [first.id, await createTeamCodeQrDataUrl("#TA#long")],
    [second.id, await createTeamCodeQrDataUrl("#TA#next")],
  ]);
  const { graph } = buildDojoGraph(long, urls);
  const reordered = buildDojoGraph(
    { ...long, entries: [second, first, config] },
    urls,
  ).graph;
  const ids = graph.nodes.map((n) => n.id);
  expect(new Set(ids).size).toBe(ids.length);
  expect(backgroundOf(graph).id).toBe(backgroundOf(reordered).id);
  const live = structuredClone(graph);
  const heading = live.nodes.find(
    (n) => n.properties.meta?.name === "攻略标题",
  )!;
  heading.properties.text!.content = "我手写的标题";
  const merged = mergeDojoGraph(graph, live, reordered);
  expect(
    merged.nodes.find((n) => n.id === heading.id)?.properties.text?.content,
  ).toBe("我手写的标题");
  for (const row of [first, second]) {
    const code = merged.nodes.find(
      (n) =>
        n.properties?.meta?.dojoEntryId === row.id &&
        n.properties.templateBinding?.kind === "teamQr",
    )!;
    expect(code.properties.meta?.dojoShared).toBe(true);
    expect(code.properties.image?.url).toBe(urls.get(row.id));
    expect(code.y!).toBeGreaterThan(
      Math.max(...ownNodes(merged, row).map((n) => n.y!)),
    );
  }
  function backgroundOf(g: GraphDocument) {
    return g.nodes.find((n) => n.id.startsWith("linkedPaper_long_"))!;
  }
});

it("旧长图首次重排时移除分组装饰，保留配装来源、手改文案和位移", async () => {
  const empty = entry("empty-config", "config", false);
  const last = { ...config, id: "last-config", title: "第二组" };
  const long = {
    ...project,
    layout: "dojo" as const,
    dojoLayout: "long" as const,
    entries: [config, first, empty, last],
  };
  const urls = new Map([
    [last.id, await createTeamCodeQrDataUrl("#TA#last-config")],
  ]);
  const { graph: oldGraph } = buildDojoGraph(long, urls, {
    legacyGroupedConfigs: true,
  });
  const live = structuredClone(oldGraph);
  // A deleted title band must not hide the remaining legacy headings.
  live.nodes = live.nodes.filter((node) => !node.id.endsWith("_titleBand"));
  expect(hasGroupedLongConfigs(live)).toBe(true);
  const { graph: previous } = buildDojoGraph(long, urls, {
    legacyGroupedConfigs: hasGroupedLongConfigs(live),
  });
  const { graph: next } = buildDojoGraph(long, urls);
  expect(hasGroupedLongConfigs(next)).toBe(false);
  const rowId = `dojo_${last.id}_config_member_0_metric`;
  const edited = live.nodes.find((node) => node.id === rowId)!;
  edited.properties.text!.content = "手改指标";
  edited.y! += 17;

  const merged = mergeDojoGraph(previous, live, next);
  expect(hasGroupedLongConfigs(merged)).toBe(false);
  expect(new Set(merged.nodes.map(({ id }) => id))).toEqual(
    new Set(next.nodes.map(({ id }) => id)),
  );
  expect(validateRootDocumentV1(graphAsRoot(merged)).valid).toBe(true);
  expect(merged.nodes.find(({ id }) => id === rowId)).toMatchObject({
    y: next.nodes.find(({ id }) => id === rowId)!.y! + 17,
    properties: { text: { content: "手改指标" } },
  });
  const rowSources = merged.nodes
    .filter(({ id }) => id.endsWith("_config_member_0_paper"))
    .map(({ properties }) => properties.meta?.dojoEntryId);
  expect(rowSources).toEqual([config.id, last.id]);
  for (const node of merged.nodes.filter(({ id }) => id !== rowId)) {
    const proposed = next.nodes.find(({ id }) => id === node.id)!;
    expect({ x: node.x, y: node.y, height: node.height }).toEqual({
      x: proposed.x,
      y: proposed.y,
      height: proposed.height,
    });
  }

  const renamed = live.nodes.find((node) =>
    node.id.endsWith("_config_heading"),
  )!;
  renamed.properties.text!.content = "手改分组标题";
  expect(() => mergeDojoGraph(previous, live, next)).toThrow("配装标题");
});
