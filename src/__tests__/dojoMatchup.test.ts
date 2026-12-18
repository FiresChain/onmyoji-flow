import { expect, it } from "vitest";
import { dojoMatchup, editCandidate } from "@/utils/dojoMatchup";
import {
  newDojoEntry,
  createTeamEntryDraft,
  applyTeamEntryDraft,
  teamEntrySourceChanged,
} from "@/utils/teamEntryEdit";

it("同手多号机按选取顺序展示，移除首选后提升新首选且不串配装", () => {
  const entry = newDojoEntry("battle", "队伍");
  const draft = createTeamEntryDraft(entry);
  const fast = { entryId: "config", slot: 1 };
  const slow = { entryId: "config", slot: 2 };
  for (const [index, buildRef] of [fast, slow, slow].entries())
    editCandidate(draft, 4, { index, value: { id: 341, buildRef } });
  const heroes = [
    {
      id: "341",
      name: "鬼王酒吞童子",
      library: "shikigami" as const,
      rarity: "SP",
      avatar: "",
    },
  ];
  const first = dojoMatchup([draft], heroes, []).base[0];
  expect(first.picks[3]).toEqual(["鬼王酒吞童子", "鬼王酒吞童子"]);
  expect(first.buildRefs?.[4]).toEqual(["config:1", "config:2"]);
  const saved = applyTeamEntryDraft(entry, draft);
  const next = createTeamEntryDraft(saved);
  editCandidate(next, 4, { index: 0, value: null });
  expect(next.buildRefs?.[4]).toEqual(slow);
  expect(next.alternatives).toBeUndefined();
  expect(teamEntrySourceChanged(saved, next)).toBe(true);
  expect(saved.alternatives?.[4]).toHaveLength(1);
});
it("阴阳师候选晋升时带走自己的技能，删除最后一个不留空引用", () => {
  const draft = createTeamEntryDraft(newDojoEntry("battle", "队伍"));
  editCandidate(draft, 0, { index: 0, value: { id: 10 } });
  draft.source.formation.members[0].skills = [{ id: 1001, level: 4 }];
  editCandidate(draft, 0, {
    index: 1,
    value: { id: 11, skills: [{ id: 1108, level: 5 }] },
  });
  editCandidate(draft, 0, { index: 0, value: null });
  expect(draft.source.formation.members[0]).toMatchObject({
    id: 11,
    skills: [{ id: 1108, level: 5 }],
  });
  editCandidate(draft, 0, { index: 0, value: null });
  expect(draft.source.formation.members[0]).toMatchObject({
    id: null,
    occupied: false,
    skills: [],
  });
});
it("同组条件与说明同步到每套阵容，仅改展示文字保留原码来源", () => {
  const a = newDojoEntry("battle", "速攻");
  const b = newDojoEntry("battle", "中速");
  const rows = [a, b].map(createTeamEntryDraft);
  const model = dojoMatchup(rows, [], []);
  model.condition = "内战";
  model.operations = ["先标记", "再开大"];
  model.base[1].label = "稳健";
  const result = [a, b].map((entry, i) => applyTeamEntryDraft(entry, rows[i]));
  expect(result.map((r) => [r.title, r.scene, r.operation])).toEqual([
    ["速攻", "内战", "先标记\n再开大"],
    ["稳健", "内战", "先标记\n再开大"],
  ]);
  expect(result[0].source).toBe(a.source);
  expect(b.title).toBe("中速");
});

it("道馆翻牌只编辑手写说明，保留旧配速与码内原文", () => {
  const entry = newDojoEntry("battle", "旧队伍");
  entry.speed = "原有配速";
  const draft = createTeamEntryDraft(entry);
  draft.source.formation.teamDescription = "仅供出图的说明";
  const matchup = dojoMatchup([draft], [], []);
  expect(matchup.operations.join("")).toBe("");
  expect(draft.operation).toBeUndefined();
  matchup.operations = ["操作提示"];
  expect(draft.operation).toBe("操作提示");
  expect(draft.source.formation.teamDescription).toBe("仅供出图的说明");
  expect(draft.speed).toBe("原有配速");
});
