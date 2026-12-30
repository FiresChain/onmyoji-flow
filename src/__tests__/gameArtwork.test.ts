import { dreamFlightId } from "@/configs/originals";
import { readContentText } from "@/utils/contentText";
import { buildRegularGraph } from "@/utils/regularWorkspaceGraph";
import {
  newDojoEntry,
  applyTeamEntryDraft,
  createTeamEntryDraft,
  replaceTeamEntryMember,
} from "@/utils/teamEntryEdit";
import { saveLocalTextBuild } from "@/utils/gameEquipment";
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
import { emptyRegular, projectFromGuide } from "@/utils/dojoProject";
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

it("主动更新操作时保留原富文本排版，其他对局正文不变", () => {
  const { project, target, other } = guide();
  const previous = buildDojoGraph(project).graph;
  const live = structuredClone(previous);
  const text = { entryId: target.entryId, field: "operations" as const };
  const edited = layer(project, live, text);
  edited.x += 14;
  edited.properties.style.textStyle.fontSize = 31;
  edited.properties.text = {
    content: "<p><strong>手改打法</strong></p>",
    rich: true,
  };
  const updated = apply(project, previous, live, {
    target,
    edit: {
      type: "text",
      field: "operations",
      value: "保留控制技能\n再标记首领",
    },
  });
  const rendered = layer(updated.next, updated.merged, text);
  expect(rendered.x).toBe(layer(updated.next, updated.proposal, text).x + 14);
  expect(rendered.properties.style.textStyle.fontSize).toBe(31);
  expect(rendered.properties.text).toEqual({
    content: "<p><strong>保留控制技能<br>再标记首领</strong></p>",
    rich: true,
  });
  const otherText = { ...text, entryId: other.entryId };
  expect(
    layer(updated.next, updated.merged, otherText).properties.text,
  ).toEqual(layer(project, previous, otherText).properties.text);
});

it("文字配装另存为局部副本时，码内备选固定原配装并保留头像手调", () => {
  const shared = {
    hero: hero.new,
    sets: "狂骨",
    main246: [null, null, null],
    twoPiece: null,
    metric: null,
    requirements: [],
    notes: [],
  };
  const guide = createGuideProject(
    {
      title: "各候选独立配装",
      matchups: [
        {
          condition: "文字阵容",
          base: [{ picks: [[hero.new], [], [], [], []], onmyoji: [] }],
          operations: [],
          changes: [],
        },
      ],
      builds: [shared],
      onmyoji: [],
      unresolved: [],
    },
    "pvp-si-huo-shi",
  );
  const battleEntry = newDojoEntry("battle", "码内阵容");
  const battleDraft = createTeamEntryDraft(battleEntry);
  replaceTeamEntryMember(battleDraft.source, 1, 400);
  battleDraft.alternatives = { "1": [{ id: 403 }] };
  const battle = applyTeamEntryDraft(battleEntry, battleDraft);
  const project = { ...projectFromGuide(guide), entries: [battle] };
  const match = guide.keys.matchups[0];
  const local = {
    entryId: match.id,
    lineupId: match.base[0],
    slot: 1,
    candidate: 0,
  };
  const backup = {
    entryId: battle.id,
    lineupId: battle.id,
    slot: 1,
    candidate: 1,
    field: "portrait" as const,
  };
  const previous = buildDojoGraph(project).graph;
  const live = structuredClone(previous);
  const portrait = layer(project, live, backup);
  portrait.properties.style.opacity = 0.62;
  expect(portrait.id).toContain("_auto_portrait");

  const next = saveLocalTextBuild(project, local, hero.new, {
    ...shared,
    sets: "破势",
  });
  const proposal = buildDojoGraph(next).graph;
  const pinned = layer(next, proposal, backup);
  expect(pinned.id).toContain("_ref_");
  const artwork = prepareGameArtwork(project, next, previous, live, proposal, {
    target: local,
    edit: { type: "equipment" },
  });
  const merged = mergeDojoGraph(artwork.previous, artwork.live, proposal);
  expect(layer(next, merged, backup).properties.style.opacity).toBe(0.62);
});

it("清空手调说明保留原图层和位移，未使用过说明的画布不增加空图层", () => {
  const entry = { ...newDojoEntry("battle", "先手"), operation: "先手控制" };
  const project = { ...emptyRegular(), theme: dreamFlightId, entries: [entry] };
  const before = buildRegularGraph(project, new Map());
  const live = structuredClone(before);
  const note = live.nodes.find((n) => n.id.endsWith("_page_notes"))!;
  note.x = note.x! + 12;
  note.properties.text = {
    rich: true,
    content: "<p><strong>先手控制</strong></p>",
  };
  const target = {
    entryId: entry.id,
    lineupId: entry.id,
    field: "operations" as const,
  };
  const edit = {
    type: "text" as const,
    field: "operations" as const,
    value: "",
  };
  const { project: next } = applyGameEdit(project, target, edit);
  const proposed = buildRegularGraph(next, new Map(), live);
  const prepared = prepareGameArtwork(project, next, before, live, proposed, {
    target,
    edit,
  });
  const result = mergeDojoGraph(prepared.previous, prepared.live, proposed);
  const saved = result.nodes.find((n) => n.id === note.id)!;
  expect(readContentText(saved.properties.text)).toBe("");
  expect(saved.x).toBe(note.x);
  expect(next.entries[0].operation).toBe("");
  expect(
    buildRegularGraph(next, new Map()).nodes.some((n) => n.id === note.id),
  ).toBe(false);
});
