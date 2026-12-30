import { beforeAll, expect, it, vi } from "vitest";
import { loadAssetCatalog } from "@/configs/assetCatalog";
import type { DojoEntry } from "@/types/dojo";
import { projectLinkedResult } from "@/utils/dojoGraph";
import { emptyRegular, projectFromGuide } from "@/utils/dojoProject";
import { saveLocalTextBuild, updateCodeEquipment } from "@/utils/gameEquipment";
import { createGuideProject } from "@/utils/guideLab/guideProject";
import { buildRegularGraph } from "@/utils/regularWorkspaceGraph";
import { dreamFlightId } from "@/configs/originals";
import { getGameLineup } from "@/utils/gameEdits";
import { createGameTargets } from "@/utils/gameTargets";
import { boundSuitPicker } from "@/utils/boundEquipment";
import { readContentText } from "@/utils/contentText";
import {
  createTeamEntryDraft,
  setTeamEntryConfig,
  setTeamEntrySuits,
} from "@/utils/teamEntryEdit";

beforeAll(async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        schemaVersion: 1,
        catalogVersion: "game-equipment-test",
        libraries: {
          shikigami: [
            { id: "389", names: { zh: "须佐之男" }, avatar: "/389.png" },
            { id: "255", names: { zh: "阎魔" }, avatar: "/255.png" },
          ],
          onmyoji: [
            { id: "10", names: { zh: "晴明" }, avatar: "/10.png" },
            { id: "11", names: { zh: "神乐" }, avatar: "/11.png" },
          ],
          onmyojiSkill: [],
          yuhun: [
            { id: "300047", names: { zh: "狂骨" }, avatar: "/47.png" },
            { id: "300048", names: { zh: "破势" }, avatar: "/48.png" },
            {
              id: "300049",
              names: { zh: "荒骷髅" },
              type: "PVE",
              avatar: "/49.png",
            },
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

const original = {
  hero: "须佐之男",
  sets: "狂骨",
  main246: [null, null, null],
  twoPiece: null,
  metric: null,
  requirements: [],
  notes: [],
};

function textProject(configured: boolean) {
  const guide = createGuideProject(
    {
      title: "同式神复用",
      matchups: ["双拉", "离吞"].map((condition) => ({
        condition,
        base: [{ picks: [["须佐之男"], [], [], [], []], onmyoji: [] }],
        changes: [],
        operations: [],
      })),
      builds: configured ? [original] : [],
      onmyoji: [],
      unresolved: [],
    },
    "pvp-si-huo-shi",
  );
  const [match] = guide.keys.matchups;
  return {
    project: projectFromGuide(guide),
    target: {
      entryId: match.id,
      lineupId: match.base[0],
      slot: 1,
      candidate: 0,
    },
  };
}

function gameCode(): DojoEntry {
  return {
    id: "existing-code",
    title: "码内阵容",
    role: "battle",
    fingerprint: "test-fingerprint",
    source: {
      teamName: "原码",
      slotCount: 6,
      formation: {
        version: 1,
        teamDescription: "",
        members: Array.from({ length: 6 }, (_, index) => ({
          index,
          kind: index ? "shikigami" : "onmyoji",
          occupied: index < 2,
          id: index === 0 ? 10 : index === 1 ? 389 : null,
          skills: index === 0 ? [{ id: 1001, level: 2 }] : [],
          yuhunSetGroups: [],
          twoPieceEffectIds: [],
        })),
      },
    },
  };
}

it("另存当前候选的配装时保留文字稿与原码中隐式使用原配装的候选", () => {
  const { project, target } = textProject(true);
  const code = gameCode();
  const backup = gameCode();
  backup.id = "other-code";
  const { source } = createTeamEntryDraft(backup);
  source.formation.members[1].id = 255;
  backup.source = source;
  backup.alternatives = { 1: [{ id: 389 }] };
  project.entries.push(code, backup);
  const before = structuredClone(project);
  const next = saveLocalTextBuild(project, target, original.hero, {
    ...original,
    sets: "破势",
  });
  const rows = projectLinkedResult(next).battles;
  const own = rows.find(({ entryId }) => entryId === target.entryId)!;
  const other = rows.find(
    ({ entryId, partId }) => entryId !== target.entryId && partId,
  )!;
  const coded = rows.find(({ entryId }) => entryId === code.id)!;
  expect(own.members[0].sets).toBe("破势");
  expect(other.members[0].sets).toBe("狂骨");
  expect(coded.members[coded.memberSlots!.indexOf(1)].sets).toBe("狂骨");
  expect(next.guide?.draft.builds).toHaveLength(2);
  expect(next.entries[0].source).toBe(code.source);
  expect(next.entries[0].edited).toBeUndefined();
  expect(next.entries[1].alternatives?.[1]?.[0]?.buildRef).toBeTruthy();
  expect(next.entries[1].source).toBe(backup.source);
  expect(next.entries[1].edited).toBeUndefined();
  expect(project).toEqual(before);
});

it("另存不能顺带给另一个原先没有配装的同式神候选自动配置", () => {
  const { project, target } = textProject(false);
  const before = structuredClone(project);
  expect(() =>
    saveLocalTextBuild(project, target, original.hero, original),
  ).toThrow("其他候选的自动配装");
  expect(project).toEqual(before);
});

it("编辑码内候选阴阳师技能会标记阵容已改并保留主选技能", () => {
  const { project } = textProject(true);
  const entry = { ...gameCode(), alternatives: { 0: [{ id: 11 }] } };
  project.entries.push(entry);
  const draft = createTeamEntryDraft(entry);
  const skills = [{ id: 1101, level: 5 }];
  draft.alternatives![0][0].skills = skills;
  const next = updateCodeEquipment(project, entry, 0, draft);
  expect(next.entries[0]).toMatchObject({
    edited: true,
    alternatives: { 0: [{ id: 11, skills }] },
  });
  expect(
    createTeamEntryDraft(next.entries[0]).source.formation.members[0].skills,
  ).toEqual([{ id: 1001, level: 2 }]);
  expect(entry.alternatives[0]).toEqual([{ id: 11 }]);
});

it("从两件套图标替换御魂时只更新该组，重新出图的图标和文字一致", () => {
  const entry = gameCode();
  const { source } = createTeamEntryDraft(entry);
  setTeamEntryConfig(source, 1, true);
  setTeamEntrySuits(
    source,
    1,
    [
      { count: 4, ids: [300047] },
      { count: 2, ids: [300048] },
    ],
    [],
    new Map([
      [300047, "狂骨"],
      [300048, "破势"],
    ]),
  );
  const project = {
    ...emptyRegular(),
    theme: dreamFlightId,
    entries: [{ ...entry, source }],
    presentation: { mode: "suggested", suits: "both" } as const,
  };
  const graph = buildRegularGraph(project, new Map());
  const targets = createGameTargets(project, graph.nodes);
  const picker = (name: string) => {
    const node = graph.nodes.find(
      (n) => n.properties.selectedAsset?.name === name,
    )!;
    const target = targets.sectionTarget(node.id)!;
    return boundSuitPicker(
      project,
      target,
      getGameLineup(project, target)!,
      node,
    )!;
  };
  expect(picker("狂骨").items.some((s) => s.name === "荒骷髅")).toBe(false);
  const pair = picker("破势");
  const next = pair.change(pair.items.find((s) => s.name === "荒骷髅")!);
  const updated = createTeamEntryDraft(next.entries[0]).source;
  expect(updated.formation.members[1].yuhunSetGroups).toEqual([
    [300047],
    [300049],
  ]);
  expect(updated.editableTargets?.[0].suitRequirements).toMatchObject([
    { count: 4, name: "狂骨" },
    { count: 2, name: "荒骷髅" },
  ]);
  const rendered = buildRegularGraph(next, new Map());
  expect(
    rendered.nodes
      .filter((n) => n.properties.assetLibrary === "yuhun")
      .map((n) => n.properties.selectedAsset?.name),
  ).toEqual(["狂骨", "荒骷髅"]);
  // The suggested template contracts this pair into its game shorthand.
  expect(
    rendered.nodes.some((n) => readContentText(n.properties.text) === "狂荒"),
  ).toBe(true);
  expect(source.formation.members[1].yuhunSetGroups).toEqual([
    [300047],
    [300048],
  ]);
});
