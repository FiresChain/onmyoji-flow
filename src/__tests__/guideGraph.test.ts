import { describe, expect, it, vi } from "vitest";
import { validateRootDocumentV1, type GraphDocument } from "@/ts/schema";
import { parseGuideDraft, type GuideDraft } from "@/utils/guideLab/draft";
import { analyzeGuide } from "@/utils/guideLab/engine";
import { examples } from "@/utils/guideLab/examples";
import { buildGuideGraph } from "@/utils/guideLab/guideGraph";
import { isOutputPaper } from "@/utils/linkedPageExport";
import { graphAsRoot } from "@/utils/teamTemplate";

vi.mock("@/configs/assetCatalog", () => ({
  isAssetCatalogLoaded: () => true,
  getAssetDataSource: (library: string) =>
    library === "shikigami"
      ? [
          {
            id: "341",
            avatar: "/assets/Shikigami/341.png",
            name: "鬼王酒吞童子",
          },
          { id: "550", avatar: "/assets/Shikigami/550.png", name: "孔雀明王" },
        ]
      : [{ id: "11", avatar: "/assets/Onmyoji/hero_11_11.png", name: "神乐" }],
}));

const allText = (graph: GraphDocument) =>
  graph.nodes.flatMap(({ properties }) => properties.text?.content ?? []);

const empty = (): GuideDraft => ({
  title: "",
  matchups: [],
  builds: [],
  onmyoji: [],
  unresolved: [],
});

describe("斗技攻略画布", () => {
  it("在普通可编辑长图保留底阵候选、条件变阵和配装技能", () => {
    const draft: GuideDraft = {
      title: "祸思石 · 无 Ban 翻牌",
      matchups: [
        {
          condition: "对方协战",
          base: [
            {
              label: "偏速攻",
              picks: [
                ["sp祸津神"],
                ["思金神"],
                ["石长姬"],
                ["阎魔"],
                ["咲耶", "ssr蛇"],
              ],
              onmyoji: ["源赖光"],
            },
            {
              label: "偏中速",
              picks: [
                ["sp祸津神"],
                ["思金神"],
                ["石长姬"],
                ["鬼吞"],
                ["孔雀明王", "奶切"],
              ],
              onmyoji: ["神乐"],
            },
          ],
          changes: [
            {
              when: "猜对方星熊",
              baseRef: 1,
              pickOverrides: { "4": ["阎魔"], "5": ["奶切", "咲耶"] },
              inferredSlot: true,
            },
            {
              when: "一速自信",
              pickOverrides: {},
              fullPicks: [
                ["sp祸津神"],
                ["思金神"],
                ["石长姬"],
                ["鬼吞"],
                ["咲耶"],
              ],
            },
            { when: "对方偏肉", pickOverrides: {}, unplaced: ["平将门"] },
          ],
          operations: ["神乐疾风石长姬，再开大。"],
        },
      ],
      builds: [
        {
          hero: "孔雀明王",
          sets: "招财猫 / 共潜",
          main246: [["速度"], null, ["暴击伤害", "生命"]],
          twoPiece: "生命加成",
          metric: "效果命中",
          requirements: [{ kind: "soft", value: "建议命中150+" }],
          notes: ["长线拉扯时使用。"],
        },
      ],
      onmyoji: [{ name: "神乐", skills: ["炼狱", "疾风"], when: "需要补刀" }],
      unresolved: ["部分手位待实战确认。"],
    };
    const graph = buildGuideGraph(draft, "builtin-moon");
    expect(validateRootDocumentV1(graphAsRoot(graph)).valid).toBe(true);
    expect(graph.nodes.filter(isOutputPaper)).toEqual([graph.nodes[0]]);
    expect(graph.nodes[0].id).toMatch(/^linkedPaper_long_/);
    expect(graph.nodes[0].properties.style.fill).toBe("#0c1d35");
    expect(allText(graph)).toEqual(
      expect.arrayContaining([
        draft.title,
        "我方翻牌1（偏速攻）",
        "我方翻牌2（偏中速）",
        "咲耶",
        "ssr蛇",
        "我方翻牌2（偏中速） → 猜对方星熊 → 四手（待确认） 阎魔 → 五手（待确认） 奶切/咲耶",
        "一速自信 → sp祸津神 + 思金神 + 石长姬 + 鬼吞 + 咲耶",
        "对方偏肉 → 手位待确认 · 平将门",
        "神乐疾风石长姬，再开大。",
        "招财猫 / 共潜　速/X/暴伤或生 + 生命加成　效果命中优先",
        "建议命中150+",
        "长线拉扯时使用。",
        "神乐　炼狱 + 疾风",
        "需要补刀",
        "部分手位待实战确认。",
      ]),
    );
    const assets = graph.nodes.flatMap(
      ({ properties }) => properties.selectedAsset?.assetId ?? [],
    );
    expect(new Set(assets)).toEqual(
      new Set(["shikigami:341", "shikigami:550", "onmyoji:11"]),
    );
    expect(
      graph.nodes.every(
        ({ properties: { meta } }) => !meta?.dojoShared && !meta?.dojoEntryId,
      ),
    ).toBe(true);
    const bottom = graph.nodes[0].height!;
    for (const { x, y, width, height } of graph.nodes) {
      expect(x! - width! / 2).toBeGreaterThanOrEqual(0);
      expect(x! + width! / 2).toBeLessThanOrEqual(1080);
      expect(y! - height! / 2).toBeGreaterThanOrEqual(0);
      expect(y! + height! / 2).toBeLessThanOrEqual(bottom);
    }
  });

  it("片段攻略保留原始纯文本，长文获得换行空间", () => {
    const literal =
      '<img src="https://example.invalid/log" onerror="alert(1)">\n速度 < 157 & 命中 > 130';
    const operation = "先开大，再检查对方的行动顺序。".repeat(22);
    const graph = buildGuideGraph({
      ...empty(),
      matchups: [
        { condition: literal, base: [], changes: [], operations: [operation] },
      ],
    });
    expect(allText(graph).filter((value) => value === "斗技攻略")).toHaveLength(
      1,
    );
    expect(allText(graph)).not.toContain("基础阵容");
    const texts = graph.nodes.filter(({ type }) => type === "textNode");
    expect(
      texts.find(
        ({ properties }) => properties.text?.content === "vs " + literal,
      )?.properties.text,
    ).toEqual({ content: "vs " + literal, rich: false });
    expect(
      texts.find(({ properties }) => properties.text?.content === operation)
        ?.height,
    ).toBeGreaterThan(250);
    expect(
      JSON.stringify(graph.nodes.filter(({ type }) => type !== "textNode")),
    ).not.toContain("example.invalid");
  });

  it("工作台的整队样例经本地提取后可以生成长图", () => {
    const sample = examples.find(({ title }) => title === "多阵容对局")!;
    const draft = parseGuideDraft(analyzeGuide(sample.text).draft);
    const graph = buildGuideGraph(draft);
    expect(validateRootDocumentV1(graphAsRoot(graph)).valid).toBe(true);
    expect(allText(graph)).toEqual(
      expect.arrayContaining([
        "vs 离封",
        "我方翻牌",
        "备注",
        "油赤子　速/生/生 + 防御2　生命优先",
        "破势　攻/攻/暴伤　伤害优先",
      ]),
    );
    const copy = allText(graph).join(" ");
    expect(copy).toContain(
      "对方本质是挖土，我们4咲耶5阎魔。对方协战，我方4孔雀5奶切",
    );
    expect(copy.match(/对方协战/g)).toHaveLength(1);
    expect(
      graph.nodes.some(
        (n) => n.properties.selectedAsset?.name === "鬼王酒吞童子",
      ),
    ).toBe(true);
  });

  it("只标注所选的同名配置，并在底阵、局部变阵和整套变阵保留候选顺序", () => {
    const fast = "00000000-0000-4000-8000-000000000001";
    const slow = "00000000-0000-4000-8000-000000000002";
    const draft = parseGuideDraft({
      builds: [
        {
          hero: "鬼王酒吞童子",
          buildId: fast,
          sets: "油赤子",
          requirements: [{ kind: "hard", value: "速度至少240" }],
        },
        {
          hero: "鬼吞",
          buildId: slow,
          sets: "火灵",
          requirements: [{ kind: "hard", value: "速度至少210" }],
        },
      ],
      matchups: [
        {
          condition: "内战",
          base: [
            {
              picks: [["鬼吞", "鬼吞"], ["鬼吞"]],
              buildRefs: { 1: [fast, slow] },
            },
          ],
          changes: [
            {
              when: "抢先手",
              pickOverrides: { 4: ["鬼吞"] },
              buildRefs: { 4: [fast] },
            },
            {
              when: "后手",
              fullPicks: [["鬼吞"], ["鬼吞"]],
              buildRefs: { 1: [slow] },
            },
          ],
          operations: ["抢先手，四手鬼吞。"],
        },
      ],
    });
    const nodes = allText(buildGuideGraph(draft));
    expect(nodes).toEqual(
      expect.arrayContaining([
        "一手 鬼吞（速度 ≥240 · 油赤子）/鬼吞（速度 ≥210 · 火灵）",
        "抢先手 → 四手 鬼吞（速度 ≥240 · 油赤子）",
        "后手 → 鬼吞（速度 ≥210 · 火灵） + 鬼吞 + 待定 + 待定 + 待定",
        "抢先手，四手鬼吞。",
      ]),
    );
    expect(nodes.find((value) => value.startsWith("一手 鬼吞"))).not.toContain(
      "二手",
    );
  });

  it("同名配置简写相同也不在翻牌上显示配装来源", () => {
    const first = "00000000-0000-4000-8000-000000000001";
    const second = "00000000-0000-4000-8000-000000000002";
    const graph = buildGuideGraph(
      parseGuideDraft({
        builds: [
          { hero: "鬼吞", buildId: first, sets: "火灵", main246: ["速"] },
          { hero: "鬼吞", buildId: second, sets: "火灵", main246: ["生"] },
        ],
        matchups: [
          {
            base: [
              { picks: [["鬼吞", "鬼吞"]], buildRefs: { 1: [second, first] } },
            ],
          },
        ],
      }),
    );
    expect(allText(graph)).toContain("一手 鬼吞（火灵）/鬼吞（火灵）");
  });

  it("把五手候选放在同一行，区分同手备选、不同手位和阴阳师", () => {
    const draft = empty();
    draft.matchups.push({
      condition: "内战（后手）",
      base: [
        {
          label: "1 · 偏中速",
          picks: [
            ["鬼吞"],
            ["孔雀"],
            ["鬼吞"],
            ["孔雀"],
            ["鬼吞", "孔雀", "鬼吞", "孔雀", "鬼吞"],
          ],
          onmyoji: ["神乐", "神乐"],
        },
      ],
      changes: [],
      operations: ["先标记目标。"],
    });
    const graph = buildGuideGraph(draft, "builtin-ink");
    const faces = graph.nodes.filter((n) => n.type === "assetSelector");
    expect(faces).toHaveLength(11);
    expect(new Set(faces.map((n) => n.y)).size).toBe(1);
    expect(
      faces.every((n) => n.width! >= 86 && n.properties.assetFit === "cover"),
    ).toBe(true);
    const deltas = faces.slice(1).map((n, i) => n.x! - faces[i].x!);
    expect(deltas.slice(0, 4).every((d) => d > faces[0].width!)).toBe(true);
    expect(deltas.slice(4, 8).every((d) => d > 0 && d < faces[0].width!)).toBe(
      true,
    );
    expect(deltas[8]).toBeGreaterThan(deltas[0]);
    expect(allText(graph)).toContain("我方翻牌1（偏中速）");
    expect(allText(graph)).toContain("（后手）");
  });
  it("保留未定手位和没匹配到头像的原称，多候选换行不能侵入备注", () => {
    const draft = empty();
    const names = Array.from({ length: 12 }, (_, i) => "候选" + i);
    draft.matchups.push({
      condition: "协战",
      base: [
        { picks: [[], ["孔雀"], ["鬼吞"], names, names], onmyoji: ["神乐"] },
      ],
      changes: [],
      operations: ["先开技能"],
    });
    const graph = buildGuideGraph(draft);
    expect(allText(graph)).toContain("待定");
    const titles = graph.nodes.filter(
      (n) => n.properties.meta?.name === "翻牌候选",
    );
    const note = graph.nodes.find(
      (n) => n.properties.meta?.name === "备注题签",
    )!;
    expect(titles).toHaveLength(25);
    for (const n of titles) {
      expect(n.y! + n.height! / 2).toBeLessThan(note.y! - note.height! / 2);
      expect(n.x! + n.width! / 2).toBeLessThanOrEqual(1080);
    }
  });

  it("拒绝无法装入合理纸高的长文", () => {
    expect(() =>
      buildGuideGraph({
        ...empty(),
        matchups: [
          {
            condition: "通用打法",
            base: [],
            changes: [],
            operations: Array.from({ length: 28 }, () => "长".repeat(1000)),
          },
        ],
      }),
    ).toThrow(/攻略内容过长/);
  });
});
