import { expect, it, vi } from "vitest";
import { linkedTeamTheme } from "@/utils/linkedTeamArt";
import { linkedPage } from "@/utils/linkedTeamLayout";
import type { LinkedGroup, LinkedMember } from "@/utils/linkedTeams";
import { createGuideStrip } from "@/utils/matchupStrip";

vi.mock("@/utils/guideInlineAssets", () => ({
  soulAsset: (set: string) =>
    set
      ? {
          id: set,
          name: set,
          assetId: "yuhun:" + set,
          library: "yuhun",
          avatar: `/${set}.png`,
        }
      : undefined,
}));

const hero = (
  id: string,
  library: LinkedMember["asset"]["library"] = "shikigami",
): LinkedMember => ({
  name: id,
  asset: {
    id,
    name: id,
    assetId: library + ":" + id,
    avatar: `/${id}.png`,
    library,
  },
  sets: "",
  twoPiece: "",
  metric: "",
  mainStats: "",
  requirements: "",
  skills: "",
});
const group = (
  title: string,
  members: LinkedMember[],
  memberSlots?: number[],
  alternatives?: LinkedGroup["alternatives"],
): LinkedGroup => ({
  title,
  members,
  memberSlots,
  alternatives,
  speed: "",
  scene: "",
  operation: "",
});
const candidates = (slot: number, count: number) =>
  Array.from({ length: count }, (_, index) => ({
    ...hero(`${slot}-${index}`),
    key: `candidate_${slot}_${index}`,
  }));
const theme = linkedTeamTheme("builtin-ink");

it("aligns corresponding hands despite different candidate counts and a missing middle hand", () => {
  const master = hero("晴明", "onmyoji");
  const dense = group(
    "候选阵容",
    [master, hero("一"), hero("二"), hero("三"), hero("六")],
    [0, 1, 2, 3, 6],
    { 1: candidates(1, 3), 2: candidates(2, 4), 3: candidates(3, 5) },
  );
  const sparse = group(
    "普通阵容",
    [master, hero("一"), hero("三"), hero("五")],
    [0, 1, 3, 5],
  );
  const strip = createGuideStrip([dense, sparse], [], false, true, true);

  const draw = (lineup: LinkedGroup) => {
    const nodes = new Map();
    const page = linkedPage(theme, lineup, ({ key, node }) =>
      nodes.set(key, node),
    );
    page.section(lineup, "battle");
    strip(page, theme, 0, lineup);
    return nodes;
  };
  const denseNodes = draw(dense);
  const sparseNodes = draw(sparse);
  const getRows = (slot: number) => {
    const picked = [...denseNodes.entries()]
      .filter(
        ([key]) =>
          key === `battle_member_${slot}_portrait` ||
          new RegExp(`^battle_candidate_${slot}_\\d+_portrait$`).test(key),
      )
      .map(([, node]) => node);
    const positions = [...new Set(picked.map((node) => node.y))];
    return positions.map((y) => picked.filter((node) => node.y === y));
  };
  expect(getRows(1).map((row) => row.length)).toEqual([2, 2]);
  expect(getRows(2).map((row) => row.length)).toEqual([3, 2]);
  expect(getRows(3).map((row) => row.length)).toEqual([3, 3]);

  for (const [slot, nodeKey] of [
    [1, "battle_member_1_portrait"],
    [2, "battle_emptyHand_2"],
    [3, "battle_member_2_portrait"],
  ] as const) {
    for (const row of getRows(slot)) {
      expect(
        row.reduce((sum, node) => sum + node.x, 0) / row.length,
      ).toBeCloseTo(sparseNodes.get(nodeKey).x);
      const overlap = 1 - (row[1].x - row[0].x) / row[0].width;
      expect(overlap).toBeGreaterThanOrEqual(0.25);
      expect(overlap).toBeLessThanOrEqual(0.3);
    }
  }
  expect(sparseNodes.get("battle_member_0_portrait").x).toBe(
    denseNodes.get("battle_member_0_portrait").x,
  );
  expect(sparseNodes.get("battle_emptyHand_6").x).toBe(
    denseNodes.get("battle_member_4_portrait").x,
  );
  const allPortraits = [...denseNodes, ...sparseNodes]
    .filter(([key]) => key.endsWith("_portrait"))
    .map(([, node]) => node);
  expect(new Set(allPortraits.map(({ width }) => width)).size).toBe(1);
  const firstHand = getRows(1);
  expect(denseNodes.get("battle_member_0_portrait").y).toBeCloseTo(
    (firstHand[0][0].y + firstHand[1][0].y) / 2,
  );
  expect(denseNodes.get("battle_member_0_name").properties.meta.visible).toBe(
    false,
  );
});

it("marks repeat builds with distinct soul icons or their table numbers", () => {
  const build = (id: string, key: string, sets: string) => ({
    ...hero(id),
    configKey: key,
    sets,
  });
  const configured = [
    build("鬼切", "a", "破势"),
    build("鬼切", "b", "针女"),
    build("大天狗", "c", "狂骨"),
    build("大天狗", "d", "狂骨"),
    build("大天狗", "e", ""),
    build("酒吞", "f", "地藏"),
  ];
  const lineup = group("御魂", configured);
  const configs = [group("配置", configured)];

  for (const enabled of [true, false]) {
    const nodes = new Map();
    const page = linkedPage(theme, lineup, ({ key, node }) =>
      nodes.set(key, node),
    );
    page.section(lineup, "battle");
    createGuideStrip(
      [lineup],
      configs,
      false,
      enabled,
      true,
    )(page, theme, 0, lineup);
    const icons = [...nodes].filter(([key]) => key.endsWith("_buildBadgeIcon"));
    const numbers = [...nodes].filter(([key]) =>
      key.endsWith("_buildBadgeNumber"),
    );
    expect(
      icons.map(([, node]) => node.properties.selectedAsset.avatar),
    ).toEqual(["/破势.png", "/针女.png"]);
    expect(numbers.map(([, node]) => node.properties.text.content)).toEqual([
      "03",
      "04",
      "05",
    ]);
    for (const [, node] of [...icons, ...numbers]) {
      expect(node.properties.meta.visible).toBe(enabled);
    }
    for (const [, node] of numbers) {
      const { fontSize, lineHeight } = node.properties.style.textStyle;
      expect(node.height - 16).toBeGreaterThanOrEqual(fontSize * lineHeight);
    }
  }
});

it("keeps the unrecognized candidate's name when other names are hidden", () => {
  const unresolved = { ...hero("别名待确认"), missingPortrait: true as const };
  const lineup = group("翻牌", [unresolved, hero("已识别")]);
  const nodes = new Map();
  const page = linkedPage(theme, lineup, ({ key, node }) =>
    nodes.set(key, node),
  );
  page.section(lineup, "battle");
  createGuideStrip([lineup], [], false, false, true)(page, theme, 0, lineup);
  const label = nodes.get("battle_member_0_name");
  expect(label.properties.meta.visible).toBe(true);
  expect(label.properties.text.content).toBe(unresolved.name);
  expect(nodes.get("battle_member_1_name").properties.meta.visible).toBe(false);
});
