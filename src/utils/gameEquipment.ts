import type { DojoEntry, DojoProject } from "@/types/dojo";
import type {
  GameLineupView,
  GamePick,
  GameTarget,
} from "@/types/gameWorkspace";
import { projectLinkedResult } from "./dojoGraph";
import { sameValue } from "./dojoMerge";
import { formationCatalog, refFromBuildId } from "./formationBuildRef";
import { draftFromBuild } from "./formationText";
import { applyGameEdit } from "./gameEdits";
import { gameConfig } from "./guideGameAdapter";
import {
  guideHeroKey,
  parseGuideDraft,
  type GuideDraft,
} from "./guideLab/draft";
import { blankBuild } from "./guideLab/draftEditor";
import { expandLineupMatchup } from "./guideLab/lineupEditor";
import {
  applyTeamEntryDraft,
  createTeamEntryDraft,
  entryConfigEnabled,
  setTeamBuildRef,
  teamEntryDraftChanged,
  teamEntryDraftError,
  type TeamEntryDraft,
} from "./teamEntryEdit";

type DraftBuild = GuideDraft["builds"][number];
type DraftMaster = GuideDraft["onmyoji"][number];
export type BuildSource =
  | { kind: "text"; id: string; build: DraftBuild }
  | { kind: "code"; entry: DojoEntry; slot: number };

type ResolvedPick = {
  target: GameTarget;
  configKey?: string;
  summary: string;
};
const pickKey = ({ entryId, lineupId, slot, candidate }: GameTarget) =>
  JSON.stringify([entryId, lineupId, slot, candidate ?? 0]);

function linkedPicks(project: DojoProject) {
  const rows = new Map<string, ResolvedPick>();
  if (project.layout !== "dojo") return rows;
  for (const group of projectLinkedResult(project).battles) {
    const entryId = group.entryId;
    if (!entryId) continue;
    for (const [index, primary] of group.members.entries()) {
      const slot = group.memberSlots?.[index];
      if (slot === undefined || slot === 0) continue;
      const picks = [primary, ...(group.alternatives?.[slot] ?? [])];
      for (const [candidate, member] of picks.entries()) {
        const target = {
          entryId,
          lineupId: group.partId ?? entryId,
          slot,
          candidate,
        };
        rows.set(pickKey(target), {
          target,
          configKey: member.configKey,
          summary: [member.sets, member.twoPiece, member.speed]
            .filter(Boolean)
            .join(" · "),
        });
      }
    }
  }
  return rows;
}

function sourceFor(
  project: DojoProject,
  key: string | undefined,
): BuildSource | undefined {
  if (!key) return;
  if (key.startsWith("text:")) {
    const id = key.slice(5);
    const guide = project.guide;
    const build = guide?.draft.builds[guide.keys.builds.indexOf(id)];
    if (build) return { kind: "text", id, build };
  } else {
    const ref = refFromBuildId(key);
    const entry = project.entries.find(({ id }) => id === ref?.entryId);
    if (
      entry?.role === "config" &&
      ref &&
      entryConfigEnabled(entry.source as TeamEntryDraft["source"], ref.slot)
    )
      return { kind: "code", entry, slot: ref.slot };
  }
}

export function sourceTarget(source: BuildSource): GameTarget {
  return source.kind === "text"
    ? { entryId: source.id, slot: 1, candidate: 0, field: "build" }
    : {
        entryId: source.entry.id,
        lineupId: source.entry.id,
        slot: source.slot,
        candidate: 0,
        field: "build",
      };
}

export function referenceKey(source: BuildSource) {
  return source.kind === "text"
    ? (source.build.buildId ?? source.id)
    : source.entry.id + ":" + source.slot;
}

export function textEquipmentCopy(
  name: string,
  source: BuildSource | undefined,
): DraftBuild {
  if (source?.kind === "text") return { ...source.build, hero: name };
  if (source?.kind === "code") {
    const build = gameConfig(source.entry).members.find(
      ({ slot }) => slot === source.slot,
    )?.build;
    if (build) return draftFromBuild(build, name, build.id, formationCatalog());
  }
  return { ...blankBuild(), hero: name };
}

interface EquipmentView {
  scope: GameTarget & { slot: number; candidate: number };
  pick: GamePick;
  master?: DraftMaster;
  masterId?: string;
  masterUses?: number;
  source?: BuildSource;
  code?: { entry: DojoEntry; draft: TeamEntryDraft };
  ownBuild?: boolean;
  localText?: boolean;
  summary?: string;
  buildCount: number;
}

export function getGameEquipment(
  project: DojoProject,
  target: GameTarget,
  view: GameLineupView,
): EquipmentView | undefined {
  const guide = project.guide;
  const buildIndex = guide?.keys.builds.indexOf(target.entryId) ?? -1;
  const masterIndex = guide?.keys.onmyoji.indexOf(target.entryId) ?? -1;
  const entry = project.entries.find(
    ({ id }) => id === (target.lineupId ?? target.entryId),
  );
  const slot =
    target.slot ?? (buildIndex >= 0 ? 1 : masterIndex >= 0 ? 0 : undefined);
  const candidate = target.candidate ?? 0;
  const pick = slot === undefined ? undefined : view.hands[slot]?.[candidate];
  if (slot === undefined || !pick) return;
  const lineupId = target.lineupId ?? entry?.id ?? view.lines[0]?.id;
  const scope = {
    ...target,
    entryId: entry?.id ?? target.entryId,
    lineupId,
    slot,
    candidate,
  };
  const linked = linkedPicks(project);
  const current = linked.get(pickKey(scope));
  const ownDraft = entry && createTeamEntryDraft(entry);
  const ownBuild =
    !!ownDraft &&
    slot > 0 &&
    candidate === 0 &&
    entryConfigEnabled(ownDraft.source, slot);
  if (slot === 0) {
    const isCode = !!entry && !!ownDraft;
    const matchingMaster =
      masterIndex >= 0
        ? masterIndex
        : (guide?.draft.onmyoji.findIndex(
            ({ name }) => guideHeroKey(name) === guideHeroKey(pick.name),
          ) ?? -1);
    const masterId = guide?.keys.onmyoji[matchingMaster];
    const master = guide?.draft.onmyoji[matchingMaster];
    return {
      scope,
      pick,
      master,
      masterId,
      masterUses:
        guide?.draft.matchups.reduce((count, matchup) => {
          const { base } = matchup.changes.length
            ? expandLineupMatchup(matchup)
            : matchup;
          return (
            count +
            base.filter(({ onmyoji }) =>
              onmyoji.some(
                (name) => guideHeroKey(name) === guideHeroKey(pick.name),
              ),
            ).length
          );
        }, 0) ?? 0,
      code: isCode ? { entry, draft: ownDraft } : undefined,
      summary: isCode
        ? pick.summary
        : master?.skills.join(" / ") || pick.summary,
      buildCount: 0,
    };
  }

  const pickedRef = refFromBuildId(pick.buildKey);
  const pickedText = pickedRef?.entryId.startsWith("text-")
    ? (guide?.draft.builds.findIndex(
        (row, i) => (row.buildId ?? guide.keys.builds[i]) === pick.buildKey,
      ) ?? -1)
    : -1;
  const effectiveKey =
    buildIndex >= 0
      ? "text:" + guide!.keys.builds[buildIndex]
      : current
        ? current.configKey
        : pickedText >= 0
          ? "text:" + guide!.keys.builds[pickedText]
          : pick.buildKey;
  const codeConfig =
    project.layout === "dojo" && entry?.role === "config" && candidate === 0;
  const source = codeConfig
    ? { kind: "code" as const, entry, slot }
    : project.layout === "dojo"
      ? sourceFor(project, effectiveKey)
      : undefined;
  const sourceKey =
    source?.kind === "code" ? referenceKey(source) : effectiveKey;
  return {
    scope,
    pick,
    source,
    buildCount: source
      ? Array.from(linked.values()).filter(
          ({ configKey }) => configKey === sourceKey,
        ).length
      : 0,
    code:
      entry &&
      ownDraft &&
      candidate === 0 &&
      (entry.role !== "config" || project.layout !== "dojo")
        ? { entry, draft: ownDraft }
        : undefined,
    ownBuild,
    localText: view.kind === "text" && lineupId !== undefined && buildIndex < 0,
    summary: current?.summary || pick.summary,
  };
}

function updateGuide(
  project: DojoProject,
  draft: GuideDraft,
  keys = project.guide?.keys,
) {
  if (!project.guide || !keys) throw Error("找不到文字攻略。");
  parseGuideDraft(draft, {
    projectRefs: true,
    expandedLineups: true,
    preserveMasterRows: true,
  });
  return { ...project, guide: { ...project.guide, draft, keys } };
}

export function updateSharedBuild(
  project: DojoProject,
  id: string,
  value: DraftBuild,
) {
  const guide = project.guide;
  const index = guide?.keys.builds.indexOf(id) ?? -1;
  if (!guide || index < 0) throw Error("该配置已经移除。");
  const builds = [...guide.draft.builds];
  const { hero, buildId } = builds[index];
  builds[index] = { ...value, hero, buildId };
  if (sameValue(builds[index], guide.draft.builds[index])) return project;
  return updateGuide(project, { ...guide.draft, builds });
}

export function updateSharedMaster(
  project: DojoProject,
  id: string | undefined,
  value: DraftMaster,
) {
  const guide = project.guide;
  if (!guide) throw Error("找不到文字攻略。");
  const index = id ? guide.keys.onmyoji.indexOf(id) : -1;
  if (id && index < 0) throw Error("该技能已经移除。");
  const onmyoji = [...guide.draft.onmyoji];
  if (
    index < 0 &&
    onmyoji.some(({ name }) => guideHeroKey(name) === guideHeroKey(value.name))
  )
    throw Error("该阴阳师已有技能配置。");
  if (index < 0) onmyoji.push(value);
  else onmyoji[index] = { ...value, name: onmyoji[index].name };
  if (sameValue(onmyoji, guide.draft.onmyoji)) return project;
  return updateGuide(
    project,
    { ...guide.draft, onmyoji },
    {
      ...guide.keys,
      onmyoji: id
        ? guide.keys.onmyoji
        : [...guide.keys.onmyoji, crypto.randomUUID()],
    },
  );
}

export function updateCodeEquipment(
  project: DojoProject,
  entry: DojoEntry,
  slot: number,
  draft: TeamEntryDraft,
) {
  if (!project.entries.includes(entry)) throw Error("该阵容已经变化。");
  const error = teamEntryDraftError(entry, draft);
  if (error) throw Error(error);
  if (!teamEntryDraftChanged(entry, draft)) return project;
  const local = { ...draft };
  if (slot > 0 && entryConfigEnabled(local.source, slot))
    setTeamBuildRef(local, slot);
  const updated = applyTeamEntryDraft(entry, local);
  return {
    ...project,
    entries: project.entries.map((row) => (row === entry ? updated : row)),
  };
}

function pin(previous: DojoProject, next: DojoProject, row: ResolvedPick) {
  const source = sourceFor(previous, row.configKey);
  if (!source)
    throw Error("另存会改变其他候选的自动配装，请先为它们关联已有配置。");
  const key = referenceKey(source);
  const entry = next.entries.find(({ id }) => id === row.target.entryId);
  if (!entry) {
    const { entryId, lineupId, slot, candidate } = row.target;
    const guide = next.guide;
    const index =
      guide?.keys.matchups.findIndex(({ id }) => id === entryId) ?? -1;
    const keys = guide?.keys.matchups[index];
    const original = guide?.draft.matchups[index];
    if (!keys || !original || !slot) throw Error("找不到原先的候选。");
    const ids = [...keys.base];
    const { base } = original.changes.length
      ? expandLineupMatchup(original, (_, i) => ids.push(keys.changes[i]))
      : original;
    const name =
      base[ids.indexOf(lineupId!)]?.picks[slot - 1]?.[candidate ?? 0];
    if (!name) throw Error("找不到原先的候选。");
    return applyGameEdit(next, row.target, {
      type: "replace",
      name,
      buildKey: key,
    }).project;
  }
  const ref = refFromBuildId(key);
  const draft = createTeamEntryDraft(entry);
  const { slot, candidate } = row.target;
  if (!ref || !slot) throw Error("其他候选的配装来源已失效。");
  if (candidate) {
    const pick = draft.alternatives?.[slot]?.[candidate - 1];
    if (!pick) throw Error("其他候选已经变化。");
    pick.buildRef = ref;
  } else setTeamBuildRef(draft, slot, ref);
  // Pinning preserves the resolved equipment. It must not mark an otherwise
  // untouched code as edited or normalize its source through a form submission.
  const updated = candidate
    ? { ...entry, alternatives: draft.alternatives }
    : { ...entry, buildRefs: draft.buildRefs };
  return {
    ...next,
    entries: next.entries.map((row) => (row === entry ? updated : row)),
  };
}

export function saveLocalTextBuild(
  project: DojoProject,
  target: GameTarget,
  name: string,
  value: DraftBuild,
) {
  const guide = project.guide;
  if (!guide || !target.slot || !target.lineupId)
    throw Error("找不到要修改的候选配装。");
  const previous = linkedPicks(project);
  const selected = pickKey(target);
  if (!previous.has(selected)) throw Error("候选已经变化，请重新选中。");
  const id = crypto.randomUUID();
  const draft = {
    ...guide.draft,
    builds: [...guide.draft.builds, { ...value, hero: name, buildId: id }],
  };
  const proposal = updateGuide(project, draft, {
    ...guide.keys,
    builds: [...guide.keys.builds, id],
  });
  let next = applyGameEdit(proposal, target, {
    type: "replace",
    name,
    buildKey: id,
  }).project;
  const initial = linkedPicks(next);
  for (const [key, row] of previous) {
    if (key !== selected && row.configKey !== initial.get(key)?.configKey)
      next = pin(project, next, row);
  }
  const final = linkedPicks(next);
  if (
    final.get(selected)?.configKey !== "text:" + id ||
    [...previous].some(
      ([key, row]) =>
        key !== selected &&
        (row.configKey !== final.get(key)?.configKey ||
          row.summary !== final.get(key)?.summary),
    )
  )
    throw Error("无法在保留其他候选配装的情况下另存。");
  return next;
}
