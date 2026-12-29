import type { DojoEntry, DojoProject } from "@/types/dojo";
import type {
  GuideDocument,
  GuideMatchupRecord,
  TeamOutput,
} from "@/types/guideDocument";
import { restoreDojo, projectFromGuide } from "./dojoProject";
import { gameConfig, gameEntry, gameLineup } from "./guideGameAdapter";
import { textProject, textRecords } from "./guideTextAdapter";
import {
  type GuideProject,
  restoreGuideProject,
} from "./guideLab/guideProject";
import { configBlocks, withGuideOrder } from "./guideOrder";
import { linkedEntryIdPattern } from "./linkedTeams";
import { isPvpTheme } from "@/configs/pvpThemes";
import { DEFAULT_TEAM_TEMPLATE_ID } from "@/configs/teamTemplates";

// Projections are read-only snapshots. Their identity is also used by outstanding
// editor sessions and the ephemeral QR cache, neither of which belongs in JSON.
const projections = new WeakMap<GuideDocument, DojoProject>();

// Pre-unification guide_* drawings rendered conditional lineups as note boxes.
// Preserve only the old notes needed to compare handwritten changes until first sync.
const oldDrawings = new WeakMap<GuideProject, GuideProject>();
export function guideMergeBaseline(guide: GuideProject) {
  return oldDrawings.get(guide) ?? guide;
}

function rememberOldDrawing(output: TeamOutput, original?: GuideProject) {
  if (output.version !== 3 || !output.importInfo || !original) return;
  const notes = original.draft.matchups.flatMap(
    ({ base, changes, operations }, index) => {
      const { id, changes: keys } = original.keys.matchups[index];
      return changes.length
        ? [{ id, count: base.length, changes, operations, keys }]
        : [];
    },
  );
  if (!notes.length) return;
  output.importInfo.legacyNotes = notes;
  const guide = workspaceProject(output).guide;
  if (guide) oldDrawings.set(guide, original);
}

function previousDrawing(document: GuideDocument, guide?: GuideProject) {
  const notes = document.importInfo?.legacyNotes;
  if (!guide || !Array.isArray(notes) || !notes.length) return;
  const original = structuredClone(guide);
  for (const note of notes) {
    const index = original.keys.matchups.findIndex(
      (row) => row.id === note?.id,
    );
    const match = original.draft.matchups[index];
    if (
      !match ||
      !Number.isInteger(note.count) ||
      note.count < 0 ||
      note.count > match.base.length
    )
      return;
    match.base.length = note.count;
    original.keys.matchups[index].base.length = note.count;
    match.operations = note.operations;
    match.changes = note.changes;
    original.keys.matchups[index].changes = note.keys;
  }
  return restoreGuideProject(original);
}

function assemble(
  project: DojoProject,
  previous?: GuideDocument,
): GuideDocument {
  const { version, entries, guide, order, layout, ...settings } = project;
  const text = guide && textRecords(guide, previous);
  const matches = new Map(text?.matchups.map((match) => [match.id, match]));
  const builds = new Map(
    text?.configs.flatMap((group) =>
      group.members.map((member) => [member.key, member] as const),
    ),
  );
  const teams = new Map(entries.map((entry) => [entry.id, entry]));
  const matchups: GuideMatchupRecord[] = [];
  const byGroup = new Map<string, GuideMatchupRecord>();
  for (const id of order!.battle) {
    const entry = teams.get(id);
    if (!entry) {
      matchups.push(matches.get(id)!);
      continue;
    }
    const key = entry.matchupId ?? id;
    let matchup = byGroup.get(key);
    if (!matchup) {
      matchup = {
        id: key,
        condition: entry.scene ?? "",
        operations: entry.operation?.split("\n") ?? [],
        lineups: [],
      };
      byGroup.set(key, matchup);
      matchups.push(matchup);
    }
    matchup.lineups.push(gameLineup(entry, matchup));
  }
  const configs = configBlocks(project).map((block) => {
    const entry = teams.get(block[0]);
    if (entry) return gameConfig(entry);
    return {
      id: block[0],
      members: block.map((key, i) => ({ ...builds.get(key)!, slot: i + 1 })),
    };
  });
  return {
    ...settings,
    version: 3,
    layout: "dojo",
    matchups,
    configs,
    onmyoji: text?.onmyoji ?? [],
    unresolved: text?.unresolved ?? [],
    ...(text?.importInfo && { importInfo: text.importInfo }),
  };
}

function projectDocument(
  document: GuideDocument,
  previous?: DojoProject,
): DojoProject {
  if (
    document.layout !== "dojo" ||
    ![
      document.matchups,
      document.configs,
      document.onmyoji,
      document.unresolved,
    ].every(Array.isArray)
  )
    throw Error("攻略结构无效");
  const settings = restoreDojo({
    ...document,
    version: 1,
    entries: [],
    guide: undefined,
  });
  if (!settings) throw Error("攻略设置无效");
  const guide = textProject(document);
  const battle: string[] = [],
    config: string[] = [],
    starts: string[] = [];
  const entries: DojoEntry[] = [];
  const old = new Map(previous?.entries.map((entry) => [entry.id, entry]));
  const addEntry = (row: DojoEntry) => {
    const existing = old.get(row.id);
    entries.push(existing ?? row);
  };
  const ids = new Set<string>();
  for (const match of document.matchups) {
    if (
      typeof match.id !== "string" ||
      !linkedEntryIdPattern.test(match.id) ||
      ids.has(match.id) ||
      !Array.isArray(match.lineups) ||
      typeof match.condition !== "string" ||
      !Array.isArray(match.operations) ||
      match.operations.some((op) => typeof op !== "string")
    )
      throw Error("对局无效");
    ids.add(match.id);
    if (!match.lineups.some((row) => row.game)) {
      battle.push(match.id);
      continue;
    }
    for (const row of match.lineups) {
      if (!row.game) throw Error("阵容来源不完整");
      addEntry(gameEntry(row, match));
      battle.push(row.id);
    }
  }
  const buildIds = new Set<string>();
  for (const group of document.configs) {
    for (const member of group.members) {
      const id = member.build?.id;
      if (!id) continue;
      if (buildIds.has(id)) throw Error("御魂配置标识重复");
      buildIds.add(id);
    }
    if (group.game) {
      addEntry(gameEntry(group));
      config.push(group.id);
    } else {
      starts.push(group.id);
      config.push(...group.members.map((m) => m.key));
    }
  }
  const keys = [
    ...battle,
    ...config,
    ...(guide?.keys.onmyoji ?? []),
    ...(guide?.keys.unresolved ?? []),
  ];
  if (
    new Set(keys).size !== keys.length ||
    keys.some((id) => typeof id !== "string" || !linkedEntryIdPattern.test(id))
  )
    throw Error("攻略条目标识无效");
  return {
    ...settings,
    entries,
    ...(guide && { guide }),
    order: { battle, config, starts },
  };
}

export function workspaceProject(output: TeamOutput): DojoProject;
export function workspaceProject(output?: TeamOutput): DojoProject | undefined;
export function workspaceProject(output?: TeamOutput) {
  if (output?.version !== 3) return output;
  let view = projections.get(output);
  if (!view) {
    view = projectDocument(output);
    projections.set(output, view);
  }
  return view;
}

// An in-place copy edit does not redraw legacy conditional lineups. Keep
// their merge baseline until the next actual regeneration of the drawing.
export function teamOutputForContent(
  project: DojoProject,
  previous: TeamOutput,
) {
  const output = teamOutputFor(project, previous);
  if (previous.version === 3 && previous.importInfo?.legacyNotes?.length)
    rememberOldDrawing(output, previousDrawing(previous, project.guide));
  return output;
}

/** Only one set of ordered records lives in the store and in exported files. */
export function teamOutputFor(
  project: DojoProject,
  previous?: TeamOutput,
): TeamOutput {
  if (project.layout !== "dojo")
    return isPvpTheme(project.theme)
      ? { ...project, theme: DEFAULT_TEAM_TEMPLATE_ID }
      : project;
  const document = assemble(
    withGuideOrder(project),
    previous?.version === 3 ? previous : undefined,
  );
  const view = projectDocument(document, project);
  projections.set(document, view);
  return document;
}

export function restoreTeamOutput(
  raw: unknown,
  legacyGuide?: unknown,
  legacyDrawing = false,
): TeamOutput | undefined {
  try {
    if ([2, 3].includes((raw as GuideDocument)?.version)) {
      // Rebuild from the validated fields; don't retain foreign transport data.
      const document = raw as GuideDocument;
      const project = projectDocument(document);
      const output = teamOutputFor(project, document);
      if (legacyDrawing)
        rememberOldDrawing(output, previousDrawing(document, project.guide));
      return output;
    }
    const saved = restoreDojo(raw);
    if (raw != null && !saved) return;
    if ((raw as DojoProject)?.guide != null && !saved?.guide) return;
    const legacy = !saved?.guide && restoreGuideProject(legacyGuide);
    if (legacyGuide != null && !saved?.guide && !legacy) return;
    const project = legacy
      ? {
          ...projectFromGuide(legacy),
          // A pre-workspace guide has no edition. Keep its original drawing.
          longEdition: undefined,
          ...(saved?.layout === "dojo"
            ? saved
            : { entries: saved?.entries ?? [] }),
          guide: legacy,
        }
      : saved;
    if (!project) return;
    const output = teamOutputFor(project);
    if (legacyDrawing) rememberOldDrawing(output, project.guide);
    return output;
  } catch {
    // Project metadata is optional. A damaged source cannot invalidate the drawing.
    return undefined;
  }
}
