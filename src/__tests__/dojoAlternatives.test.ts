import { beforeAll, expect, it, vi } from "vitest";
import { loadAssetCatalog } from "@/configs/assetCatalog";
import { buildDojoGraph } from "@/utils/dojoGraph";
import { emptyDojo, restoreDojo } from "@/utils/dojoProject";
import {
  applyTeamEntryDraft,
  createTeamEntryDraft,
  newDojoEntry,
  replaceTeamEntryMember,
  setTeamEntryConfig,
  teamEntryDraftChanged,
  teamEntrySourceChanged,
} from "@/utils/teamEntryEdit";
import { planTeamTransfer } from "@/utils/teamTransfer";

beforeAll(async () => {
  const asset = (id: string, name: string) => ({
    id,
    names: { zh: name },
    avatar: `/${id}.png`,
  });
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        schemaVersion: 1,
        catalogVersion: "dojo-alternatives-test",
        libraries: {
          shikigami: [asset("372", "因幡辉夜姬"), asset("389", "须佐之男")],
          onmyoji: [asset("10", "晴明"), asset("11", "神乐")],
          onmyojiSkill: [
            {
              ...asset("11:1108", "通灵·疾风"),
              onmyojiId: "11",
              skillId: "1108",
            },
          ],
          yuhun: [asset("300047", "狂骨"), asset("300048", "荒骷髅")],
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

function battle(id: string) {
  const entry = {
    ...newDojoEntry("battle", id),
    id,
    scene: "先手敌方",
    operation: "标记首领",
  };
  const draft = createTeamEntryDraft(entry);
  replaceTeamEntryMember(draft.source, 0, 10);
  replaceTeamEntryMember(draft.source, 1, 389);
  return applyTeamEntryDraft(entry, draft);
}

function config(id: string, suit: number, bound = false) {
  const entry = { ...newDojoEntry("config", id), id };
  const draft = createTeamEntryDraft(entry);
  const slot = bound ? 2 : 1;
  if (bound) {
    replaceTeamEntryMember(draft.source, 1, 372);
    setTeamEntryConfig(draft.source, 1, true);
    draft.source.editableTargets![0].highestStat = "speed";
  }
  replaceTeamEntryMember(draft.source, slot, 389);
  setTeamEntryConfig(draft.source, slot, true);
  draft.source.formation.members[slot].yuhunSetGroups = [[suit]];
  const speedTarget = draft.source.editableTargets!.find(
    ({ entityIndex }) => entityIndex === slot,
  )!;
  speedTarget.ranges = [
    { stat: "speed", min: 150, max: 160, percentage: false },
  ];
  return applyTeamEntryDraft(entry, draft);
}

it("重开后保留合法候选与分组，编辑候选或技能会标记原码有差异", () => {
  const entry = battle("battle");
  delete entry.edited;
  const draft = createTeamEntryDraft(entry);
  draft.alternatives = {
    "0": [{ id: 10 }, { id: 11, skills: [{ id: 1108, level: 4 }] }],
    "1": [
      { id: 389 },
      { id: 389, buildRef: { entryId: "absent-config", slot: 2 } },
      ...Array.from({ length: 15 }, (_, i) => ({ id: i + 1000 })),
    ],
    "2": [{ id: 372 }],
  };
  expect(teamEntrySourceChanged(entry, draft)).toBe(true);
  const saved = { ...applyTeamEntryDraft(entry, draft), matchupId: "match-1" };
  const reopened = restoreDojo({ ...emptyDojo(), entries: [saved] })
    ?.entries[0];
  expect(reopened?.edited).toBe(true);
  expect(reopened?.matchupId).toBe("match-1");
  expect(reopened?.alternatives?.["0"]).toEqual([
    { id: 11, skills: [{ id: 1108, level: 4 }] },
  ]);
  expect(reopened?.alternatives?.["1"]).toHaveLength(11);
  expect(reopened?.alternatives?.["1"][0]).toEqual(draft.alternatives["1"][1]);
  expect(reopened?.alternatives?.["2"]).toBeUndefined();
  const copy = createTeamEntryDraft(reopened!);
  expect(teamEntryDraftChanged(reopened!, copy)).toBe(false);
  copy.alternatives!["0"][0].skills![0].level = 5;
  expect(teamEntrySourceChanged(reopened!, copy)).toBe(true);
  expect(reopened?.alternatives?.["0"][0].skills?.[0].level).toBe(4);
  replaceTeamEntryMember(copy.source, 0, null);
  expect(
    applyTeamEntryDraft(reopened!, copy).alternatives?.["0"],
  ).toBeUndefined();
});

it("旧版长图和分页展示同手的多套配装与阴阳师候选，保留手填配速和独立范围", () => {
  const one = config("one", 47);
  const two = config("two", 48, true);
  const lineup = {
    ...battle("battle"),
    buildRefs: { "1": { entryId: one.id, slot: 1 } },
    alternatives: {
      "0": [{ id: 11, skills: [{ id: 1108, level: 4 }] }],
      "1": [
        { id: 389, buildRef: { entryId: two.id, slot: 2 } },
        { id: 372, buildRef: { entryId: two.id, slot: 2 } },
      ],
    },
  };
  for (const dojoLayout of ["long", "pages"] as const) {
    const project = {
      ...emptyDojo(),
      dojoLayout,
      longEdition: undefined,
      showQr: true,
      entries: [lineup, one, two],
    };
    const { graph, result } = buildDojoGraph(
      project,
      new Map([[lineup.id, "data:image/png;base64,qr"]]),
    );
    const [linked] = result.battles;
    expect(result).toMatchObject({ matched: 2, total: 3 });
    expect(result.warnings).toEqual([
      expect.stringContaining("指定的配装已失效"),
    ]);
    expect(linked.members[1]).toMatchObject({
      sets: "狂骨",
      speed: "速度 150–160",
    });
    expect(linked.alternatives?.["1"]).toMatchObject([
      { sets: "荒骷髅", requirements: "", sourceTitle: two.title },
      { sets: "", requirements: "" },
    ]);
    expect(linked.speed).toBe("");
    const own = graph.nodes.filter(
      (node) => node.properties.meta?.dojoEntryId === lineup.id,
    );
    expect(
      own.find((node) => node.properties.templateBinding?.kind === "teamQr")
        ?.properties.image?.url,
    ).toBe("data:image/png;base64,qr");
    if (dojoLayout === "long") {
      const table = graph.nodes.find(
        (node) => node.properties.text?.content === "御魂配置",
      )!;
      const skill = graph.nodes.find(
        (node) => node.properties.text?.content === "通灵·疾风 Lv4",
      )!;
      expect(skill.y!).toBeGreaterThan(table.y!);
      expect(skill.properties.meta?.dojoShared).toBe(true);
      const label = own.find((node) => node.id.endsWith("member_1_name"))!;
      expect(label.properties.text?.content).toMatch(/#01[\s\S]*#03/);
      const reordered = buildDojoGraph({
        ...project,
        order: { battle: [lineup.id], config: [two.id, one.id] },
      }).graph;
      expect(
        reordered.nodes.find((node) => node.id === label.id)?.properties.text
          ?.content,
      ).toMatch(/#03[\s\S]*#02/);
    } else {
      expect(
        own.find((node) => node.id.endsWith("candidate_0_11_auto_detail"))
          ?.properties.text?.content,
      ).toBe("通灵·疾风 Lv4");
    }
    const main = own.find((node) => node.id.endsWith("member_1_portrait"))!;
    const alt = own.find((node) =>
      node.id.endsWith("candidate_1_389_ref_two_2_portrait"),
    )!;
    expect(alt.y).toBe(main.y);
    expect(alt.x).toBeGreaterThan(main.x!);
    expect(new Set(graph.nodes.map((node) => node.id)).size).toBe(
      graph.nodes.length,
    );
    expect(
      buildDojoGraph({
        ...project,
        entries: [{ ...lineup, speed: "手填配速" }, one, two],
      }).result.battles[0].speed,
    ).toBe("手填配速");
  }
});

it("恢复按真实槽数验证候选，保留七槽原码的第六手", () => {
  const entry = battle("seven");
  const draft = createTeamEntryDraft(entry);
  draft.source.slotCount = 7;
  draft.source.formation.members.push({
    ...draft.source.formation.members[5],
    index: 6,
    id: 372,
    occupied: true,
  });
  const saved = {
    ...entry,
    source: draft.source,
    matchupId: "bad id",
    alternatives: {
      "6": [{ id: 389 }, { id: 999, buildRef: { entryId: "config", slot: 7 } }],
      "7": [{ id: 372 }],
    },
  };
  const reopened = restoreDojo({ ...emptyDojo(), entries: [saved] })!;
  expect(reopened.entries[0].matchupId).toBeUndefined();
  expect(reopened.entries[0].alternatives).toEqual({ "6": [{ id: 389 }] });
  const { graph } = buildDojoGraph({ ...reopened, dojoLayout: "long" });
  const main = graph.nodes.find((node) =>
    node.id.endsWith("member_2_portrait"),
  )!;
  const alt = graph.nodes.find((node) =>
    node.id.endsWith("candidate_6_389_auto_portrait"),
  )!;
  expect(alt.y).toBe(main.y);
  expect(alt.x).toBeGreaterThan(main.x!);
  const { graph: pages } = buildDojoGraph({ ...reopened, dojoLayout: "pages" });
  expect(
    pages.nodes.find((node) => node.id.endsWith("hand_6"))?.properties.text
      ?.content,
  ).toBe("6 手");
});

it("长图相邻的同组队伍共享相同文案，分页逐队保留", () => {
  const entries = [
    { ...battle("first"), matchupId: "match" },
    { ...battle("second"), matchupId: "match", operation: "第二套操作" },
    { ...battle("third"), matchupId: "other" },
  ];
  for (const dojoLayout of ["long", "pages"] as const) {
    const { graph } = buildDojoGraph({ ...emptyDojo(), dojoLayout, entries });
    const texts = graph.nodes.map((node) => node.properties.text?.content);
    expect(texts.filter((text) => text === "先手敌方")).toHaveLength(
      dojoLayout === "long" ? 2 : 3,
    );
    expect(texts.filter((text) => text === "标记首领")).toHaveLength(2);
    expect(texts).toContain("第二套操作");
  }
});

it("跨画布移动仍保留候选并隔离复制的配装来源和分组", () => {
  const donor = config("one", 47);
  const ref = { entryId: donor.id, slot: 1 };
  const entry = {
    ...battle("battle"),
    matchupId: "group",
    alternatives: { "1": [{ id: 389, buildRef: ref }] },
  };
  const source = { ...emptyDojo(), entries: [donor, entry] };
  const target = { ...emptyDojo(), entries: [donor] };
  const request = { fromRoot: "source", toRoot: "target", entryId: entry.id };
  const moved = planTeamTransfer(source, target, request)!.moving;
  expect(moved.matchupId).toBeUndefined();
  expect(moved.alternatives?.["1"][0].id).toBe(389);
  expect(moved.alternatives?.["1"][0].buildRef?.entryId).not.toBe(ref.entryId);
  expect(() =>
    planTeamTransfer(source, target, { ...request, role: "config" }),
  ).toThrow("候选");
  expect(() =>
    planTeamTransfer(source, { ...target, layout: "portrait" }, request),
  ).toThrow("候选");
  expect(
    planTeamTransfer(
      source,
      { ...target, entries: [entry] },
      { ...request, entryId: donor.id },
    )!.moving.id,
  ).not.toBe(donor.id);
});
