import { beforeAll, expect, it, vi } from "vitest";
import { loadAssetCatalog } from "@/configs/assetCatalog";
import type { GraphDocument, GraphNode } from "@/ts/schema";
import type { DojoProject } from "@/types/dojo";
import type {
  GameEdit,
  GameEditContext,
  GameTarget,
} from "@/types/gameWorkspace";
import { buildDojoGraph } from "@/utils/dojoGraph";
import { mergeDojoGraph } from "@/utils/dojoMerge";
import { projectFromGuide } from "@/utils/dojoProject";
import { prepareGameArtwork } from "@/utils/gameArtwork";
import { applyGameEdit } from "@/utils/gameEdits";
import { createGameTargets } from "@/utils/gameTargets";
import { createGuideProject } from "@/utils/guideLab/guideProject";

const hero = {
  starter: "帝释天",
  other: "因幡辉夜姬",
  duplicate: "久次良",
  new: "须佐之男",
};
const buildKeys = [
  "a91688f8-96a6-491c-9764-8f5c393c56e5",
  "8379aa0e-77b7-4828-b4d1-772a9e258ded",
];

beforeAll(async () => {
  const shikigami = Object.values(hero).map((name, index) => ({
    id: String(400 + index),
    names: { zh: name },
    avatar: `/${400 + index}.png`,
  }));
  vi.stubGlobal("fetch", async () => ({
    ok: true,
    json: async () => ({
      schemaVersion: 1,
      catalogVersion: "game-artwork-test",
      libraries: {
        shikigami,
        onmyoji: [],
        yuhun: [],
        onmyojiSkill: [],
        hunling: [],
      },
    }),
  }));
  try {
    await loadAssetCatalog();
  } finally {
    vi.unstubAllGlobals();
  }
});

function guide() {
  const team = createGuideProject(
    {
      title: "两段对局",
      matchups: [
        {
          condition: "抢速",
          base: [
            {
              label: "先手线",
              picks: [
                [hero.starter],
                [hero.other, hero.duplicate, hero.duplicate],
                [],
                [],
                [],
              ],
              onmyoji: [],
              buildRefs: { "2": [null, ...buildKeys] },
            },
          ],
          changes: [],
          operations: ["先锁定对方关键式神"],
        },
        {
          condition: "拉锯",
          base: [
            {
              label: "后手线",
              picks: [[hero.other], [hero.starter], [], [], []],
              onmyoji: [],
            },
          ],
          changes: [],
          operations: ["等待对方出手"],
        },
      ],
      builds: buildKeys.map((buildId, index) => ({
        buildId,
        hero: hero.duplicate,
        sets: index ? "共潜" : "蚌精",
        main246: [null, null, null],
        twoPiece: null,
        metric: null,
        requirements: [],
        notes: [],
      })),
      onmyoji: [],
      unresolved: [],
    },
    "pvp-si-huo-shi",
  );
  return {
    project: projectFromGuide(team),
    target: {
      entryId: team.keys.matchups[0].id,
      lineupId: team.keys.matchups[0].base[0],
    },
    other: {
      entryId: team.keys.matchups[1].id,
      lineupId: team.keys.matchups[1].base[0],
    },
  };
}

function layer(project: DojoProject, graph: GraphDocument, target: GameTarget) {
  const { byNode } = createGameTargets(project, graph.nodes);
  const node = graph.nodes.find(({ id }) => {
    const candidate = byNode.get(id);
    return (
      candidate?.entryId === target.entryId &&
      candidate.lineupId === target.lineupId &&
      candidate.slot === target.slot &&
      candidate.candidate === target.candidate &&
      candidate.field === target.field
    );
  });
  expect(node).toBeDefined();
  return node!;
}

function apply(
  project: DojoProject,
  previous: GraphDocument,
  live: GraphDocument,
  context: GameEditContext & { edit: GameEdit },
) {
  const next = applyGameEdit(project, context.target, context.edit).project;
  const proposal = buildDojoGraph(next).graph;
  const inputs = prepareGameArtwork(
    project,
    next,
    previous,
    live,
    proposal,
    context,
  );
  return {
    next,
    proposal,
    merged: mergeDojoGraph(inputs.previous, inputs.live, proposal),
  };
}

it("换人更新默认图片并保留位置和透明度", () => {
  const { project, target } = guide();
  const original = buildDojoGraph(project).graph;
  const live = structuredClone(original);
  const pick = { ...target, slot: 2, candidate: 1, field: "portrait" as const };
  const chosen = layer(project, live, pick);
  chosen.x += 15;
  chosen.properties.style.opacity = 0.62;
  const replaced = apply(project, original, live, {
    target: pick,
    edit: { type: "replace", name: hero.new },
  });
  const updated = layer(replaced.next, replaced.merged, pick);
  const generated = layer(replaced.next, replaced.proposal, pick);
  expect(updated.x).toBe(generated.x + 15);
  expect(updated.properties.selectedAsset).toMatchObject({
    name: hero.new,
    avatar: "/403.png",
  });
  expect(updated.properties.style.opacity).toBe(0.62);
});

it("内容换人同步头像与手位名称，保留同名备选、手调样式和作者指定的显示名", () => {
  const { project: base, target } = guide();
  const project = { ...base, longDetails: { pickNames: true } };
  const original = buildDojoGraph(project).graph;
  const live = structuredClone(original);
  const hand = { ...target, slot: 2, field: "name" as const };
  const label = layer(project, live, hand);
  label.properties.style.textStyle.fontSize = 21;
  const replace = () =>
    apply(project, original, live, {
      target: { ...hand, field: "portrait", candidate: 1 },
      edit: { type: "replace", name: hero.new },
    });
  const updated = replace();
  const name = layer(updated.next, updated.merged, hand);
  expect(name.properties.text?.content).toContain(hero.new);
  expect(name.properties.text?.content.split(hero.duplicate)).toHaveLength(2);
  expect(name.properties.style.textStyle.fontSize).toBe(21);
  label.properties.text = { rich: true, content: "<p><b>二手补位</b></p>" };
  const custom = replace();
  expect(layer(custom.next, custom.merged, hand).properties.text).toEqual(
    label.properties.text,
  );
});

it("解绑时与来源同值的名称不再跟随换人，头像仍正常更新", () => {
  const { project: base, target } = guide();
  const project = { ...base, longDetails: { pickNames: true } };
  const previous = buildDojoGraph(project).graph;
  const live = structuredClone(previous);
  const name = { ...target, slot: 2, field: "name" as const };
  const portrait = { ...name, candidate: 1, field: "portrait" as const };
  const detached = layer(project, live, name);
  detached.properties.meta = {
    ...detached.properties.meta,
    independentContent: true,
  };
  const result = apply(project, previous, live, {
    target: portrait,
    edit: { type: "replace", name: hero.new },
  });
  expect(
    layer(result.next, result.merged, portrait).properties.selectedAsset?.name,
  ).toBe(hero.new);
  expect(
    layer(result.next, result.proposal, name).properties.text?.content,
  ).toContain(hero.new);
  const kept = layer(result.next, result.merged, name);
  expect(kept.properties.text).toEqual(
    layer(project, previous, name).properties.text,
  );
  expect(kept.properties.meta?.independentContent).toBe(true);
});
