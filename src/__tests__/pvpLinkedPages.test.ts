import { pvpThemes } from "@/configs/pvpThemes";
import type { GraphNode } from "@/ts/schema";
import { createLinkedPages } from "@/utils/linkedTeamLayout";
import type { LinkedGroup, LinkedMember } from "@/utils/linkedTeams";
import { describe, expect, it } from "vitest";

const member: LinkedMember = {
  asset: { assetId: "1", library: "shikigami", name: "式神甲" },
  name: "式神甲",
  skills: "",
  sets: "蚌精",
  twoPiece: "",
  metric: "速度",
  mainStats: "速度/生命/生命",
  requirements: "速度 > 140",
  sourceTitle: "配装甲",
};
const battle: LinkedGroup = {
  title: "对局阵容",
  members: [member],
  speed: "速度 > 140",
  scene: "适用场景",
  operation: "对局说明",
  entryId: "battle",
};
const config: LinkedGroup = {
  title: "配装甲",
  members: [member],
  speed: "",
  scene: "",
  operation: "",
  entryId: "config",
};

const left = (node: GraphNode) => node.x! - node.width! / 2;
const right = (node: GraphNode) => node.x! + node.width! / 2;
const top = (node: GraphNode) => node.y! - node.height! / 2;
const bottom = (node: GraphNode) => node.y! + node.height! / 2;

function render(theme: string) {
  const placed = new Map<string, GraphNode>();
  const title = "需要换行的斗技攻略标题".repeat(5);
  const pages = createLinkedPages(
    {
      battles: [battle],
      configs: [config],
      warnings: [],
      matched: 0,
      total: 0,
    },
    {
      theme,
      title,
      showNames: false,
      showSpeed: false,
      qrImages: new Map([[battle, { url: "test-qr", modules: 65 }]]),
      placeNode({ node, group, key, shared }) {
        const id = `${group.entryId}/${key}`;
        if (key === "page_heading" || key === "page_titleMark")
          expect(shared).toBe(true);
        placed.set(id, node);
      },
    },
  );
  return { pages, placed, title };
}

describe("斗技主题分页", () => {
  it("沿用现有内容图层和二维码，完整题图避开可编辑的页标题", () => {
    const old = render("builtin-sakura");
    const oldKeys = Array.from(old.placed.keys());
    const illustrations = new Set<string>();
    for (const { id } of pvpThemes) {
      const { pages, placed, title } = render(id);
      expect(pages).toHaveLength(old.pages.length);
      expect(Array.from(placed.keys())).toEqual(
        expect.arrayContaining(oldKeys),
      );
      for (const key of oldKeys) {
        expect(placed.get(key)?.properties.text).toEqual(
          old.placed.get(key)?.properties.text,
        );
      }

      const cover = placed.get("battle/page_illustration")!;
      const heading = placed.get("battle/page_heading")!;
      const number = placed.get("battle/battle_number")!;
      const chapterTitle = placed.get("battle/battle_heading")!;
      const motif = placed.get("battle/battle_chapterMark")!;
      expect(cover.width! / cover.height!).toBeCloseTo(16 / 9);
      expect(cover.properties.image?.fit).toBe("contain");
      expect(top(heading)).toBeGreaterThanOrEqual(bottom(cover));
      expect(heading.properties.text?.content).toBe(title);
      expect(top(number)).toBeGreaterThanOrEqual(bottom(heading));
      expect(number.properties.text?.content).toBe("阵容 1");
      expect(left(motif)).toBeGreaterThanOrEqual(right(chapterTitle));
      expect(motif.properties.style.opacity).toBeLessThan(0.25);
      illustrations.add(cover.properties.image!.url);

      const qr = placed.get("battle/battle_teamQr")!;
      expect(qr.properties.templateBinding?.kind).toBe("teamQr");
      expect(qr.width! % 65).toBe(0);
      expect(Number.isInteger(left(qr)) && Number.isInteger(top(qr))).toBe(
        true,
      );
      expect(bottom(qr)).toBeLessThan(pages[0].nodes[0].height!);
      for (const id of ["battle", "config"]) {
        expect(
          placed.get(`${id}/page_paperBorder`)?.properties.style.stroke,
        ).toBe("transparent");
        expect(placed.get(`${id}/page_footerRule`)?.properties.style.fill).toBe(
          "transparent",
        );
      }
    }
    expect(illustrations.size).toBe(pvpThemes.length);
  });
});
