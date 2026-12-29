import { expect, it, vi } from "vitest";
import { applyGameEdit, getGameLineup } from "@/utils/gameEdits";
import { emptyRegular } from "@/utils/dojoProject";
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
});
