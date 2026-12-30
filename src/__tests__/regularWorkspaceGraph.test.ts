import { beforeAll, describe, expect, it, vi } from "vitest";
import { loadAssetCatalog } from "@/configs/assetCatalog";
import { createBuiltinTeamTemplates } from "@/configs/teamTemplates";
import { validateRootDocumentV1, type GraphDocument } from "@/ts/schema";
import type { DojoEntry, DojoProject } from "@/types/dojo";
import { mergeDojoGraph } from "@/utils/dojoMerge";
import { buildRegularGraph } from "@/utils/regularWorkspaceGraph";
import { restoreDojo } from "@/utils/dojoProject";
import { dreamFlightId, originalIds } from "@/configs/originals";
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
          yuhun: [
            { id: "300047", names: { zh: "狂骨" }, avatar: "/assets/47.png" },
            { id: "300048", names: { zh: "破势" }, avatar: "/assets/48.png" },
          ],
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
  const overlay = "builtin-extra-2027-bamboo";
  const theme = "builtin-extra-2027-fire-kirin";
  beforeAll(async () => {
    const { loadThemePack } = await import("@/configs/themePack");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          schemaVersion: 1,
          themes: [
            {
              id: overlay,
              name: "水麒麟",
              base: "regular-guide",
              ornament: "overlay",
              path: "2027/bamboo",
              cover: "cover.png",
              avatarFrame: "ring.png",
              paperArt: "paper.png",
              titleMark: "spark.png",
              dividerMark: "swirl.png",
              footerMark: "swirl.png",
            },
            {
              id: theme,
              name: "火麒麟",
              ornament: "flame",
              base: "regular-guide",
              path: "2027/fire-kirin",
              cover: "cover.jpg",
              colors: { "#414F88": "#942E22" },
            },
          ],
        }),
      }),
    );
    try {
      await loadThemePack("https://assets.example");
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it.each(["portrait", "cover"] as const)(
    "精修主题 %s 的作者不小于式神，长署名不遮挡阵容",
    (layout) => {
      const authorContent = {
        name: "测试署名 · 阴阳寮攻略小分队",
        bio: "多套阵容实测与操作说明，适用狩猎战和逢魔之时的配装排版示例",
        avatar: "data:image/png;base64,YQ==",
      };
      for (const cover of [true, false]) {
        const guide = {
          ...project,
          layout,
          theme: overlay,
          regular: { cover, authorContent },
        };
        const graph = buildRegularGraph(guide, images);
        const avatars = graph.nodes.filter((n) =>
          n.id.endsWith("_page_avatar"),
        );
        expect(avatars).toHaveLength(
          layout === "cover" ? guide.entries.length : 1,
        );
        for (const avatar of avatars) {
          const own = graph.nodes.filter(
            (n) =>
              layout === "portrait" ||
              n.properties.meta?.teamCardId ===
                avatar.properties.meta?.teamCardId,
          );
          const hero = own.find(
            (n) => n.properties.assetLibrary === "shikigami",
          )!;
          expect(avatar.width).toBe(avatar.height);
          expect(avatar.width!).toBeGreaterThanOrEqual(hero.width!);
          const credit = own.filter((n) =>
            /_page_(?:author|bio|avatar|signatureRim)$/.test(n.id),
          );
          const firstFrame = Math.min(
            ...own
              .filter((n) => n.id.includes("_page_ringArt"))
              .map((n) => n.y! - n.height! / 2),
          );
          expect(
            Math.max(...credit.map((n) => n.y! + n.height! / 2)),
          ).toBeLessThan(firstFrame);
          for (const n of credit.filter((n) => n.type === "textNode")) {
            expect(n.y! - n.height! / 2).toBeGreaterThanOrEqual(0);
            expect(Math.abs(n.x! - avatar.x!)).toBeGreaterThan(
              (n.width! + avatar.width!) / 2,
            );
          }
        }
        expect(buildRegularGraph(guide, images, graph, "baseline")).toEqual(
          graph,
        );
      }
    },
  );

  it("水麒麟横版每队给可见作者信息留出独立空间，关闭后恢复原位", () => {
    const authorContent = {
      name: "测试署名",
      bio: "原图美工与日期",
      avatar: "data:image/png;base64,YQ==",
    };
    const guide: DojoProject = {
      ...project,
      theme: overlay,
      layout: "cover",
      title: "阵容攻略",
    };
    for (const visibility of [
      {},
      { authorAvatar: false },
      { authorName: false, authorAvatar: false },
      { authorBio: false, authorName: false },
      { cover: false },
    ]) {
      const clean = buildRegularGraph(
        { ...guide, regular: visibility },
        images,
      );
      const regular = { authorContent, ...visibility };
      const withAuthor = buildRegularGraph({ ...guide, regular }, images);
      for (const entry of guide.entries) {
        const own = withAuthor.nodes.filter(
          (n) => n.properties.meta?.teamCardId === entry.id,
        );
        const credit = own.filter((n) =>
          /作者署名|作者简介|作者头像/.test(n.properties.meta?.name ?? ""),
        );
        const portraits = own.filter(
          (n) =>
            n.properties.assetLibrary === "shikigami" ||
            n.properties.image?.url?.endsWith("/ring.png"),
        );
        expect(credit).toHaveLength(
          [
            visibility.authorName,
            visibility.authorBio,
            visibility.authorAvatar,
          ].filter((flag) => flag !== false).length,
        );
        expect(portraits.length).toBeGreaterThan(0);
        expect(
          Math.max(...credit.map((n) => n.y! + n.height! / 2)),
        ).toBeLessThan(Math.min(...portraits.map((n) => n.y! - n.height! / 2)));
      }
      expect(
        buildRegularGraph(
          { ...guide, regular: { ...regular, author: false } },
          images,
        ),
      ).toEqual(clean);
    }
  });
  it("扩展常规长图共用横竖排版，按队归属原码，独立于单队卡片与倚梦飞行", async () => {
    const { currentLongContent } = await import("@/utils/longContent");
    const url = "https://assets.example/flow/themes/2027/fire-kirin/cover.jpg";
    expect(createBuiltinTeamTemplates().some((t) => t.id === theme)).toBe(
      false,
    );
    for (const layout of ["portrait", "cover"] as const) {
      const guide = restoreDojo({
        ...project,
        layout,
        theme,
        title: "火麒麟",
      })!;
      expect(guide.theme).toBe(theme);
      const graph = buildRegularGraph(guide, images);
      expect(
        graph.nodes.filter((n) => n.properties.image?.url === url),
      ).toHaveLength(layout === "portrait" ? 1 : 2);
      expect(
        graph.nodes
          .filter((n) => n.properties.image?.url === qr)
          .map((n) => n.properties.meta?.teamCardId),
      ).toEqual([first.id]);
      expect(currentLongContent(guide, graph).followTheme).toBe(true);
      const saved = restoreDojo({ ...guide, theme: overlay, note: "阴阳寮" })!;
      expect(saved.theme).toBe(overlay);
      const decorated = buildRegularGraph(saved, images);
      const root = "https://assets.example/flow/themes/2027/bamboo/";
      const graphics = decorated.nodes.filter((n) =>
        n.properties.image?.url?.startsWith(root),
      );
      expect(
        graphics.filter((n) => n.properties.image.url === root + "paper.png"),
      ).toHaveLength(layout === "portrait" ? 1 : 2);
      expect(
        graphics.filter((n) => n.properties.image.url === root + "ring.png"),
      ).toHaveLength(
        decorated.nodes.filter((n) => n.properties.assetLibrary === "shikigami")
          .length,
      );
      for (const n of graphics) {
        expect(n.properties).toMatchObject({
          width: n.width,
          height: n.height,
        });
      }
      if (layout === "cover") {
        const pages = decorated.nodes.filter((n) =>
          n.id.startsWith("linkedPaper_regular_"),
        );
        expect(pages).toHaveLength(guide.entries.length);
        for (const page of pages) {
          const own = decorated.nodes.filter(
            (n) =>
              n.properties.meta?.teamCardId ===
              page.properties.meta?.teamCardId,
          );
          expect(
            own.some((n) => n.properties.image?.url === root + "cover.png"),
          ).toBe(true);
          expect(
            own.every(
              (n) =>
                n.y! - n.height! / 2 >= page.y! - page.height! / 2 - 0.01 &&
                n.y! + n.height! / 2 <= page.y! + page.height! / 2 + 0.01,
            ),
          ).toBe(true);
        }
        const note = "保留换行\n手动切换技能";
        const spread = buildRegularGraph(
          {
            ...saved,
            entries: [
              { ...first, speed: "甲 ＞ 乙", operation: note, scene: "风麒麟" },
            ],
          },
          images,
        );
        const copy = spread.nodes.find((n) =>
          n.properties.text?.content?.includes("手动切换技能"),
        )!;
        const speed = spread.nodes.find((n) =>
          n.properties.text?.content?.includes("配速"),
        )!;
        const code = spread.nodes.find((n) => n.properties.image?.url === qr)!;
        expect(speed.x! + speed.width! / 2).toBeLessThan(
          copy.x! - copy.width! / 2,
        );
        expect(copy.x! + copy.width! / 2).toBeLessThan(
          code.x! - code.width! / 2,
        );
      }
      const other = buildRegularGraph(
        { ...guide, theme: dreamFlightId },
        images,
      );
      const switched = mergeDojoGraph(
        decorated,
        structuredClone(decorated),
        other,
      );
      expect(
        switched.nodes.some((n) => n.properties.image?.url?.startsWith(root)),
      ).toBe(false);
      const restored = mergeDojoGraph(other, switched, decorated);
      expect(
        restored.nodes.filter((n) => n.properties.image?.url === qr),
      ).toHaveLength(1);
      expect(
        restored.nodes.some(
          (n) => n.properties.image?.url === root + "spark.png",
        ),
      ).toBe(true);
      expect(
        graph.nodes.some(
          (n) => n.properties.style.textStyle?.color === "#942E22",
        ),
      ).toBe(true);
      expect(
        buildRegularGraph(
          { ...guide, theme: dreamFlightId },
          images,
        ).nodes.some((n) => n.properties.image?.url === url),
      ).toBe(false);
    }
  });
  it("旧版已有的计算指标和御魂栏沿用当前式神的手写内容，不覆盖原码", () => {
    const team = entry("notes", "演示");
    const guide = {
      ...project,
      theme: "builtin-ink",
      entries: [
        {
          ...team,
          columnNotes: {
            1: { heroId: 389, metric: "面板测试", mainStats: "攻攻爆" },
          },
        },
      ],
    };
    const show = () =>
      buildRegularGraph(guide, images)
        .nodes.filter((n) => n.properties.meta?.visible !== false)
        .map((n) => n.properties.text?.content)
        .join(" ");
    expect(show()).toContain("面板测试");
    expect(show()).toContain("攻攻爆");
    guide.entries[0].columnNotes[1].heroId = 390;
    expect(show()).not.toContain("面板测试");
  });
  it.each(originalIds)(
    "旧主题 %s 的配速和说明按队使用手写内容，隐藏配速不影响打法",
    (theme) => {
      const guide = {
        ...project,
        theme,
        entries: [
          { ...first, speed: "晴明先出手", operation: "首轮锁三技能" },
          { ...second, speed: "神乐尾速\n灯笼鬼先动", operation: "次轮锁疾风" },
        ],
      };
      const visible = (g: GraphDocument, id: string) =>
        g.nodes
          .filter(
            (n) =>
              n.properties.meta?.teamCardId === id &&
              n.properties.meta.visible !== false,
          )
          .map((n) => n.properties.text?.content)
          .join(" ");
      const graph = buildRegularGraph(guide, images);
      expect(visible(graph, first.id)).toContain("晴明先出手");
      expect(visible(graph, first.id)).toContain("首轮锁三技能");
      expect(visible(graph, first.id)).not.toContain("次轮锁疾风");
      expect(visible(graph, second.id)).toContain("灯笼鬼先动");
      expect(visible(graph, second.id)).toContain("次轮锁疾风");
      const hidden = buildRegularGraph({ ...guide, showSpeed: false }, images);
      expect(visible(hidden, first.id)).not.toContain("晴明先出手");
      expect(visible(hidden, first.id)).toContain("首轮锁三技能");
    },
  );
  it.each(["portrait", "cover"] as const)(
    "常规 %s 切换御魂表达保留两件套和任选含义",
    (layout) => {
      const team = entry("gear", "测试");
      const { members } = team.source.formation as {
        members: Array<{
          index: number;
          twoPieceEffectIds: number[];
          yuhunSetGroups: number[][];
        }>;
      };
      members[1].twoPieceEffectIds = [7];
      members[2] = {
        ...members[1],
        index: 2,
        twoPieceEffectIds: [],
        yuhunSetGroups: [[47, 48]],
      };
      team.source.entities = [1, 2].map((index) => ({
        index,
        kind: "shikigami",
        occupied: true,
        shikigamiId: 389,
        yuhunConfigEnabled: true,
      }));
      team.columnNotes = {
        1: { heroId: 389, mainStats: "攻攻爆 · 满暴", metric: "伤害输出" },
      };
      function draw(
        suits: "both" | "icons" | "text",
        regular: DojoProject["regular"] = {},
      ) {
        const g = buildRegularGraph(
          {
            ...project,
            theme: dreamFlightId,
            layout,
            entries: [team],
            presentation: { suits, mode: "original" },
            regular,
          },
          new Map(),
        );
        return {
          icons: g.nodes.filter((n) => n.properties.assetLibrary === "yuhun"),
          text: g.nodes.map((n) => n.properties.text?.content).join(" "),
        };
      }
      const both = draw("both");
      expect(both.icons).toHaveLength(2);
      expect(both.text).toContain("狂骨＋防御加成两件套");
      expect(draw("text").icons).toHaveLength(0);
      const icons = draw("icons", { mainStats: false, metric: false });
      expect(icons.icons).toHaveLength(2);
      expect(icons.text).toContain("狂骨/破势");
      expect(icons.text).toContain("满暴");
      expect(icons.text).not.toMatch(/防御加成两件套|攻攻爆|伤害输出/);
    },
  );
  it.each(["portrait", "cover"] as const)(
    "常规 %s 设置可恢复，区块收起不串队，独立码栏归属正确",
    (layout) => {
      const configured: DojoProject = {
        ...project,
        layout,
        theme: dreamFlightId,
        title: "巡回演出",
        note: "速刷",
        entries: [
          {
            ...first,
            speed: "手写配速",
            operation: "手写打法",
            columnNotes: {
              1: {
                heroId: 389,
                skills: "技能备注",
                mainStats: "攻攻爆 · 满暴",
              },
            },
          },
          second,
        ],
        regular: {
          coverUrl: "data:image/png;base64,QQ==",
          authorContent: { name: "署名甲", bio: "作者介绍", avatar: "" },
          prefaceText: "开篇提醒",
          footerText: "末尾信息",
          qrPosition: "below",
          master: "text",
        },
      };
      const saved = restoreDojo(JSON.parse(JSON.stringify(configured)))!;
      expect(saved.regular).toEqual(configured.regular);
      const draw = (p: DojoProject) => buildRegularGraph(p, images);
      const full = draw(saved);
      const content = (g: GraphDocument) =>
        g.nodes.map((n) => n.properties.text?.content).join("");
      expect(content(full).includes("开篇提醒")).toBe(layout === "portrait");
      for (const word of [
        "署名甲",
        "作者介绍",
        "末尾信息",
        "技能备注",
        "手写打法",
        "手写配速",
        "晴明",
        "满暴",
      ])
        expect(content(full)).toContain(word);
      expect(
        full.nodes.filter(
          (n) => n.properties.image?.url === saved.regular!.coverUrl,
        ),
      ).toHaveLength(layout === "portrait" ? 1 : 2);
      const one = importedCard(full, first.id);
      const code = one.nodes.find(
        (n) => n.properties.templateBinding?.kind === "teamQr",
      )!;
      const body = one.nodes.find((n) =>
        n.properties.text?.content.includes("手写打法"),
      )!;
      expect(code.y! - code.height! / 2).toBeGreaterThanOrEqual(
        body.y! + body.height! / 2,
      );
      const reduced = draw({
        ...saved,
        regular: {
          ...saved.regular,
          cover: false,
          title: false,
          subtitle: false,
          author: false,
          numbers: false,
          skills: false,
          requirements: false,
          master: "hidden",
          tactics: false,
          footer: false,
          preface: false,
        },
      });
      expect(content(reduced)).not.toMatch(
        /开篇提醒|末尾信息|巡回演出|速刷|作者介绍|署名甲|技能备注|满暴|手写打法|晴明/,
      );
      expect(content(reduced)).toContain("手写配速");
      expect(content(reduced)).toContain("攻攻爆");
      expect(
        reduced.nodes.some(
          (n) => n.properties.image?.url === saved.regular!.coverUrl,
        ),
      ).toBe(false);
      const reset = mergeDojoGraph(reduced, structuredClone(reduced), full);
      expect(content(reset)).toContain("手写打法");
      expect(content(reset)).toContain("署名甲");
      expect(
        draw({ ...saved, regular: { builds: false } }).nodes.some((n) =>
          n.properties.text?.content.includes("攻攻爆"),
        ),
      ).toBe(false);
    },
  );

  it("倚梦飞行按队保留配速和原码，横版分图、竖版共用一张底纸", () => {
    const sample: DojoProject = {
      ...project,
      layout: "portrait",
      theme: dreamFlightId,
      title: "试排",
      byline: "原署名",
      entries: [
        {
          ...first,
          speed: "甲 ＞ 180 ＞ 乙",
          operation: "操作　先标记首领",
          columnNotes: { 1: { heroId: 389, skills: "满3技能" } },
        },
        { ...second, operation: "操作　只使用普攻" },
      ],
    };
    const restored = restoreDojo(JSON.parse(JSON.stringify(sample)))!;
    expect(restored.theme).toBe(dreamFlightId);
    const portrait = buildRegularGraph(restored, images);
    const wide = buildRegularGraph({ ...restored, layout: "cover" }, images);
    expect(
      portrait.nodes.filter((n) => n.id.startsWith("linkedPaper_long_")),
    ).toHaveLength(1);
    expect(
      wide.nodes
        .filter((n) => n.id.startsWith("linkedPaper_regular_"))
        .map((n) => n.width! / n.height!),
    ).toEqual([16 / 9, 16 / 9]);
    const back = mergeDojoGraph(wide, structuredClone(wide), portrait);
    for (const g of [portrait, wide, back]) {
      expect(validateRootDocumentV1(graphAsRoot(g)).valid).toBe(true);
      expect(new Set(g.nodes.map((n) => n.id)).size).toBe(g.nodes.length);
      const read = (id: string) =>
        importedCard(g, id)
          .nodes.map((n) => n.properties.text?.content)
          .join("");
      expect(read(first.id)).toContain("满3技能");
      expect(read(first.id)).toContain("先标记首领");
      expect(read(second.id)).toContain("只使用普攻");
      expect(read(second.id)).not.toContain("满3技能");
      expect(read(second.id)).not.toContain("先标记首领");
      expect(
        g.nodes
          .filter((n) => n.properties.templateBinding?.kind === "teamQr")
          .map((n) => [n.properties.meta?.teamCardId, n.properties.image?.url]),
      ).toEqual([[first.id, qr]]);
    }
    const changed = buildRegularGraph(
      {
        ...restored,
        showSpeed: false,
        entries: [{ ...restored.entries[0], edited: true }],
      },
      images,
    );
    expect(
      changed.nodes.find((n) => n.properties.templateBinding?.kind === "teamQr")
        ?.properties.image?.url,
    ).toBe(qr);
    expect(
      changed.nodes.map((n) => n.properties.text?.content).join(""),
    ).not.toMatch(/满3技能|180/);
  });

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
