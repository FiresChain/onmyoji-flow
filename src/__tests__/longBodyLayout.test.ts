import { expect, it } from "vitest";
import type { GraphDocument } from "@/ts/schema";
import { createDojoLongPage } from "@/utils/dojoLongLayout";
import type {
  LinkedGroup,
  LinkedMember,
  LinkedResult,
} from "@/utils/linkedTeams";

const hero: LinkedMember = {
  name: "须佐之男",
  asset: {
    id: "389",
    assetId: "shikigami:389",
    library: "shikigami",
    name: "须佐之男",
    avatar: "/389.png",
  },
  sets: "狂骨",
  mainStats: "攻攻暴",
  metric: "伤害输出",
  twoPiece: "攻击加成两件套",
  skills: "",
  requirements: "暴击要满",
};
const master: LinkedMember = {
  ...hero,
  name: "晴明",
  asset: {
    id: "10",
    assetId: "onmyoji:10",
    library: "onmyoji",
    name: "晴明",
    avatar: "/10.png",
  },
  skills: "守",
};
const group = (
  entryId: string,
  values: Partial<LinkedGroup> = {},
): LinkedGroup => ({
  entryId,
  title: entryId,
  members: [hero],
  speed: "晴明 > 136",
  scene: "先手局",
  operation: "先标记敌方输出",
  ...values,
});

function draw(
  data: Partial<LinkedResult>,
  measurements: Record<string, number> = {},
  qr = new Map<LinkedGroup, { url: string }>(),
) {
  const keyFor = (owner: LinkedGroup, key: string, shared: boolean) =>
    `${shared ? "long" : owner.entryId}_${key}`;
  return createDojoLongPage(
    { battles: [], configs: [], warnings: [], matched: 0, total: 0, ...data },
    {
      title: "斗技攻略",
      theme: "builtin-ink",
      qrImages: qr,
      placeNode({ node, group, key, shared }) {
        node.id = keyFor(group, key, shared);
      },
      measureTextHeight(owner, key, shared) {
        return measurements[keyFor(owner, key, shared)];
      },
    },
  )[0];
}

function node(graph: GraphDocument, id: string) {
  const result = graph.nodes.find((item) => item.id === id);
  if (!result) throw new Error(`缺少图层 ${id}`);
  return result;
}

it("翻牌标题和手位文字增高后推动打法，清空后隐藏打法标签与分隔线", () => {
  const first = group("first", { matchupId: "shared" });
  const second = group("second", { matchupId: "shared" });
  const perTeam = group("perTeam");
  const data = { battles: [first, second, perTeam] };
  const baseline = draw(data);
  const expanded = draw(data, {
    first_battle_scene: 160,
    first_battle_heading: 130,
    first_battle_member_0_name: 145,
    first_battle_operation: 180,
    perTeam_battle_speed: 170,
  });
  expect(node(expanded, "first_battle_member_0_name").height).toBe(145);
  expect(node(expanded, "first_battle_operation").height).toBe(180);
  expect(node(expanded, "perTeam_battle_heading").y).toBeGreaterThan(
    node(baseline, "perTeam_battle_heading").y!,
  );
  expect(node(expanded, "perTeam_battle_speedPaper").height).toBeGreaterThan(
    node(expanded, "perTeam_battle_speed").height!,
  );
  const empty = draw(data, {
    first_battle_operation: 0,
    perTeam_battle_speed: 0,
  });
  for (const id of [
    "first_battle_operation",
    "first_battle_operation_label",
    "first_battle_operation_bar",
    "perTeam_battle_speedPaper",
  ]) {
    expect(node(empty, id).properties.meta?.visible).toBe(false);
  }
  expect(empty.nodes[0].height).toBeLessThan(baseline.nodes[0].height!);
});

it("表头和整行随最长的配装文本伸展，清空备注后收回高度", () => {
  const data = { configs: [group("config", { members: [hero, hero] })] };
  const baseline = draw(data);
  const expanded = draw(data, {
    long_page_tableHeading_metric: 110,
    config_config_member_0_sets: 130,
    config_config_member_0_twoPiece: 90,
    config_config_member_0_requirements: 180,
  });
  expect(node(expanded, "long_page_tableHeading").height).toBe(110);
  const row = node(expanded, "config_config_member_0_paper");
  const finalCell = node(expanded, "config_config_member_0_requirements");
  expect(row.y! + row.height! / 2).toBeGreaterThanOrEqual(
    finalCell.y! + finalCell.height! / 2,
  );
  expect(node(expanded, "config_config_member_0_number").height).toBe(
    row.height,
  );
  expect(node(expanded, "config_config_member_1_paper").y).toBeGreaterThan(
    node(baseline, "config_config_member_1_paper").y!,
  );
  expect(node(expanded, "config_config_member_1_paper").height).toBe(
    node(baseline, "config_config_member_1_paper").height,
  );
  const empty = draw(data, {
    config_config_member_0_requirements: 0,
    config_config_member_0_twoPiece: 0,
  });
  expect(
    node(empty, "config_config_member_0_requirements").properties.meta?.visible,
  ).toBe(false);
  expect(node(empty, "config_config_member_0_paper").height).toBeLessThan(
    node(baseline, "config_config_member_0_paper").height!,
  );
});

it("技能、待核实与二维码说明依次撑高后续区块", () => {
  const battle = group("battle", { members: [master, hero] });
  const data = {
    battles: [battle],
    skills: [group("explicit", { members: [master] })],
    unresolved: [group("unknown")],
  };
  const qr = new Map([[battle, { url: "data:image/png;base64,AA==" }]]);
  const baseline = draw(data, {}, qr);
  const inline = baseline.nodes.find(({ id }) =>
    /^long_page_skill_.*_detail$/.test(id),
  )!;
  const expanded = draw(
    data,
    {
      [inline.id]: 180,
      explicit_skill_detail: 200,
      explicit_skill_scene: 0,
      unknown_unresolved_text: 210,
      battle_battle_qrCaption: 185,
    },
    qr,
  );
  expect(node(expanded, inline.id).height).toBe(180);
  expect(node(expanded, "explicit_skill_detail").height).toBe(200);
  expect(node(expanded, "explicit_skill_scene").properties.meta?.visible).toBe(
    false,
  );
  expect(node(expanded, "unknown_unresolved_text").height).toBe(210);
  expect(node(expanded, "battle_battle_qrCaption").height).toBe(185);
  expect(node(expanded, "battle_battle_teamQr").y).toBeGreaterThan(
    node(baseline, "battle_battle_teamQr").y!,
  );
  expect(expanded.nodes[0].height).toBeGreaterThan(baseline.nodes[0].height!);
});
