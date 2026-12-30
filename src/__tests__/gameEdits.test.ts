import { expect, it, vi } from "vitest";
import { applyGameEdit, getGameLineup } from "@/utils/gameEdits";
import { emptyDojo, emptyRegular } from "@/utils/dojoProject";
import {
  newDojoEntry,
  entryTarget,
  replaceTeamEntryMember,
  type TeamEntrySource,
} from "@/utils/teamEntryEdit";

vi.mock("@/configs/assetCatalog", () => ({
  isAssetCatalogLoaded: () => true,
  getAssetDataSource: (library: string) => {
    const items: Record<string, [string, string][]> = {
      shikigami: [
        ["341", "鬼王酒吞童子"],
        ["389", "须佐之男"],
        ["372", "不见岳"],
      ],
      onmyoji: [
        ["10", "晴明"],
        ["11", "神乐"],
      ],
      yuhun: [
        ["300019", "火灵"],
        ["300057", "油赤子"],
      ],
    };
    return (items[library] ?? []).map(([id, name]) => ({
      id,
      name,
      avatar: id + ".png",
      library,
    }));
  },
}));

const fast = "00000000-0000-4000-8000-000000000001";
function team(role: "battle" | "config", title: string, id: string) {
  const entry = { ...newDojoEntry(role, title), id };
  delete entry.edited;
  const source = entry.source as TeamEntrySource;
  replaceTeamEntryMember(source, 1, 341, true);
  replaceTeamEntryMember(source, 2, 389, true);
  return { ...entry, source };
}

it("常规阵容换人只清理所选成员约束，同一选择不写回来源", () => {
  const entry = team("battle", "常规", "regular");
  entry.source.formation.teamDescription = "码内攻略说明";
  const project = { ...emptyRegular(), entries: [entry] };
  const target = { entryId: entry.id, slot: 1, candidate: 0 };
  expect(
    applyGameEdit(project, target, { type: "replace", name: "鬼吞" }).project,
  ).toBe(project);
  const replaced = applyGameEdit(project, target, {
    type: "replace",
    name: "不见岳",
  });
  const changed = replaced.project.entries[0];
  expect(changed.edited).toBe(true);
  expect(entryTarget(changed.source as TeamEntrySource, 1)?.shikigamiId).toBe(
    372,
  );
  expect(entryTarget(changed.source as TeamEntrySource, 2)).toEqual(
    entryTarget(entry.source, 2),
  );
  expect(getGameLineup(project, target)?.operations).toBe("码内攻略说明");
  const noted = applyGameEdit(project, target, {
    type: "text",
    field: "operations",
    value: "新的码内说明",
  }).project.entries[0];
  expect(noted.edited).toBe(true);
  expect(noted.operation).toBeUndefined();
  expect((noted.source as TeamEntrySource).formation.teamDescription).toBe(
    "新的码内说明",
  );
  expect(entry.source.formation.teamDescription).toBe("码内攻略说明");
});

it("从斗技转来的常规阵容沿用作者说明，清空后不回填码内原文", () => {
  const entry = {
    ...team("battle", "常规", "regular"),
    operation: "先标记对方",
  };
  entry.source.formation.teamDescription = "码内原文";
  const project = { ...emptyRegular(), entries: [entry] };
  const target = { entryId: entry.id, field: "operations" as const };
  expect(getGameLineup(project, target)?.operations).toBe("先标记对方");
  const cleared = applyGameEdit(project, target, {
    type: "text",
    field: "operations",
    value: "",
  }).project;
  expect(getGameLineup(cleared, target)?.operations).toBe("");
  expect(cleared.entries[0].operation).toBe("");
  expect(
    (cleared.entries[0].source as TeamEntrySource).formation.teamDescription,
  ).toBe("码内原文");
});

it("斗技换人保留原码配装，重开后可选回且不改变其他队伍的自动匹配", async () => {
  const { restoreTeamOutput, teamOutputFor, workspaceProject } =
    await import("@/utils/guideDocument");
  const { getGameBuilds } = await import("@/utils/gameEdits");
  const { projectLinkedResult } = await import("@/utils/dojoGraph");
  const first = team("battle", "先手", "first");
  const second = team("battle", "后手", "second");
  replaceTeamEntryMember(second.source, 1, null);
  replaceTeamEntryMember(second.source, 1, 341);
  const original = entryTarget(first.source, 1)!;
  original.metricId = 7;
  original.targetScore = 160;
  const target = { entryId: first.id, slot: 1 };
  const project = { ...emptyDojo(), entries: [first, second] };
  const changed = applyGameEdit(project, target, {
    type: "replace",
    name: "不见岳",
  }).project;
  const reopened = workspaceProject(
    restoreTeamOutput(JSON.parse(JSON.stringify(teamOutputFor(changed)))),
  )!;
  const builds = getGameBuilds(reopened);
  expect(builds).toHaveLength(1);
  expect(builds[0].heroId).toBe(341);
  expect(
    entryTarget(
      reopened.entries.find((e) => e.role === "config")!
        .source as TeamEntrySource,
      1,
    )?.targetScore,
  ).toBe(160);
  const restored = applyGameEdit(reopened, target, {
    type: "replace",
    name: builds[0].name,
    buildKey: builds[0].key,
  }).project;
  const [a, b] = projectLinkedResult(restored).battles;
  expect(a.members[0].configKey).toBe(builds[0].key);
  expect(b.members[0].configKey).toBeUndefined();
  expect(getGameBuilds(restored)).toHaveLength(1);
  expect(entryTarget(first.source, 1)?.targetScore).toBe(160);
});
