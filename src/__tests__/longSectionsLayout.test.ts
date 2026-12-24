import { expect, it, vi } from "vitest";
import type { GraphDocument, NodeMeta } from "@/ts/schema";
import type { DojoEntry, DojoProject } from "@/types/dojo";
import { buildDojoGraph, hasLegacyGuidePreface } from "@/utils/dojoGraph";
import { mergeDojoGraph } from "@/utils/dojoMerge";
import { longSectionTarget, withLongHeight } from "@/utils/longSectionCanvas";
import { emptyDojo } from "@/utils/dojoProject";
import { createGuideProject } from "@/utils/guideLab/guideProject";

vi.mock("@/configs/assetCatalog", () => ({
  isAssetCatalogLoaded: () => true,
  getAssetDataSource: (library: string) =>
    ({
      shikigami: [{ id: "389", name: "须佐之男", avatar: "/389.png" }],
      onmyojiSkill: [{ id: "10:1001", name: "言灵·守" }],
    })[library] ?? [],
}));

const battle: DojoEntry = {
  id: "code-battle",
  role: "battle",
  title: "速攻",
  speed: "晴明 > 136",
  scene: "先手局",
  operation: "标记对方输出",
  source: {
    teamName: "速攻",
    slotCount: 6,
    formation: {
      version: 1,
      teamDescription: "",
      members: Array.from({ length: 6 }, (_, index) => ({
        index,
        occupied: index < 2,
        kind: index === 0 ? "onmyoji" : "shikigami",
        id: index === 0 ? 10 : index === 1 ? 389 : null,
        skills: index === 0 ? [{ id: 1, level: 1 }] : [],
        yuhunSetGroups: [],
        twoPieceEffectIds: [],
      })),
    },
  },
};

function project(unresolved: string[] = []): DojoProject {
  return {
    ...emptyDojo(),
    layout: "dojo",
    dojoLayout: "long",
    longEdition: undefined, // Saved layouts with the shared title and counts block.
    theme: "builtin-ink",
    title: "斗技攻略",
    note: "旧版自动说明",
    entries: [battle],
    guide: createGuideProject(
      {
        title: "斗技攻略",
        matchups: [],
        builds: [
          {
            hero: "须佐之男",
            sets: "狂骨",
            main246: [null, null, null],
            twoPiece: null,
            metric: null,
            requirements: [{ kind: "must", value: "锁定目标".repeat(60) }],
            notes: [],
          },
        ],
        onmyoji: [
          { name: "神乐", skills: ["疾风"], when: "续回合".repeat(60) },
        ],
        unresolved,
      },
      "builtin-ink",
    ),
  };
}

function sharedNode(graph: GraphDocument, key: string) {
  const node = graph.nodes.find(({ id }) => id === `dojo_long_page_${key}`);
  if (!node) throw new Error(`长图缺少图层 ${key}`);
  return node;
}

const sectionNodes = (graph: GraphDocument, section: NodeMeta["longSection"]) =>
  graph.nodes.filter(
    ({ properties }) => properties.meta?.longSection === section,
  );

const paperHeight = (graph: GraphDocument) => graph.nodes[0].height!;

it("卷首插画和攻略标题分别开关，并在关闭插画时压缩卷首", () => {
  const input = project();
  const full = buildDojoGraph(input).graph;
  const withoutCover = buildDojoGraph({
    ...input,
    longSections: { cover: false },
  }).graph;
  const withoutTitle = buildDojoGraph({
    ...input,
    longSections: { description: false },
  }).graph;

  expect(
    sharedNode(withoutCover, "illustration").properties.meta?.visible,
  ).toBe(false);
  expect(sharedNode(withoutCover, "heading").properties.meta?.visible).toBe(
    true,
  );
  expect(sharedNode(withoutCover, "lineups").y).toBeLessThan(
    sharedNode(full, "lineups").y!,
  );
  expect(paperHeight(withoutCover)).toBeLessThan(paperHeight(full));
  expect(sharedNode(withoutTitle, "heading").properties.meta?.visible).toBe(
    false,
  );
  expect(
    sharedNode(withoutTitle, "illustration").properties.meta?.visible,
  ).toBe(true);
  expect(sharedNode(withoutTitle, "lineups").y).toBe(
    sharedNode(full, "lineups").y,
  );
});

it("前言默认省略，启用后提供空的可编辑正文和随尺寸增长的底笺", () => {
  const input = project();
  const full = buildDojoGraph(input).graph;
  expect(sectionNodes(full, "preface")).toHaveLength(0);
  expect(hasLegacyGuidePreface(full)).toBe(false);

  const enabled = { ...input, longSections: { preface: true } };
  const blank = buildDojoGraph(enabled).graph;
  expect(sharedNode(blank, "prefaceText")).toMatchObject({
    type: "textNode",
    properties: {
      meta: { name: "前言正文", longSection: "preface", visible: true },
      text: { content: "", rich: false },
    },
  });
  const expanded = buildDojoGraph({ ...enabled, prefaceHeight: 180 }).graph;
  const delta = 180 - sharedNode(blank, "prefaceText").height!;
  expect(sharedNode(expanded, "prefaceText").height).toBe(180);
  expect(sharedNode(expanded, "prefacePaper").height).toBe(
    sharedNode(blank, "prefacePaper").height! + delta,
  );
  expect(paperHeight(expanded)).toBe(paperHeight(blank) + delta);

  const disabled = buildDojoGraph({
    ...enabled,
    longSections: { preface: false },
  }).graph;
  expect(sectionNodes(disabled, "preface").map(({ id }) => id)).toEqual(
    sectionNodes(blank, "preface").map(({ id }) => id),
  );
  expect(
    sectionNodes(disabled, "preface").every(
      ({ properties }) => properties.meta?.visible === false,
    ),
  ).toBe(true);
  expect(paperHeight(disabled)).toBe(paperHeight(full));
  expect(hasLegacyGuidePreface(blank)).toBe(false);
});

it("收起正文时保留图层并缩小底纸，二维码和待核实仍单独排版", () => {
  const input = project(["检查速度"]);
  const images = new Map([[battle.id, "data:image/png;base64,AA=="]]);
  const full = buildDojoGraph({ ...input, showQr: true }, images).graph;
  const longSections = {
    cover: false,
    description: false,
    preface: false,
    lineups: false,
    builds: false,
    skills: false,
  };
  const collapsed = buildDojoGraph(
    { ...input, showQr: true, longSections },
    images,
  ).graph;
  for (const key of ["lineups", "builds", "skills"] as const) {
    const nodes = sectionNodes(collapsed, key);
    expect(nodes).not.toHaveLength(0);
    expect(nodes.map(({ id }) => id)).toEqual(
      sectionNodes(full, key).map(({ id }) => id),
    );
    expect(
      nodes.every(({ properties }) => properties.meta?.visible === false),
    ).toBe(true);
  }
  for (const key of ["unresolved", "codes"] as const) {
    expect(
      sectionNodes(collapsed, key).some(
        ({ properties }) => properties.meta?.visible !== false,
      ),
    ).toBe(true);
  }
  expect(sharedNode(collapsed, "codes").y).toBeLessThan(
    sharedNode(full, "codes").y!,
  );
  expect(paperHeight(collapsed)).toBeLessThan(paperHeight(full));

  const blank = buildDojoGraph(
    { ...project(), showQr: false, longSections },
    images,
  ).graph;
  expect(sectionNodes(blank, "codes")).toHaveLength(0);
  expect(paperHeight(blank)).toBeGreaterThan(100);
  expect(paperHeight(blank)).toBeLessThan(paperHeight(collapsed));

  const pages = { ...input, dojoLayout: "pages" as const };
  const pageNodes = ({ nodes }: GraphDocument) =>
    nodes
      .filter(({ properties }) => properties.meta?.visible !== false)
      .map(({ id, x, y }) => ({ id, x, y }));
  expect(pageNodes(buildDojoGraph({ ...pages, longSections }).graph)).toEqual(
    pageNodes(buildDojoGraph(pages).graph),
  );
});

it("简介可以分别隐藏标题和统计，并保留标题的手改文字", () => {
  const input = { ...project(), longSections: { cover: false } };
  const full = buildDojoGraph(input).graph;
  const withoutTitle = buildDojoGraph({
    ...input,
    longDetails: { title: false },
  }).graph;
  const withoutCounts = buildDojoGraph({
    ...input,
    longDetails: { counts: false },
  }).graph;
  expect(sharedNode(withoutTitle, "heading").properties.meta?.visible).toBe(
    false,
  );
  expect(sharedNode(withoutTitle, "fan").properties.meta?.visible).toBe(false);
  expect(sharedNode(withoutTitle, "counts").properties.meta?.visible).toBe(
    true,
  );
  expect(sharedNode(withoutCounts, "heading").properties.meta?.visible).toBe(
    true,
  );
  expect(sharedNode(withoutCounts, "counts").properties.meta?.visible).toBe(
    false,
  );
  expect(paperHeight(withoutTitle)).toBeLessThan(paperHeight(full));
  expect(paperHeight(withoutCounts)).toBeLessThan(paperHeight(full));

  const live = structuredClone(full);
  sharedNode(live, "heading").properties.text!.content = "手写攻略标题";
  const hidden = mergeDojoGraph(full, live, withoutTitle);
  expect(sharedNode(hidden, "heading").properties.meta?.visible).toBe(false);
  const shown = mergeDojoGraph(withoutTitle, hidden, full);
  expect(sharedNode(shown, "heading").properties).toMatchObject({
    meta: { visible: true },
    text: { content: "手写攻略标题" },
  });
});

it("关闭打法、其他要求和技能适用条件，只收起对应的文字与占用空间", () => {
  const input = project();
  const full = buildDojoGraph(input).graph;
  const compact = buildDojoGraph({
    ...input,
    longDetails: { tactics: false, requirements: false, skillUse: false },
  }).graph;
  const details = full.nodes.filter(
    ({ id, properties }) =>
      /_battle_operation(?:_label|_bar)?$|_config_member_\d+_requirements$/.test(
        id,
      ) || ["适用场景", "适用阵容"].includes(properties.meta?.name ?? ""),
  );
  expect(details).toHaveLength(6);
  for (const node of details) {
    expect(node.properties.meta?.visible).toBe(true);
    expect(compact.nodes.find(({ id }) => id === node.id)).toMatchObject({
      properties: { meta: { visible: false } },
    });
  }
  for (const content of [battle.scene, "疾风", "狂骨"]) {
    expect(
      compact.nodes.some(
        ({ properties }) =>
          properties.meta?.visible &&
          properties.text?.content.includes(content!),
      ),
    ).toBe(true);
  }
  expect(
    compact.nodes.some(
      ({ id, properties }) =>
        id.endsWith("_battle_speed") && properties.meta?.visible,
    ),
  ).toBe(true);
  expect(paperHeight(compact)).toBeLessThan(paperHeight(full));
});

it("配装式神名可以独立于翻牌阵容的式神名设置", () => {
  const input = project();
  const visible = (graph: GraphDocument, section: "lineups" | "builds") =>
    sectionNodes(graph, section).some(
      ({ properties }) =>
        properties.meta?.visible && properties.text?.content === "须佐之男",
    );
  const withoutBuildNames = buildDojoGraph({
    ...input,
    showNames: true,
    longDetails: { buildNames: false },
  }).graph;
  expect(visible(withoutBuildNames, "lineups")).toBe(true);
  expect(visible(withoutBuildNames, "builds")).toBe(false);
  expect(
    sharedNode(withoutBuildNames, "tableHeading_name").properties.meta?.visible,
  ).toBe(false);
  const withBuildNames = buildDojoGraph({
    ...input,
    showNames: false,
    longDetails: { buildNames: true },
  }).graph;
  expect(visible(withBuildNames, "lineups")).toBe(false);
  expect(visible(withBuildNames, "builds")).toBe(true);
});

it("关闭翻牌姓名和配速只收起对应行，恢复手改姓名、配速和原顺序", () => {
  const input = project();
  const initial = buildDojoGraph(input).graph;
  const live = structuredClone(initial);
  const name = sectionNodes(live, "lineups").find(
    (n) => n.properties.text?.content === "须佐之男",
  )!;
  const speed = live.nodes.find((n) => n.id.endsWith("_battle_speed"))!;
  name.properties.text = { rich: false, content: "须佐" };
  speed.properties.text = { rich: true, content: "<p>晴明先手</p>" };
  const compact = buildDojoGraph({
    ...input,
    showNames: false,
    showSpeed: false,
    longDetails: { buildNames: true },
  }).graph;
  const hidden = mergeDojoGraph(initial, live, compact);
  expect(paperHeight(hidden)).toBeLessThan(paperHeight(live));
  for (const id of [
    name.id,
    speed.id,
    speed.id + "Paper",
    speed.id + "_label",
    speed.id + "_bar",
  ])
    expect(
      hidden.nodes.find((n) => n.id === id)?.properties.meta?.visible,
    ).toBe(false);
  const restored = mergeDojoGraph(compact, hidden, initial);
  expect(restored.nodes.map((n) => n.id)).toEqual(live.nodes.map((n) => n.id));
  expect(paperHeight(restored)).toEqual(paperHeight(live));
  for (const edited of [name, speed]) {
    const node = restored.nodes.find((n) => n.id === edited.id)!;
    expect(node.properties.meta?.visible).toBe(true);
    expect(node.properties.text).toEqual(edited.properties.text);
  }
});

it("多行统计撑高卷首，文字缩短后恢复原来的排版", () => {
  const input = project();
  const initial = buildDojoGraph(input).graph;
  const expanded = buildDojoGraph({
    ...input,
    longTextHeights: { counts: 220 },
  }).graph;
  const live = structuredClone(initial);
  const text = "先手翻牌\n中速应对\n后手反打\n备用配装\n阴阳师技能";
  sharedNode(live, "counts").properties.text!.content = text;
  const merged = mergeDojoGraph(initial, live, expanded);
  expect(sharedNode(merged, "counts").properties).toMatchObject({
    style: { height: 220 },
    text: { content: text },
  });
  expect(sharedNode(merged, "illustration").height).toBeGreaterThan(
    sharedNode(initial, "illustration").height!,
  );
  const counts = sharedNode(merged, "counts");
  const lineups = sharedNode(merged, "lineups");
  expect(lineups.y! - lineups.height! / 2).toBeGreaterThanOrEqual(
    counts.y! + counts.height! / 2,
  );
  expect(lineups.y).toBeGreaterThan(sharedNode(initial, "lineups").y!);
  expect(paperHeight(merged)).toBeGreaterThan(paperHeight(initial));

  sharedNode(merged, "counts").properties.text!.content = "速攻指南";
  const shortened = mergeDojoGraph(expanded, merged, initial);
  expect(sharedNode(shortened, "counts").properties.text?.content).toBe(
    "速攻指南",
  );
  expect(sharedNode(shortened, "counts").height).toBe(
    sharedNode(initial, "counts").height,
  );
  expect(sharedNode(shortened, "lineups").y).toBe(
    sharedNode(initial, "lineups").y,
  );
  expect(paperHeight(shortened)).toBe(paperHeight(initial));
});

it("卷首清空与删除后一起收起装饰，显式重开不带回旧的空内容和占位高度", () => {
  const initial = {
    ...project(),
    longTextHeights: { heading: 276, counts: 175 },
  };
  const before = buildDojoGraph(initial).graph;
  const live = structuredClone(before);
  const image = sharedNode(before, "illustration");
  const title = sharedNode(live, "heading");
  const counts = sharedNode(live, "counts");
  title.properties.text = { rich: true, content: "<p><br></p>" };
  live.nodes = live.nodes.filter(
    (n) => n.id !== image.id && n.id !== counts.id,
  );
  const next = withLongHeight(
    withLongHeight(initial, title.id, 0),
    counts.id,
    0,
  );
  expect(next.longTextHeights).toEqual({});
  const off = buildDojoGraph({ ...next, longSections: { cover: false } }).graph;
  const collapsed = mergeDojoGraph(before, live, off);
  expect(
    sectionNodes(collapsed, "cover").every(
      (n) => n.properties.meta?.visible === false,
    ),
  ).toBe(true);
  expect(sharedNode(collapsed, "fan").properties.meta?.visible).toBe(false);
  expect(sharedNode(collapsed, "lineups").y).toBeLessThan(
    sharedNode(live, "lineups").y!,
  );
  const defaults = buildDojoGraph({
    ...initial,
    longTextHeights: undefined,
  }).graph;
  const restored = mergeDojoGraph(off, collapsed, defaults);
  for (const key of ["illustration", "heading", "counts", "fan"]) {
    const n = sharedNode(restored, key);
    expect(n.properties.meta?.visible).toBe(true);
    expect(n.properties.text).toEqual(
      sharedNode(defaults, key).properties.text,
    );
    expect(n.properties.style.height).toBe(
      sharedNode(defaults, key).properties.style.height,
    );
  }
});

it.each([
  { longDetails: { counts: false } },
  { longSections: { description: false } },
])("隐藏统计内容时收回卷首额外占用的空间 (%j)", (settings) => {
  const input = { ...project(), ...settings };
  const baseline = buildDojoGraph(input).graph;
  const hidden = buildDojoGraph({
    ...input,
    longTextHeights: { counts: 220 },
  }).graph;
  expect(sharedNode(hidden, "counts").properties.meta?.visible).toBe(false);
  expect(sharedNode(hidden, "illustration").height).toBe(
    sharedNode(baseline, "illustration").height,
  );
  expect(sharedNode(hidden, "lineups").y).toBe(
    sharedNode(baseline, "lineups").y,
  );
  expect(paperHeight(hidden)).toBe(paperHeight(baseline));
});

it("配装章节标题增高后推动技能章节，前面的翻牌与卷首保持原位", () => {
  const input = project();
  const baseline = buildDojoGraph(input).graph;
  const expanded = buildDojoGraph({
    ...input,
    longTextHeights: { builds: 220 },
  }).graph;
  expect(sharedNode(expanded, "builds").height).toBe(220);
  expect(sharedNode(expanded, "illustration")).toEqual(
    sharedNode(baseline, "illustration"),
  );
  expect(sharedNode(expanded, "lineups")).toEqual(
    sharedNode(baseline, "lineups"),
  );
  expect(sharedNode(expanded, "skills").y).toBeGreaterThan(
    sharedNode(baseline, "skills").y!,
  );
  expect(sharedNode(expanded, "skills").height).toBe(
    sharedNode(baseline, "skills").height,
  );
});

it("多对局按生成节点标识保存实测高度，换序不串用，未测量的行保持原大小", () => {
  const p = project();
  const first = { ...battle, id: "a" };
  const other = { ...battle, id: "b", title: "第二局" };
  p.entries = [first, other];
  const base = buildDojoGraph(p).graph;
  const id = "dojo_a_battle_operation";
  const otherId = "dojo_b_battle_operation";
  const byId = (graph: GraphDocument, key: string) =>
    graph.nodes.find((n) => n.id === key)!;
  const sizes = { [id]: 263 };
  const sorted = buildDojoGraph({
    ...p,
    entries: [other, first],
    longBodyHeights: sizes,
  }).graph;
  expect(byId(sorted, id).height).toBe(263);
  expect(byId(sorted, otherId).height).toBe(byId(base, otherId).height);
  expect(byId(sorted, id).y).toBeGreaterThan(byId(sorted, otherId).y!);
});

it("删除前言正文后收起，再开启可获得新的空白正文，独立文字仍原位保留", () => {
  const p = project();
  const enabled = { ...p, longSections: { preface: true }, prefaceHeight: 220 };
  const source = buildDojoGraph(enabled).graph;
  const live = structuredClone(source);
  const body = sharedNode(live, "prefaceText");
  live.nodes = live.nodes.filter((n) => n.id !== body.id);
  const manual = {
    ...body,
    id: "free",
    properties: { ...body.properties, meta: { name: "手写" } },
  };
  live.nodes.push(manual);
  const disabled = buildDojoGraph({
    ...p,
    longSections: { preface: false },
  }).graph;
  const collapsed = mergeDojoGraph(source, live, disabled);
  expect(
    sectionNodes(collapsed, "preface").every(
      (n) => n.properties.meta?.visible === false,
    ),
  ).toBe(true);
  const again = buildDojoGraph({ ...p, longSections: { preface: true } }).graph;
  const merged = mergeDojoGraph(disabled, collapsed, again);
  expect(sharedNode(merged, "prefaceText").properties.text?.content).toBe("");
  expect(sharedNode(merged, "prefaceText").properties.meta?.visible).toBe(true);
  expect(merged.nodes.find((n) => n.id === "free")?.y).toBe(manual.y);
  expect(paperHeight(merged)).toBe(paperHeight(again));
});

it("作者信息按需插入，头像与署名独立开关，简介撑高后正文随之移动", () => {
  const input = project();
  const initial = buildDojoGraph(input).graph;
  const enabled = { ...input, longSections: { author: true } };
  const full = buildDojoGraph(enabled).graph;
  expect(sectionNodes(initial, "author")).toHaveLength(0);
  const name = sharedNode(full, "authorName");
  const bio = sharedNode(full, "authorBio");
  const avatar = sharedNode(full, "authorAvatar");
  // The snapshot renderer decodes its outer SVG data URL before reading the
  // inner image. The embedded avatar must still be a valid XML attribute.
  const src = avatar.properties.image!.url;
  const svg = decodeURIComponent(`<svg><image href="${src}"/></svg>`);
  const snapshot = new DOMParser().parseFromString(svg, "image/svg+xml");
  expect(snapshot.querySelector("image")?.getAttribute("href")).toBe(src);
  expect(longSectionTarget(full.nodes, "author")?.id).toBe(name.id);
  expect(longSectionTarget(full.nodes, "authorAvatar")?.id).toBe(avatar.id);
  const larger = withLongHeight(enabled, bio.id, 260);
  const taller = buildDojoGraph(larger).graph;
  expect(
    sharedNode(taller, "lineups").y! - sharedNode(full, "lineups").y!,
  ).toBe(paperHeight(taller) - paperHeight(full));
  expect(sharedNode(taller, "authorBio").height).toBe(260);
  expect(sharedNode(taller, "authorBio").y! + 130).toBeLessThan(
    sharedNode(taller, "lineups").y! - 42,
  );
  const cleared = withLongHeight(larger, bio.id, 0);
  expect(cleared.longDetails?.authorBio).toBe(false);
  const nameOnly = buildDojoGraph({
    ...cleared,
    longDetails: { ...cleared.longDetails, authorAvatar: false },
  }).graph;
  expect(sharedNode(nameOnly, "authorName").width).toBeGreaterThan(name.width!);
  expect(sharedNode(nameOnly, "authorAvatar").properties.meta?.visible).toBe(
    false,
  );
  expect(paperHeight(nameOnly)).toBeLessThan(paperHeight(full));
  const hidden = buildDojoGraph({
    ...larger,
    longSections: { author: false },
  }).graph;
  expect(paperHeight(hidden)).toBe(paperHeight(initial));
  const edited = structuredClone(taller);
  sharedNode(edited, "authorName").properties.text = {
    content: "晴雨",
    rich: false,
  };
  sharedNode(edited, "authorAvatar").properties.image!.url = "local.png";
  const restored = mergeDojoGraph(
    hidden,
    mergeDojoGraph(taller, edited, hidden),
    buildDojoGraph({ ...larger, theme: "builtin-moon" }).graph,
  );
  expect(sharedNode(restored, "authorName").properties.text?.content).toBe(
    "晴雨",
  );
  expect(sharedNode(restored, "authorAvatar").properties.image?.url).toBe(
    "local.png",
  );
});
