import { createDojoLongPage } from "@/utils/dojoLongLayout";
import { describe, expect, it } from "vitest";
import { BUILTIN_TEAM_TEMPLATE_IDS } from "@/configs/teamTemplates";
import { validateRootDocumentV1, type GraphDocument } from "@/ts/schema";
import { createLinkedPages } from "@/utils/linkedTeamLayout";
import type {
  LinkedGroup,
  LinkedMember,
  LinkedResult,
} from "@/utils/linkedTeams";
import { graphAsRoot } from "@/utils/teamTemplate";

function member(index: number, onmyoji = false): LinkedMember {
  const name = onmyoji ? "晴明" : `式神 ${index}`;
  return {
    asset: {
      assetId: `asset-${index}`,
      avatar: `/test-assets/${index}.png`,
      library: onmyoji ? "onmyoji" : "shikigami",
      name,
    },
    name,
    skills: onmyoji ? "言灵·守\n言灵·星" : "",
    sets: onmyoji ? "" : "蚌精",
    twoPiece: "",
    metric: "伤害输出",
    mainStats: "攻击/攻击/暴击伤害",
    requirements: "满暴击\n速度 > 140",
    sourceTitle: "道馆输出配置 2",
  };
}

function group(title: string, count: number, battle = false): LinkedGroup {
  return {
    title,
    members: Array.from({ length: count }, (_, i) => member(i, battle && !i)),
    speed: battle ? "晴明 < 式神 1 > 140" : "",
    scene: "",
    operation: "",
  };
}

const options = { theme: "builtin-sakura", title: "道馆阵容攻略" };
const background = (graph: GraphDocument) => graph.nodes[0];
const allText = (graph: GraphDocument) =>
  graph.nodes.flatMap((node) => node.properties.text?.content ?? []);

function input(configs: LinkedGroup[], battles: LinkedGroup[]): LinkedResult {
  return { configs, battles, warnings: [], matched: 0, total: 0 };
}

describe("组合阵容画页", () => {
  it("按两队一页排列七套出战阵容，再为三个配装组各生成一页", () => {
    const battles = Array.from({ length: 7 }, (_, i) =>
      group(`出战方案 ${i + 1}`, i === 2 ? 7 : 6, true),
    );
    battles[2].members[1].name = "龙吟铃鹿御前";
    const configs = [5, 6, 5].map((n, i) => group(`配装表 ${i + 1}`, n));
    const pages = createLinkedPages(input(configs, battles), options);
    expect(pages).toHaveLength(7);
    expect(
      pages.map(
        (graph) =>
          graph.nodes.filter((node) => node.type === "assetSelector").length,
      ),
    ).toEqual([12, 13, 12, 6, 5, 6, 5]);
    expect(allText(pages[0])).toEqual(
      expect.arrayContaining([
        "出战方案 1",
        "出战方案 2",
        "言灵·守\n言灵·星",
        "蚌精",
      ]),
    );
    expect(allText(pages[0])).not.toContain("道馆输出配置 2");
    const longName = pages[1].nodes.find(
      (node) => node.properties.text?.content === "龙吟铃鹿御前",
    );
    expect(longName?.properties.style.textStyle?.fontSize).toBeLessThanOrEqual(
      18,
    );
    expect(allText(pages[5])).toEqual(
      expect.arrayContaining([
        "6",
        "11",
        "两件套",
        "二四六号位",
        "满暴击\n速度 > 140",
      ]),
    );
    expect(allText(pages[6])).toContain("16");
    const ids = pages.flatMap((graph) => graph.nodes.map((node) => node.id));
    expect(new Set(ids).size).toBe(ids.length);
    for (const graph of pages) {
      expect(validateRootDocumentV1(graphAsRoot(graph)).valid).toBe(true);
      const paper = background(graph);
      expect(paper.id).toMatch(/^linkedPaper_/);
      expect(paper.properties.meta?.name).toMatch(/^组合画页 · /);
      expect(paper.properties.style.width).toBe(1080);
      expect(paper.properties.style.strokeWidth).toBe(0);
      for (const node of graph.nodes) {
        const { width, height } = node.properties.style;
        expect(node.properties).toMatchObject({ width, height });
        expect(node.x! - width / 2).toBeGreaterThanOrEqual(0);
        expect(node.x! + width / 2).toBeLessThanOrEqual(1080);
        expect(node.y! - height / 2).toBeGreaterThanOrEqual(0);
        expect(node.y! + height / 2).toBeLessThanOrEqual(
          paper.properties.style.height,
        );
      }
    }
  });

  it("只排实际填写的说明，给长文本留空间并安全高亮配速数字", () => {
    const scene = "包含 <待复查> 的长说明。".repeat(50);
    const groups = [
      group("甲", 6, true),
      group("乙", 6, true),
      group("丙", 6, true),
    ];
    const plain = createLinkedPages(input([], groups), options);
    groups[0].scene = scene;
    const [first, second] = createLinkedPages(input([], groups), options);
    expect(
      background(first).properties.style.height -
        background(plain[0]).properties.style.height,
    ).toBeGreaterThan(200);
    expect(allText(first)).toEqual(expect.arrayContaining([scene, "适用场景"]));
    expect(allText(first)).not.toContain("操作");
    expect(allText(second)).not.toContain("注意事项");
    const speed = first.nodes.find(
      (node) => node.properties.meta?.name === "配速",
    );
    expect(speed?.properties.text?.content).toContain("&lt;");
    expect(speed?.properties.text?.content).toContain(">140</strong>");
  });

  it("按现有内置模板 ID 复用对应插画和底色", () => {
    const data = input([group("配装", 5)], []);
    const art = BUILTIN_TEAM_TEMPLATE_IDS.map((theme) => {
      const [graph] = createLinkedPages(data, {
        theme,
        title: "",
      });
      expect(allText(graph)).toContain("配装");
      expect(allText(graph)).not.toContain("注意事项");
      return graph.nodes.find((node) => node.type === "imageNode")?.properties
        .image?.url;
    });
    expect(art.every((url) => url?.startsWith("data:image/"))).toBe(true);
    expect(new Set(art).size).toBe(BUILTIN_TEAM_TEMPLATE_IDS.length);
  });
});

describe("道馆连续长图", () => {
  it.each(BUILTIN_TEAM_TEMPLATE_IDS)(
    "在 %s 上只绘制一次题图并容纳长文、七槽阵容和配置",
    (theme) => {
      const teams = Array.from({ length: 7 }, (_, i) =>
        group("方案 " + i, i === 1 ? 7 : 6, true),
      );
      teams[0].operation = "标记目标后观察行动条。".repeat(25);
      teams[0].scene = "优先场景";
      teams[1].speed = "<img src=x> > 145";
      const data = input([group("速度配置", 5), group("输出配置", 6)], teams);
      const [graph] = createDojoLongPage(data, { ...options, theme });
      expect(validateRootDocumentV1(graphAsRoot(graph)).valid).toBe(true);
      const paper = background(graph);
      expect(paper.id).toMatch(/^linkedPaper_long_/);
      expect(graph.nodes.filter((n) => n.type === "imageNode")).toHaveLength(1);
      const text = allText(graph);
      expect(text).toContain(teams[0].operation);
      expect(text).not.toContain("前 言");
      expect(text.filter((t) => t === "阴阳师技能")).toHaveLength(1);
      expect(text.filter((t) => t.includes("言灵·星"))).toHaveLength(1);
      expect(text).toContain("阵容 01、02、03、04、05、06、07");
      expect(text.indexOf("翻牌阵容")).toBeLessThan(text.indexOf("御魂配置"));
      expect(text.indexOf("御魂配置")).toBeLessThan(text.indexOf("阴阳师技能"));
      expect(text.find((t) => t.includes("145"))).toContain("&lt;img");
      expect(text).not.toContain("阵容码");
      for (const n of graph.nodes) {
        const { width, height } = n.properties.style;
        expect(n.x! - width / 2).toBeGreaterThanOrEqual(0);
        expect(n.x! + width / 2).toBeLessThanOrEqual(1080);
        expect(n.y! - height / 2).toBeGreaterThanOrEqual(0);
        expect(n.y! + height / 2).toBeLessThanOrEqual(
          paper.properties.style.height,
        );
      }
    },
  );
  it.each(BUILTIN_TEAM_TEMPLATE_IDS)(
    "%s 按对局组织候选，打法只在同一对局最后出现一次",
    (theme) => {
      const fast = {
        ...group("偏速攻", 6, true),
        scene: "内战",
        matchupId: "a",
        operation: "标记对方核心",
        memberSlots: [0, 1, 2, 3, 4, 5],
        alternatives: {
          "5": Array.from({ length: 4 }, (_, i) => ({
            ...member(i + 6),
            key: "alt" + i,
          })),
        },
      };
      const slow = {
        ...group("偏中速", 6, true),
        scene: "内战",
        matchupId: "a",
      };
      const another = {
        ...group("先手", 6, true),
        scene: "内战",
        matchupId: "b",
        partId: "x",
      };
      const data = input([group("配置", 5)], [fast, slow, another]);
      const opts = { theme, title: "测试", showSpeed: false };
      const [graph] = createDojoLongPage(data, opts);
      const copy = allText(graph);
      expect(copy.filter((t) => t === "内战")).toHaveLength(2);
      expect(copy.filter((t) => t === "标记对方核心")).toHaveLength(1);
      expect(copy.indexOf("标记对方核心")).toBeGreaterThan(
        copy.indexOf("偏中速"),
      );
      expect(copy.indexOf("标记对方核心")).toBeLessThan(copy.indexOf("先手"));
      expect(copy.slice(0, copy.indexOf("御魂配置"))).not.toContain("蚌精");
      expect(copy).not.toContain("配速");
      const portraits = graph.nodes
        .filter((n) => n.type === "assetSelector")
        .slice(0, 10);
      expect(new Set(portraits.map((n) => n.y))).toHaveLength(1);
      expect(portraits[9].properties.assetLibrary).toBe("onmyoji");
      const [old] = createDojoLongPage(data, {
        ...opts,
        legacyLongLayout: true,
      });
      expect(old.nodes[0].properties.meta?.matchupGuide).toBeUndefined();
      expect(graph.nodes[0].properties.meta?.matchupGuide).toBe(true);
      expect(graph.nodes[0].height!).toBeLessThan(old.nodes[0].height!);
    },
  );

  it("让不同来源的配装行紧邻共用表头，跳过空配置组", () => {
    const first = group("速度配置", 2);
    const empty = group("空配置组", 0);
    const last = group("输出配置", 2);
    const members = [...first.members, ...last.members];
    members.forEach((member, i) => (member.name = `配装 ${i + 1}`));
    members[2].twoPiece = "攻击加成两件套";
    const [graph] = createDojoLongPage(
      input([first, empty, last], []),
      options,
    );
    const copy = allText(graph);
    expect(copy.filter((text) => text === "御魂搭配")).toHaveLength(1);
    expect(copy).toContain("4 条配装");
    expect(copy).toContain("攻击 2件");
    expect(copy.filter((text) => /^配装 \d/.test(text))).toEqual(
      members.map(({ name }) => name),
    );
    for (const group of [first, empty, last])
      expect(copy).not.toContain(group.title);
    expect(copy).not.toContain("没有已开启配装的式神");
    const rows = graph.nodes.filter((node) =>
      ["配装表表头", "配装行底色"].includes(node.properties.meta?.name ?? ""),
    );
    expect(rows).toHaveLength(5);
    for (let i = 1; i < rows.length; i++) {
      expect(rows[i].y! - rows[i].height! / 2).toBe(
        rows[i - 1].y! + rows[i - 1].height! / 2,
      );
    }
  });

  it("允许仅配置、仅翻牌或未导入状态，自动收起空章节与隐藏字段", () => {
    expect(createDojoLongPage(input([], []), options)).toEqual([]);
    const [config] = createDojoLongPage(input([group("速度", 4)], []), options);
    const c = allText(config);
    expect(c).toContain("御魂配置");
    expect(c).not.toContain("翻牌阵容");
    expect(c).not.toContain("阴阳师技能");
    const [empty] = createDojoLongPage(
      input([group("空配置", 0)], []),
      options,
    );
    expect(allText(empty)).not.toContain("御魂配置");
    const [battle] = createDojoLongPage(input([], [group("清杂", 6, true)]), {
      ...options,
      showNames: false,
      showSpeed: false,
    });
    const b = allText(battle);
    for (const word of ["御魂配置", "式神 1", "配速", "前 言", "适用", "操作"])
      expect(b).not.toContain(word);
    expect(b).toContain("清杂");
  });
});
