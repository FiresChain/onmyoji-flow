import { mergeDojoGraph } from "@/utils/dojoMerge";
import { placeLongContent } from "@/utils/longContent";
import { pvpThemes } from "@/configs/pvpThemes";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { loadAssetCatalog } from "@/configs/assetCatalog";
import { validateRootDocumentV1, type GraphDocument } from "@/ts/schema";
import type { DojoEntry, DojoProject } from "@/types/dojo";
import {
  buildDojoGraph,
  hasGroupedLongConfigs,
  hasLegacyGuidePreface,
} from "@/utils/dojoGraph";
import { restoreDojo } from "@/utils/dojoProject";
import { createDojoSources } from "@/utils/dojoSources";
import { createTeamCodeQrDataUrl } from "@/utils/teamCodeQr";
import { createGuideProject } from "@/utils/guideLab/guideProject";
import {
  applyTeamEntryDraft,
  createTeamEntryDraft,
  setTeamBuildRef,
  teamEntryDraftChanged,
} from "@/utils/teamEntryEdit";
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
  it.each(["long", "pages"] as const)(
    "旧版 %s 首次重排移除自动生成的前言，保护手动修改的文字",
    (dojoLayout) => {
      const saved = restoreDojo({ ...project, dojoLayout })!;
      const previous = buildDojoGraph(saved, undefined, {
        legacyGuidePreface: true,
      }).graph;
      const proposal = buildDojoGraph(saved).graph;
      expect(hasLegacyGuidePreface(previous)).toBe(true);
      expect(hasLegacyGuidePreface(proposal)).toBe(false);
      expect(saved.note).toBe(project.note);
      expect(previous.nodes[0].height).toBeGreaterThan(
        proposal.nodes[0].height!,
      );

      const live = structuredClone(previous);
      const operation = live.nodes.find((node) =>
        node.id.endsWith("_battle_operation"),
      )!;
      operation.properties.text!.content = "手改操作说明";
      const merged = mergeDojoGraph(previous, live, proposal);
      expect(hasLegacyGuidePreface(merged)).toBe(false);
      expect(
        merged.nodes.find(({ id }) => id === operation.id)?.properties.text
          ?.content,
      ).toBe("手改操作说明");
      expect(
        merged.nodes.some(
          ({ properties }) => properties.text?.content === saved.note,
        ),
      ).toBe(false);

      const preface = live.nodes.find(({ id }) =>
        id.endsWith("_page_noticeText"),
      )!;
      preface.properties.text!.content = "手改旧前言";
      expect(() => mergeDojoGraph(previous, live, proposal)).toThrow(
        "本次排版会移除手动修改过的「注意事项」",
      );
    },
  );

  it("在同一画布排版两种阵容来源并支持双向指定配装", () => {
    const buildId = "00000000-0000-4000-8000-000000000020";
    const guide = createGuideProject(
      {
        title: "",
        matchups: [
          {
            condition: "对方先手",
            base: [
              {
                label: "抗压翻牌",
                picks: [["须佐", "须佐之男"], ["待核对式神"], [], [], []],
                onmyoji: ["晴明"],
                buildRefs: { "1": [`code:${config.id}:1`, buildId] },
              },
            ],
            changes: [
              {
                when: "对方减员",
                pickOverrides: { "2": ["另一名未知式神"] },
              },
            ],
            operations: ["控制后集火"],
          },
        ],
        builds: [
          {
            buildId,
            hero: "须佐之男",
            sets: "破势",
            main246: [["速度"], ["攻击"], ["暴击伤害"]],
            twoPiece: "荒骷髅",
            metric: null,
            requirements: [{ kind: "hard", value: "速度 ≥180" }],
            notes: ["结界内生效"],
          },
        ],
        onmyoji: [{ name: "晴明", skills: ["言灵·守"], when: "用于先手" }],
        unresolved: ["原文的隐藏条件"],
      },
      project.theme,
    );
    const battle = {
      ...first,
      buildRefs: { "1": { entryId: `text-${buildId}`, slot: 1 } },
    };
    const mixed: DojoProject = {
      ...project,
      entries: [config, battle],
      guide,
      title: "共用攻略",
      presentation: { ...project.presentation, names: "short" },
    };
    const qr = new Map([[first.id, "data:image/png;base64,AA=="]]);
    const moon = buildDojoGraph(
      { ...mixed, theme: "builtin-moon", dojoLayout: "long" },
      qr,
    ).graph;
    const beforeTable = moon.nodes.filter(
      (n) =>
        n.y! <
        moon.nodes.find((n) => n.properties.text?.content === "御魂配置")!.y!,
    );
    const labels = beforeTable
      .map((n) => n.properties.text?.content || "")
      .join(" ");
    expect(labels).toContain("#01");
    expect(labels).toContain("#02");
    expect(labels).not.toMatch(/狂骨|破势|速度 ≥180/);
    expect(
      moon.nodes
        .filter((n) => n.properties.meta?.name === "配装序号")
        .map((n) => n.properties.text?.content),
    ).toEqual(["01", "02"]);
    expect(new Set(moon.nodes.map((n) => n.id)).size).toBe(moon.nodes.length);
    const long = buildDojoGraph({ ...mixed, dojoLayout: "long" }, qr);
    const pages = buildDojoGraph({ ...mixed, dojoLayout: "pages" }, qr);
    const owner = guide.keys.matchups[0];
    for (const { graph, result } of [long, pages]) {
      expect(result.battles[0].members[1]).toMatchObject({ sets: "破势" });
      expect(result.battles[1].members[0]).toMatchObject({
        name: "须佐",
        sets: "狂骨",
      });
      expect(result.battles[1].alternatives?.["1"][0]).toMatchObject({
        sets: "破势",
      });
      expect(validateRootDocumentV1(graphAsRoot(graph)).valid).toBe(true);
      expect(new Set(graph.nodes.map(({ id }) => id)).size).toBe(
        graph.nodes.length,
      );
      const text = graph.nodes.flatMap(
        ({ properties }) => properties.text?.content ?? [],
      );
      expect(text).toEqual(
        expect.arrayContaining([
          "共用攻略",
          "控制后集火",
          "待核对式神",
          "另一名未知式神",
          "晴明　言灵·守",
          "用于先手",
          "原文的隐藏条件",
        ]),
      );
      expect(text.some((value) => value.includes("结界内生效"))).toBe(true);
      expect(
        graph.nodes.some(
          ({ id }) =>
            id === `dojo_${owner.id}_battle_${owner.changes[0]}_heading`,
        ),
      ).toBe(true);
      for (const entryId of [
        owner.id,
        guide.keys.builds[0],
        guide.keys.onmyoji[0],
        guide.keys.unresolved[0],
      ]) {
        expect(
          graph.nodes.some(
            ({ properties: { meta } }) =>
              meta?.dojoEntryId === entryId && !meta.dojoShared,
          ),
        ).toBe(true);
      }
      expect(
        graph.nodes.filter(
          ({ properties }) => properties.templateBinding?.kind === "teamQr",
        ),
      ).toHaveLength(1);
    }
    expect(
      long.graph.nodes.filter(({ id }) => id.startsWith("linkedPaper_")),
    ).toHaveLength(1);
    expect(
      pages.graph.nodes.filter(({ id }) => id.startsWith("linkedPaper_"))
        .length,
    ).toBeGreaterThan(1);
    const unbound = buildDojoGraph({
      ...mixed,
      entries: [config, first],
    }).result;
    expect(unbound.battles[0].members[1].sets).toBe("");
    expect(unbound.warnings).toEqual(
      expect.arrayContaining([expect.stringContaining("不同的配装来源")]),
    );
  });

  it("保留指定配装与原码二维码，重开后仍引用准确的条目和槽位", async () => {
    const cache = createDojoSources();
    const code = "#TA#linked-build-ref";
    const [battle] = (await cache.append([], [{ ...first, code }])).entries;
    const draft = createTeamEntryDraft(battle);
    const ref = { entryId: config.id, slot: 1 };
    setTeamBuildRef(draft, 1, ref);
    expect(teamEntryDraftChanged(battle, draft)).toBe(true);
    expect(battle.buildRefs).toBeUndefined();
    const edited = applyTeamEntryDraft(battle, draft);
    expect(edited.source).toBe(battle.source);
    expect(edited.edited).toBeUndefined();
    expect(await cache.lookup([edited], code)).toBe(edited);
    expect(
      cache
        .urls({ ...project, entries: [edited] }, { nodes: [], edges: [] })
        .get(battle.id),
    ).toBeTruthy();

    const other = { ...config, id: "other-config" };
    const saved = { ...project, entries: [other, edited, config] };
    const reopened = restoreDojo(JSON.parse(JSON.stringify(saved)))!;
    const restored = reopened.entries[1];
    expect(restored.buildRefs).toEqual({ "1": ref });
    const reopenedDraft = createTeamEntryDraft(restored);
    expect(teamEntryDraftChanged(restored, reopenedDraft)).toBe(false);
    const renamed = { ...config, title: "选中的配置" };
    const output = buildDojoGraph({
      ...reopened,
      entries: [other, restored, renamed],
    });
    expect(output.result.battles[0].members[1].sourceTitle).toBe("选中的配置");

    const missingSource = restoreDojo({
      ...project,
      entries: [other, edited],
    })!;
    expect(buildDojoGraph(missingSource).result.matched).toBe(0);
    setTeamBuildRef(reopenedDraft, 1);
    expect(restored.buildRefs).toEqual({ "1": ref });
    expect(teamEntryDraftChanged(restored, reopenedDraft)).toBe(true);
    const cleared = applyTeamEntryDraft(restored, reopenedDraft);
    expect(cleared.buildRefs).toBeUndefined();
    expect(
      buildDojoGraph({ ...project, entries: [other, cleared] }).result.matched,
    ).toBe(1);
  });

  it("读取时过滤无效的配装引用字段，并保留可重新关联的引用", () => {
    const entries = [
      {
        ...first,
        buildRefs: {
          "0": { entryId: config.id, slot: 1 },
          "1": { entryId: "absent-config", slot: 6, secret: "ignored" },
          "2": { entryId: config.id, slot: 0 },
          "3": { entryId: config.id, slot: 1.5 },
          "4": { entryId: "invalid\nid", slot: 1 },
          "5": [config.id, 1],
          "6": { entryId: config.id, slot: 1 },
        },
      },
    ];
    expect(restoreDojo({ ...project, entries })?.entries[0].buildRefs).toEqual({
      "1": { entryId: "absent-config", slot: 6 },
    });
  });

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

  it.each(["long", "pages"] as const)(
    "%s 按预设取码内说明，保留手写说明及显式留空",
    (dojoLayout) => {
      const source = {
        ...first.source,
        formation: {
          ...(first.source.formation as object),
          teamDescription: "码内的操作说明",
        },
      };
      const saved: DojoProject = {
        ...project,
        dojoLayout,
        entries: [
          config,
          { ...first, source, operation: undefined },
          { ...second, source, operation: "手写的文字说明" },
          { ...second, id: "blank", source, operation: "" },
        ],
      };
      const draw = (settings: DojoProject) =>
        buildDojoGraph(restoreDojo(settings)!).graph.nodes.flatMap(
          ({ properties }) =>
            properties.text ? [properties.text.content] : [],
        );
      const visible = draw(saved);
      expect(visible.filter((text) => text === "码内的操作说明")).toHaveLength(
        1,
      );
      expect(visible).toContain("手写的文字说明");

      const hidden = draw({
        ...saved,
        presentation: { ...saved.presentation, rules: { hidden: ["note"] } },
      });
      expect(hidden).not.toContain("码内的操作说明");
      expect(hidden).toContain("手写的文字说明");
      expect(hidden).not.toContain(saved.note);
      expect(draw(saved)).toContain("码内的操作说明");
    },
  );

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

it("已保存的思祸石长图重排时更新自动题图与装饰，保留手改内容和作者信息", () => {
  const long: DojoProject = {
    ...project,
    layout: "dojo",
    dojoLayout: "long",
    longEdition: "article",
    theme: "pvp-si-huo-shi",
    longSections: { author: true },
  };
  const old = buildDojoGraph(long, undefined, { pvpEdition: "legacy" }).graph;
  const live = structuredClone(old);
  const find = (graph: GraphDocument, key: string) =>
    graph.nodes.find((n) => n.id.endsWith(key))!;
  find(live, "_page_heading").properties.text!.content = "我的翻牌";
  find(live, "_page_authorName").properties.text!.content = "作者署名";
  const next = buildDojoGraph(long).graph;
  const merged = mergeDojoGraph(old, live, next);
  const art = (graph: GraphDocument) =>
    find(graph, "_page_illustration").properties.image!.url;
  expect(art(merged)).not.toBe(art(old));
  expect(art(merged)).toBe(art(next));
  expect(find(merged, "_page_heading").properties.text!.content).toBe(
    "我的翻牌",
  );
  expect(find(merged, "_page_authorName").properties.text!.content).toBe(
    "作者署名",
  );
  expect(find(merged, "_battle_pickBands").properties.vector).toEqual(
    find(next, "_battle_pickBands").properties.vector,
  );
  expect(find(merged, "_battle_noteCorners")).toBeDefined();
  expect(merged.nodes[0].properties.meta?.pvpArtLayout).toBe("ink");
  const again = mergeDojoGraph(next, merged, next);
  expect(again.nodes.map((n) => n.id)).toEqual(merged.nodes.map((n) => n.id));
});

it.each(["long", "pages"] as const)(
  "禅吞凤 %s 从旧配色重排时保留手改标题和编号，自动题图更新",
  (dojoLayout) => {
    const guide: DojoProject = {
      ...project,
      layout: "dojo",
      dojoLayout,
      longEdition: "article",
      theme: "pvp-chan-tun-feng",
    };
    const before = buildDojoGraph(guide, undefined, {
      pvpEdition: "studio",
    }).graph;
    const next = buildDojoGraph(guide).graph;
    const live = structuredClone(before);
    const field = (graph: GraphDocument, key: string) =>
      graph.nodes.find((n) => n.id.endsWith(key))!.properties;
    field(live, "_page_heading").text!.content = "我的翻牌";
    field(live, "_battle_number").style.textStyle!.fontSize = 37;
    const merged = mergeDojoGraph(before, live, next);
    expect(field(merged, "_page_heading").text!.content).toBe("我的翻牌");
    expect(field(merged, "_battle_number").style.textStyle!.fontSize).toBe(37);
    const cover = (graph: GraphDocument) =>
      field(graph, "_page_illustration").image!.url;
    expect(cover(merged)).not.toBe(cover(before));
    expect(cover(merged)).toBe(cover(next));
    expect(field(merged, "_battle_number").style.textStyle!.color).toBe(
      field(next, "_battle_number").style.textStyle!.color,
    );
  },
);

it("已有意象长图可换用工作室原稿，连续切换保留手改且无残余图层", () => {
  const long: DojoProject = {
    ...project,
    layout: "dojo",
    dojoLayout: "long",
    longEdition: "article",
    theme: "pvp-si-tun-huo",
    longSections: { author: true },
  };
  let before = buildDojoGraph(long, undefined, { pvpEdition: "imagery" }).graph;
  let live = structuredClone(before);
  const find = (graph: GraphDocument, key: string) =>
    graph.nodes.find((node) => node.id.endsWith(key))!;
  find(live, "_page_illustration").properties.image!.url =
    "data:image/webp;base64,b2xk";
  find(live, "_battle_operation").properties.text!.content = "手改打法";
  for (const { id } of pvpThemes) {
    const next = buildDojoGraph({ ...long, theme: id }).graph;
    live = mergeDojoGraph(before, live, next);
    expect(find(live, "_page_illustration").properties.image?.url).toBe(
      find(next, "_page_illustration").properties.image?.url,
    );
    expect(find(live, "_battle_operation").properties.text?.content).toBe(
      "手改打法",
    );
    expect(live.nodes.map((n) => n.id).sort()).toEqual(
      next.nodes.map((n) => n.id).sort(),
    );
    if (id !== "pvp-si-huo-shi") {
      expect(find(live, "_battle_chapterDetail").zIndex).toBeGreaterThan(
        find(live, "_battle_crest").zIndex!,
      );
      expect(find(live, "_page_coverRight").properties.meta?.pvpOrnament).toBe(
        "mirror",
      );
    }
    before = next;
  }
});

it("确认换主题后重建删改过的图案，保留同名副本、固定题图和手改文案", () => {
  const long: DojoProject = {
    ...project,
    layout: "dojo",
    dojoLayout: "long",
    longEdition: "article",
    theme: "pvp-shen-long-ping",
  };
  const previous = buildDojoGraph(long).graph;
  const live = structuredClone(previous);
  const find = (g: GraphDocument, key: string) =>
    g.nodes.find((n) => n.id.endsWith(key))!;
  const formerMark = find(live, "_page_titleMarkRight");
  formerMark.x! += 15;
  formerMark.properties.style.opacity = 0.41;
  const copy = { ...structuredClone(formerMark), id: "my-decoration" };
  live.nodes.push(copy);
  const currentMark = find(live, "_battle_battleMark");
  currentMark.x! += 50;
  currentMark.properties.meta!.visible = false;
  currentMark.properties.style.width = 42;
  const crest = find(live, "_battle_crest");
  crest.properties.style.opacity = 0.1;
  const deleted = find(live, "_battle_operationMark");
  live.nodes = live.nodes.filter((n) => n.id !== deleted.id);
  const note = find(live, "_battle_operation");
  note.x! += 12;
  note.properties.text = {
    rich: true,
    content: '<p><strong style="color:red">保留打法</strong></p>',
  };
  Object.assign(note.properties.style.textStyle!, {
    fontSize: 35,
    fontWeight: 900,
    color: "#009900",
  });
  const url = "data:image/jpeg;base64,/9j/2Q==";
  placeLongContent(live, { cover: url }, long.theme);
  const target = buildDojoGraph({ ...long, theme: "pvp-si-huo-shi" }).graph;
  expect(() => mergeDojoGraph(previous, live, target)).toThrow("角色纹样");
  const result = mergeDojoGraph(previous, live, target, undefined, {
    resetThemeArt: true,
  });
  expect(result.nodes.some((n) => n.id === formerMark.id)).toBe(false);
  expect(find(result, copy.id)).toEqual(copy);
  for (const { id } of [currentMark, crest, deleted]) {
    expect(find(result, id)).toEqual(find(target, id));
  }
  expect(find(result, "_page_illustration").properties.image?.url).toBe(url);
  const edited = find(result, note.id);
  const initial = find(target, note.id);
  expect(edited.properties.text?.content).toBe(
    "<p><strong>保留打法</strong></p>",
  );
  expect(edited.properties.style.textStyle).toMatchObject({
    fontSize: 35,
    fontWeight: 900,
    color: initial.properties.style.textStyle?.color,
  });
  expect(edited.x).toBe(initial.x! + 12);
  expect(note.properties.text.content).toContain("color:red");
  const returned = mergeDojoGraph(target, result, previous, undefined, {
    resetThemeArt: true,
  });
  expect(find(returned, formerMark.id)).toEqual(find(previous, formerMark.id));
  expect(find(returned, copy.id)).toEqual(copy);
});

it("长图固定题图跟随首张分页，其他页用主题图，切回长图还原题图", () => {
  const long: DojoProject = {
    ...project,
    layout: "dojo",
    dojoLayout: "long",
    longEdition: "article",
    theme: "builtin-sakura",
  };
  const initial = buildDojoGraph(long).graph;
  const live = structuredClone(initial);
  const cover = "data:image/jpeg;base64,/9j/2Q==";
  placeLongContent(live, { cover }, long.theme);
  const switched = buildDojoGraph({ ...long, theme: "pvp-si-huo-shi" }).graph;
  const image = (graph: GraphDocument) =>
    graph.nodes.find((n) => n.id === "dojo_long_page_illustration")!.properties
      .image?.url;
  expect(image(mergeDojoGraph(initial, live, switched))).toBe(cover);
  const pages = buildDojoGraph({ ...long, dojoLayout: "pages" }).graph;
  const paged = mergeDojoGraph(initial, live, pages);
  const covers = paged.nodes
    .filter((node) => node.id.endsWith("_page_illustration"))
    .sort((a, b) => a.y! - b.y!);
  expect(covers).toHaveLength(2);
  expect(covers[0].properties.image?.url).toBe(cover);
  expect(covers[0].properties.meta?.fixedCover).toBe(true);
  expect(covers[1].properties.image?.url).toBe(image(initial));
  const back = mergeDojoGraph(pages, paged, initial);
  expect(image(back)).toBe(cover);
  covers[1].properties.image!.url = "data:image/png;base64,AA==";
  expect(() => mergeDojoGraph(pages, paged, initial)).toThrow("分页题图");
  expect(image(live)).toBe(cover);
});

it.each(pvpThemes.map(({ id }) => id))(
  "%s 的未修改画布可在长图和分页间往返，保留对局与配置归属",
  (theme) => {
    const settings: DojoProject = {
      ...project,
      theme,
      layout: "dojo",
      longEdition: "article",
      longSections: { author: true, footer: true },
    };
    const draw = (dojoLayout: "long" | "pages") =>
      buildDojoGraph({ ...settings, dojoLayout }).graph;
    const long = draw("long");
    const pages = draw("pages");
    const merged = mergeDojoGraph(long, structuredClone(long), pages);
    const returned = mergeDojoGraph(pages, merged, draw("long"));

    const covers = (graph: GraphDocument) =>
      graph.nodes.filter(({ id }) => id.endsWith("_page_illustration"));
    expect(covers(merged)).toHaveLength(2);
    expect(covers(returned)).toHaveLength(1);
    expect(covers(merged).map((node) => node.properties.image?.url)).toEqual(
      Array(2).fill(covers(long)[0].properties.image?.url),
    );
    for (const graph of [merged, returned]) {
      expect(validateRootDocumentV1(graphAsRoot(graph)).valid).toBe(true);
      const ids = graph.nodes.map(({ id }) => id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const row of settings.entries) {
        expect(
          ownNodes(graph, row).some(({ type }) => type === "assetSelector"),
        ).toBe(true);
      }
    }
  },
);

it("分页因阵容排序、删除和插入更换首队时可重建页首与题图", () => {
  const third = entry("00000000-0000-4000-8000-000000000004", "battle");
  const fourth = entry("00000000-0000-4000-8000-000000000005", "battle");
  const draw = (entries: DojoEntry[]) =>
    buildDojoGraph({
      ...project,
      layout: "dojo",
      dojoLayout: "pages",
      theme: "pvp-si-tun-huo",
      entries,
    }).graph;
  let before = draw([first, second, third, config]);
  let live = structuredClone(before);
  for (const [entries, pageOwners] of [
    [
      [second, third, first, config],
      [second, first, config],
    ],
    [
      [third, first, config],
      [third, config],
    ],
    [
      [fourth, third, first, config],
      [fourth, first, config],
    ],
  ]) {
    const next = draw(entries);
    live = mergeDojoGraph(before, live, next);
    expect(
      live.nodes
        .filter(({ id }) => id.endsWith("_page_illustration"))
        .sort((a, b) => a.y! - b.y!)
        .map(({ properties }) => properties.meta?.dojoEntryId),
    ).toEqual(pageOwners.map(({ id }) => id));
    for (const row of entries) {
      expect(
        ownNodes(live, row).some(({ type }) => type === "assetSelector"),
      ).toBe(true);
    }
    before = next;
  }
});

it("长图换主题时保留自选题图和阵容码，隐藏正文不会留下纹样", async () => {
  const long: DojoProject = {
    ...project,
    layout: "dojo",
    dojoLayout: "long",
    longEdition: "article",
    theme: "pvp-si-tun-huo",
    longDetails: { pickNames: true },
  };
  const qr = await createTeamCodeQrDataUrl("#TA#long");
  const urls = new Map([[first.id, qr]]);
  const old = buildDojoGraph(long, urls).graph;
  const live = structuredClone(old);
  const cover = "data:image/png;base64,AA==";
  placeLongContent(live, { cover }, long.theme);
  const next = buildDojoGraph(
    {
      ...long,
      theme: "pvp-huo-si-ku-xi-alt",
      longSections: { lineups: false },
    },
    urls,
  ).graph;
  const { nodes } = mergeDojoGraph(old, live, next);
  const find = (key: string) => nodes.find((n) => n.id.endsWith(key))!;
  expect(find("_page_illustration").properties.image?.url).toBe(cover);
  expect(find("_page_illustration").properties.meta?.fixedCover).toBe(true);
  expect(nodes.some((n) => n.properties.image?.url === qr)).toBe(true);
  expect(find("_battle_battleMark").properties.meta?.visible).toBe(false);
  expect(find("_battle_pickBands").properties.meta?.visible).toBe(false);
  expect(find("_page_buildLabelBand").properties.meta?.visible).toBe(true);
  expect(new Set(nodes.map((n) => n.id)).size).toBe(nodes.length);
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
