import { beforeAll, expect, it, vi } from "vitest";
import { loadAssetCatalog } from "@/configs/assetCatalog";
import type { DojoEntry } from "@/types/dojo";
import type { GameTarget } from "@/types/gameWorkspace";
import { buildDojoGraph } from "@/utils/dojoGraph";
import { emptyDojo, projectFromGuide } from "@/utils/dojoProject";
import { createGameTargets } from "@/utils/gameTargets";
import { gameLayerTree, type LayerRow } from "@/utils/gameLayerTree";
import { buildGuideGraph } from "@/utils/guideLab/guideGraph";
import { createGuideProject } from "@/utils/guideLab/guideProject";
import { buildRegularGraph } from "@/utils/regularWorkspaceGraph";

beforeAll(async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        schemaVersion: 1,
        catalogVersion: "game-targets-test",
        libraries: {
          shikigami: [
            { id: "389", names: { zh: "须佐之男" }, avatar: "/389.png" },
            { id: "316", names: { zh: "八岐大蛇" }, avatar: "/316.png" },
          ],
          onmyoji: [
            { id: "10", names: { zh: "晴明" }, avatar: "/10.png" },
            { id: "11", names: { zh: "神乐" }, avatar: "/11.png" },
          ],
          onmyojiSkill: [
            {
              id: "10:1001",
              onmyojiId: "10",
              skillId: "1001",
              names: { zh: "言灵·守" },
              avatar: "/1001.png",
            },
          ],
          yuhun: [{ id: "300047", names: { zh: "狂骨" }, avatar: "/47.png" }],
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

function flatten(rows: LayerRow[]): LayerRow[] {
  return rows.flatMap((row) => [row, ...flatten(row.children ?? [])]);
}

it("按稳定阵容和手位定位长图、分页及旧稿中重复出现的式神", () => {
  const picks = [
    ["须佐之男", "八岐大蛇"],
    ["须佐之男"],
    ["须佐之男"],
    ["须佐之男"],
    ["八岐大蛇"],
  ];
  const guide = createGuideProject(
    {
      title: "版本攻略",
      matchups: [
        {
          condition: "对方前两手双拉",
          base: [
            { label: "抢速", picks, onmyoji: ["晴明"] },
            { label: "反打", picks, onmyoji: ["神乐", "晴明"] },
          ],
          changes: [],
          operations: ["开场先压对方拉条"],
        },
      ],
      builds: ["须佐之男", "八岐大蛇"].map((hero) => ({
        hero,
        sets: "狂骨",
        main246: [null, null, null],
        twoPiece: null,
        metric: null,
        requirements: [],
        notes: [],
      })),
      onmyoji: [{ name: "晴明", skills: ["言灵·守"], when: "遇到双拉" }],
      unresolved: [],
    },
    "pvp-si-huo-shi",
  );
  const [match] = guide.keys.matchups;
  const [first, second] = match.base;
  const target: GameTarget = {
    entryId: match.id,
    lineupId: second,
    slot: 1,
    candidate: 1,
    field: "portrait",
  };
  const long = {
    ...projectFromGuide(guide),
    longDetails: { pickNames: true },
  };
  for (const dojoLayout of ["long", "pages"] as const) {
    const project = { ...long, dojoLayout };
    const { graph } = buildDojoGraph(project);
    const primary = graph.nodes.find((n) =>
      n.id.endsWith(second + "_member_0_portrait"),
    )!;
    const backup = graph.nodes.find((n) =>
      n.id.endsWith(second + "_candidate_1_1_portrait"),
    )!;
    const before = structuredClone(graph.nodes);
    const targets = createGameTargets(project, graph.nodes);
    expect(targets.byNode.get(backup.id)).toEqual(target);
    expect(targets.find(target)).toBe(backup.id);
    expect(targets.related(target)).toEqual(
      expect.arrayContaining([primary.id, backup.id]),
    );
    expect(targets.related(target).some((id) => id.includes(first))).toBe(
      false,
    );
    const section = targets.section(target, backup.id);
    expect(section).toEqual(expect.arrayContaining([primary.id, backup.id]));
    expect(section.map((id) => targets.byNode.get(id)?.slot)).toEqual(
      expect.arrayContaining([0, 1, 2, 3, 4, 5]),
    );
    expect(
      section.every((id) => {
        const address = targets.byNode.get(id);
        return address?.lineupId === second && address.slot !== undefined;
      }),
    ).toBe(true);
    const nextHand = graph.nodes.find((node) =>
      node.id.endsWith(second + "_member_1_portrait"),
    )!;
    const point = (primary.x! + nextHand.x!) / 2;
    const caption = targets.byNode.get(
      primary.id.replace("_portrait", "_name"),
    );
    expect(caption).toMatchObject({
      entryId: match.id,
      lineupId: second,
      slot: 1,
    });
    expect(caption?.candidate).toBe(dojoLayout === "long" ? undefined : 0);
    const rows = flatten(gameLayerTree(project, graph.nodes, targets).tree);
    expect(
      rows.flatMap((row) => (row.nodeId ? [row.nodeId] : [])).sort(),
    ).toEqual(
      graph.nodes
        .filter((n) => n.type !== "dynamic-group")
        .map((n) => n.id)
        .sort(),
    );
    const hand = rows.find(
      (row) =>
        row.kind === "hand" &&
        flatten(row.children!).some((child) => child.nodeId === backup.id),
    )!;
    const hands = hand.children!.filter((child) => child.kind === "member");
    expect(hands.map((row) => row.anchor)).toEqual([primary.id, backup.id]);
    const sharedName = primary.id.replace("_portrait", "_name");
    expect(hand.children!.some((row) => row.nodeId === sharedName)).toBe(
      dojoLayout === "long",
    );
    if (dojoLayout === "pages")
      expect(
        hands[1].children!.some(
          (row) => row.nodeId === backup.id.replace("_portrait", "_name"),
        ),
      ).toBe(true);
    const pair = targets.memberLayers(backup.id)!;
    expect(pair.ids).toContain(backup.id);
    expect(pair.ids.includes(primary.id)).toBe(dojoLayout === "long");
    expect(pair.names).toEqual([
      (dojoLayout === "long" ? primary : backup).id.replace(
        "_portrait",
        "_name",
      ),
    ]);
    expect(pair.ids).not.toContain(nextHand.id);
    if (dojoLayout === "long") {
      const icons = createGameTargets(
        project,
        graph.nodes.filter((node) => !pair.names.includes(node.id)),
      );
      expect(icons.memberLayers(backup.id)?.ids).toEqual([backup.id]);
    }
    expect(
      targets.byNode.get(targets.find({ ...target, slot: 0 })!),
    ).toMatchObject({ lineupId: second, slot: 0, candidate: 1 });
    expect(
      targets.byNode.get(
        targets.find({
          entryId: match.id,
          lineupId: second,
          field: "operations",
        })!,
      ),
    ).toEqual({ entryId: match.id, field: "operations" });
    expect(
      targets
        .related({ entryId: guide.keys.builds[0] })
        .some((id) => targets.byNode.get(id)?.entryId === guide.keys.builds[1]),
    ).toBe(true);
    expect(
      targets.byNode.get(
        targets.find({ entryId: guide.keys.onmyoji[0], field: "skill" })!,
      ),
    ).toEqual({
      entryId: guide.keys.onmyoji[0],
      slot: 0,
      candidate: 0,
      field: "skill",
    });
    expect(graph.nodes).toEqual(before);

    const manualCopy = structuredClone(backup);
    manualCopy.id = "freehand-copy";
    delete manualCopy.properties.meta!.dojoEntryId;
    manualCopy.x = point;
    manualCopy.y = primary.y;
    const paper = graph.nodes.find((node) =>
      node.id.startsWith("linkedPaper_"),
    )!;
    backup.properties.meta!.visible = false;
    const live = createGameTargets(project, [...graph.nodes, manualCopy]);
    expect(live.byNode.get(backup.id)).toEqual(target);
    expect(live.byNode.has(manualCopy.id)).toBe(false);
    expect(live.memberLayers(manualCopy.id)).toBeUndefined();
    expect(live.memberLayers(primary.id)?.ids).not.toContain(backup.id);
    expect(live.byNode.has(paper.id)).toBe(false);
    expect(live.section(target, backup.id)).not.toContain(backup.id);
    expect(live.find(target)).toBe(
      dojoLayout === "long"
        ? primary.id
        : backup.id.replace("_portrait", "_name"),
    );
  }
  const old = buildGuideGraph(guide.draft, guide.theme, guide);
  const targets = createGameTargets(long, old.nodes);
  expect(targets.byNode.get(targets.find(target)!)).toEqual(target);
});

function codeEntry(
  id: string,
  role: DojoEntry["role"],
  { skillLevel = 0, configSlots = [4] } = {},
): DojoEntry {
  return {
    id,
    role,
    title: "同名队伍",
    source: {
      teamName: "同一原码",
      slotCount: 6,
      formation: {
        version: 1,
        teamDescription: "",
        members: Array.from({ length: 6 }, (_, index) => ({
          index,
          kind: index ? "shikigami" : "onmyoji",
          occupied: [0, 1, 4].includes(index),
          id: index === 0 ? 10 : [1, 4].includes(index) ? 389 : null,
          skills:
            index === 0 && skillLevel ? [{ id: 1001, level: skillLevel }] : [],
          yuhunSetGroups: index === 4 ? [[47]] : [],
          twoPieceEffectIds: [],
        })),
      },
      editableTargets: configSlots.map((slot) => ({
        entityIndex: slot,
        shikigamiId: 389,
        yuhunConfigEnabled: true,
        metricId: 7,
      })),
    },
  };
}

it("区分码内可用手位和配装行序号并保留旧常规卡片的名称绑定", () => {
  const build = codeEntry("coded_build", "config");
  const lineup = {
    ...codeEntry("coded_line", "battle"),
    alternatives: { 4: [{ id: 316 }] },
  };
  const alternateLine = {
    ...lineup,
    id: "code_line_2",
    matchupId: lineup.id,
  };
  const project = { ...emptyDojo(), entries: [build, lineup, alternateLine] };
  const { graph } = buildDojoGraph(project);
  const targets = createGameTargets(project, graph.nodes);
  for (const entry of [build, lineup]) {
    const row = {
      entryId: entry.id,
      lineupId: entry.id,
      slot: 4,
      candidate: 0,
      field: "portrait",
    } satisfies GameTarget;
    expect(
      targets.byNode.get("dojo_" + entry.id + "_config_member_0_portrait"),
    ).toEqual(row);
  }
  const backup = {
    entryId: lineup.id,
    lineupId: lineup.id,
    slot: 4,
    candidate: 1,
    field: "portrait",
  } satisfies GameTarget;
  const firstRowId = "dojo_" + build.id + "_config_member_0_";
  const firstPaper = graph.nodes.find(({ id }) => id === firstRowId + "paper")!;
  const config = targets.sectionTarget(firstRowId + "portrait")!;
  expect(targets.sectionKind(config)).toBe("config");
  const row = targets.section(config);
  expect(row).toContain(firstRowId + "portrait");
  expect(row).not.toContain(firstPaper.id);
  expect(row.every((id) => id.startsWith(firstRowId))).toBe(true);
  expect(targets.byNode.get(targets.find(backup)!)).toEqual(backup);
  expect(
    targets.byNode.get(
      targets.find({ ...backup, lineupId: alternateLine.id })!,
    ),
  ).toEqual({
    ...backup,
    entryId: alternateLine.id,
    lineupId: alternateLine.id,
  });

  const regular = { ...project, layout: "cover" as const, entries: [lineup] };
  const card = buildRegularGraph(regular, new Map());
  for (const node of card.nodes) delete node.properties.meta?.teamCardId;
  const regularTargets = createGameTargets(regular, card.nodes);
  const name = regularTargets.find({ ...backup, candidate: 0, field: "name" })!;
  expect(regularTargets.byNode.get(name)).toEqual({
    ...backup,
    candidate: 0,
    field: "name",
  });
  expect(
    regularTargets.sectionKind({ ...backup, field: "portrait" }, name),
  ).toBe("regular");
  expect(regularTargets.section(backup, name)).toContain(name);
  const portrait = regularTargets.find({
    ...backup,
    candidate: 0,
    field: "portrait",
  })!;
  expect(regularTargets.memberLayers(name)?.portraits).toContain(portrait);
});

it("按来源区分同一原码的翻牌、两条配装和汇总技能", () => {
  const first = codeEntry("first", "battle", {
    skillLevel: 1,
    configSlots: [1, 4],
  });
  const project = { ...emptyDojo(), entries: [first] };
  const { graph } = buildDojoGraph(project);
  const targets = createGameTargets(project, graph.nodes);
  const configPrefix = "dojo_first_config_member_0_";
  const configPortrait = configPrefix + "portrait";
  const config = targets.byNode.get(configPortrait)!;
  const battle = Array.from(targets.byNode).find(
    ([id, address]) =>
      id.startsWith("dojo_first_battle_") &&
      address.slot === config.slot &&
      address.field === "portrait",
  )!;
  expect(battle[1]).toEqual(config);
  expect(targets.memberLayers(battle[0])?.ids).not.toContain(configPortrait);
  expect(targets.memberLayers(configPortrait)).toBeUndefined();
  expect(targets.sectionKind(config)).toBe("config");
  expect(targets.sectionKind(battle[1])).toBe("lineup");
  expect(targets.sectionKind({ ...config }, configPortrait)).toBe("config");
  const secondConfig = targets.sectionTarget(
    "dojo_first_config_member_1_portrait",
  )!;
  expect(secondConfig).toMatchObject({ entryId: first.id, slot: 4 });
  expect(targets.section(secondConfig)).not.toContain(configPortrait);
  expect(targets.section(secondConfig)).toContain(
    "dojo_first_config_member_1_portrait",
  );

  const skill = graph.nodes.find(
    ({ id }) =>
      id.startsWith("dojo_long_page_skill_") && id.endsWith("_detail"),
  )!;
  const address = targets.sectionTarget(skill.id)!;
  expect(address).toMatchObject({ entryId: first.id, slot: 0 });
  expect(targets.sectionKind(address, skill.id)).toBe("skill");
  expect(targets.byNode.has(skill.id)).toBe(false);

  const shared = {
    ...project,
    entries: [first, codeEntry("second", "battle", { skillLevel: 2 })],
  };
  const drawing = buildDojoGraph(shared).graph;
  const sharedTargets = createGameTargets(shared, drawing.nodes);
  expect(drawing.nodes.some(({ id }) => id === skill.id)).toBe(true);
  expect(sharedTargets.sectionTarget(skill.id)).toBeUndefined();
  const layers = flatten(
    gameLayerTree(shared, drawing.nodes, sharedTargets).tree,
  );
  const sharedRow = layers.find(
    (row) =>
      row.kind === "skill" && row.children!.some((c) => c.nodeId === skill.id),
  )!;
  expect(sharedRow.children!.some((c) => c.nodeId === skill.id + "_icon")).toBe(
    true,
  );
  const cards = layers.filter((row) => row.kind === "team");
  expect(cards).toHaveLength(2);
  expect(
    cards.every(
      (card) => !flatten(card.children!).some((row) => row.nodeId === skill.id),
    ),
  ).toBe(true);
});

it("御魂和技能图文按所属手位组织，独立同名素材只关联自己的文字", () => {
  const entry = codeEntry("first", "battle", {
    skillLevel: 1,
    configSlots: [4],
  });
  const project = {
    ...emptyDojo(),
    entries: [entry],
    longDisplay: { soul: "both" as const, skill: "both" as const },
  };
  const { graph } = buildDojoGraph(project);
  const portrait = graph.nodes.find(
    (n) => n.properties.selectedAsset?.name === "须佐之男",
  )!;
  const icon = structuredClone(portrait);
  icon.id = "my-portrait";
  icon.properties.meta = {};
  icon.properties.assetName = { labelNodeId: "my-label" };
  const label = {
    ...icon,
    id: "my-label",
    type: "textNode",
    properties: {
      style: icon.properties.style,
      meta: { assetNameOwnerId: icon.id },
      text: { content: "手工文字", rich: false },
    },
  };
  const nodes = [...graph.nodes, icon, label, { ...label, id: "copy-label" }];
  const mapped = gameLayerTree(
    project,
    nodes,
    createGameTargets(project, nodes),
  );
  const rows = flatten(mapped.tree);
  const pair = rows.find((row) => row.anchor === icon.id);
  expect(pair?.children?.map((c) => c.nodeId)).toEqual([icon.id, label.id]);
  const field = rows.find(
    (row) =>
      row.kind === "gear" && row.children!.some((c) => c.detail === "狂骨"),
  )!;
  expect(
    field.children!.filter((c) => c.detail === "狂骨").map((c) => c.kind),
  ).toEqual(["image", "text"]);
  expect(rows.filter((row) => row.nodeId)).toHaveLength(mapped.flat.length);

  // A template may use a material's own label instead of a generated sets row.
  // Selecting that text must edit its owner's equipment, never a copied layer.
  const soul = graph.nodes.find(
    (n) => n.id === field.children!.find((c) => c.kind === "image")!.nodeId,
  )!;
  const caption = {
    ...label,
    id: "soul-caption",
    properties: { ...label.properties, meta: { assetNameOwnerId: soul.id } },
  };
  soul.properties.assetName = { labelNodeId: caption.id };
  const index = createGameTargets(project, [
    ...nodes,
    caption,
    { ...caption, id: "loose-copy" },
  ]);
  const target = index.sectionTarget(soul.id)!;
  expect(target.field).toBe("gear");
  expect(index.sectionTarget(caption.id)).toEqual(target);
  expect(index.sectionKind(target, caption.id)).toBe(
    index.sectionKind(target, soul.id),
  );
  expect(index.sectionTarget("loose-copy")).toBeUndefined();
  expect(index.sectionTarget("my-label")).toBeUndefined();
});
