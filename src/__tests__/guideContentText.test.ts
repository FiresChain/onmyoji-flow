import { beforeAll, expect, it, vi } from "vitest";
import { loadAssetCatalog } from "@/configs/assetCatalog";
import { dreamFlightId } from "@/configs/originals";
import { defaultPvpTheme } from "@/configs/pvpThemes";
import { buildDojoGraph } from "@/utils/dojoGraph";
import { emptyRegular, projectFromGuide } from "@/utils/dojoProject";
import { contentTextSource } from "@/utils/guideContentText";
import { restoreTeamOutput, teamOutputFor } from "@/utils/guideDocument";
import { createGuideProject } from "@/utils/guideLab/guideProject";
import { buildRegularGraph } from "@/utils/regularWorkspaceGraph";
import { newDojoEntry } from "@/utils/teamEntryEdit";

beforeAll(async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        schemaVersion: 1,
        catalogVersion: "guide-content",
        libraries: {
          shikigami: [],
          onmyoji: [],
          onmyojiSkill: [],
          yuhun: [],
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

it("updates the PVP title in the page and imported guide sources", () => {
  const guide = createGuideProject(
    {
      title: "原草稿标题",
      matchups: [],
      builds: [],
      onmyoji: [],
      unresolved: ["待确认原文"],
    },
    defaultPvpTheme,
  );
  const project = {
    ...projectFromGuide(guide),
    title: "原长图标题",
    longSections: { author: true, preface: true, footer: true },
  };
  const { graph } = buildDojoGraph(project);
  const title = graph.nodes.find(({ id }) => id === "dojo_long_page_heading")!;
  title.properties.text = {
    content: "<p><strong>手改标题</strong></p>",
    rich: true,
  };
  const source = contentTextSource(project, title)!;
  expect(source.value).toBe("原长图标题");
  expect(() => source.update("甲".repeat(161))).toThrow("最多允许 160 字符");
  const next = source.update("新标题\n第二行");
  const output = restoreTeamOutput(
    JSON.parse(JSON.stringify(teamOutputFor(next))),
  );
  expect(output).toMatchObject({
    version: 3,
    title: "新标题\n第二行",
    importInfo: { title: "新标题\n第二行" },
  });
  const pages = buildDojoGraph({ ...next, dojoLayout: "pages" }).graph;
  const heading = pages.nodes.find(({ id }) => id.endsWith("_page_heading"))!;
  expect(heading.properties.text?.content).toBe("新标题\n第二行");
  expect(
    contentTextSource({ ...next, dojoLayout: "pages" }, heading),
  ).toMatchObject({
    key: source.key,
    value: "新标题\n第二行",
  });
  for (const id of [
    "authorName",
    "authorBio",
    "prefaceHeading",
    "prefaceText",
    "footer",
  ]) {
    const node = graph.nodes.find((n) => n.id === `dojo_long_page_${id}`)!;
    expect(contentTextSource(project, node)).toBeUndefined();
  }
});

it("edits explicit guide rows without rewriting requirements or generated fields", () => {
  const requirement = { value: "速度 ≥ 170", kind: "hard" };
  const guide = createGuideProject(
    {
      title: "配装样稿",
      matchups: [],
      builds: [
        {
          hero: "思金神",
          sets: "",
          main246: [null, null, null],
          twoPiece: null,
          metric: null,
          requirements: [requirement],
          notes: ["第一条备注", requirement.value, "第二条备注"],
        },
      ],
      onmyoji: [
        { name: "神乐", skills: ["通灵·疾风"], when: "原适用说明" },
        { name: "测试A", skills: [], when: "测试场景一" },
        { name: "测试Ａ", skills: [], when: "测试场景二" },
      ],
      unresolved: ["原待核实事项"],
    },
    defaultPvpTheme,
  );
  const project = projectFromGuide(guide);
  const { nodes } = buildDojoGraph(project).graph;
  const scene = nodes.find(
    ({ id }) => id === `dojo_${guide.keys.onmyoji[0]}_skill_scene`,
  )!;
  const mergedScene = nodes.find(
    ({ id }) => id === `dojo_${guide.keys.onmyoji[1]}_skill_scene`,
  )!;
  const notes = nodes.find(({ id }) => id.endsWith("_config_member_0_notes"))!;
  const unresolved = nodes.find(({ id }) => id.endsWith("_unresolved_text"))!;
  const fromScene = contentTextSource(project, scene)!;
  expect(fromScene.value).toBe("原适用说明");
  expect(mergedScene.properties.text?.content).toBe("测试场景一\n测试场景二");
  expect(contentTextSource(project, mergedScene)).toBeUndefined();
  expect(() => fromScene.update("<p>包含 HTML</p>")).toThrow("只支持纯文本");
  const withScene = fromScene.update("更新适用说明");
  const fromNotes = contentTextSource(withScene, notes)!;
  expect(fromNotes.value).toBe("第一条备注\n第二条备注");
  const withNotes = fromNotes.update("修改第一条\n第二条备注");
  expect(withNotes.guide?.draft.builds[0]).toMatchObject({
    requirements: [requirement],
    notes: ["修改第一条", requirement.value, "第二条备注"],
  });
  const fromUnresolved = contentTextSource(withNotes, unresolved)!;
  const next = fromUnresolved.update("更新待核实事项");
  const previous = teamOutputFor(project);
  if (previous.version !== 3) throw new Error("草稿需生成 v3 攻略");
  previous.configs[0].members[0].build!.sixStarOnly = true;
  const output = restoreTeamOutput(
    JSON.parse(JSON.stringify(teamOutputFor(next, previous))),
  );
  expect(output).toMatchObject({
    onmyoji: [
      { when: "更新适用说明", skills: ["通灵·疾风"] },
      { when: "测试场景一" },
      { when: "测试场景二" },
    ],
    unresolved: [{ text: "更新待核实事项" }],
    configs: [{ members: [{ build: { sixStarOnly: true } }] }],
  });
  const limits = nodes.find(({ id }) =>
    id.endsWith("_config_member_0_requirements"),
  )!;
  expect(contentTextSource(project, limits)).toBeUndefined();
});

it("writes regular guide copy without taking over the team title binding", () => {
  const project = {
    ...emptyRegular(),
    theme: dreamFlightId,
    byline: "旧署名",
    regular: { prefaceText: "旧前言", footerText: "旧页尾" },
    entries: [
      newDojoEntry("battle", "阵容一"),
      newDojoEntry("battle", "阵容二"),
    ],
  };
  const { nodes } = buildRegularGraph(project, new Map());
  const preface = nodes.find(({ id }) => id.endsWith("_page_preface"))!;
  const next = contentTextSource(project, preface)!.update("新前言");
  expect(next.regular?.prefaceText).toBe("新前言");

  const wide = { ...next, layout: "cover" as const };
  const { nodes: wideNodes } = buildRegularGraph(wide, new Map());
  const [author, repeated] = wideNodes
    .filter(({ id }) => id.endsWith("_page_author"))
    .map((node) => contentTextSource(wide, node)!);
  const footer = wideNodes.find(({ id }) => id.endsWith("_page_footerText"))!;
  expect(repeated).toMatchObject({ key: author.key, value: "旧署名" });
  const renamed = author.update("新署名");
  const cleared = contentTextSource(renamed, footer)!.update("");
  expect(cleared).toMatchObject({
    byline: "新署名",
    regular: { prefaceText: "新前言" },
  });
  expect(cleared.regular?.footerText).toBeUndefined();

  const plain = { ...wide, theme: "builtin-moon", note: "原封面副标题" };
  const { nodes: cover } = buildRegularGraph(plain, new Map());
  const title = cover.find(
    ({ properties }) => properties.meta?.name === "封面标题",
  )!;
  const subtitle = cover.find(
    ({ properties }) => properties.meta?.name === "封面副标题",
  )!;
  expect(contentTextSource(plain, title)).toBeUndefined();
  expect(contentTextSource(plain, subtitle)!.update("新封面副标题").note).toBe(
    "新封面副标题",
  );
});
