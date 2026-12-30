import type { DojoEntry } from "@/types/dojo";
import { readDojoAlternatives, type TeamBuildRef } from "./linkedTeams";
import { effectLabel, formationEffectChoices } from "./formationDictionary";
import type { DecodedTarget } from "./teamCodeConstraints";
import { cleanTeamText } from "./teamCodeProjection";

type TeamRange = Omit<
  NonNullable<DecodedTarget["ranges"]>[number],
  "min" | "max"
> & {
  min: number | "";
  max: number | "";
};

type TeamTarget = Omit<DecodedTarget, "ranges"> & {
  ranges?: TeamRange[];
};

type TeamMember = {
  index: number;
  kind: "onmyoji" | "shikigami";
  occupied: boolean;
  id: number | null;
  skills: { id: number; level: number }[];
  yuhunSetGroups: number[][];
  twoPieceEffectIds: number[];
};

type TeamEntity = Pick<TeamMember, "index" | "kind" | "occupied"> & {
  shikigamiId: number | null;
  yuhunConfigEnabled: boolean | null;
};

export type TeamEntrySource = Record<string, unknown> & {
  slotCount: number;
  teamName: string | null;
  formation: {
    version: number;
    teamDescription: string;
    members: TeamMember[];
  };
  entities?: TeamEntity[];
  editableTargets?: TeamTarget[];
};

export type TeamEntryDraft = Pick<
  DojoEntry,
  "title" | "scene" | "speed" | "operation" | "buildRefs" | "alternatives"
> & {
  source: TeamEntrySource;
};

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));

export function createTeamEntryDraft(entry: DojoEntry): TeamEntryDraft {
  const source = clone(entry.source as TeamEntrySource);
  // Clean invisible game delimiters in the form only. An untouched QR keeps its source.
  source.formation.teamDescription = cleanTeamText(
    source.formation.teamDescription,
  );
  return {
    source,
    title: entry.title,
    scene: entry.scene,
    speed: entry.speed,
    operation: entry.operation,
    ...(entry.buildRefs ? { buildRefs: clone(entry.buildRefs) } : {}),
    ...(entry.alternatives ? { alternatives: clone(entry.alternatives) } : {}),
  };
}

export function setTeamBuildRef(
  draft: TeamEntryDraft,
  slot: number,
  ref?: TeamBuildRef,
) {
  if (!Number.isInteger(slot) || slot < 1 || slot >= draft.source.slotCount)
    return;
  const refs = { ...draft.buildRefs };
  if (ref) refs[String(slot)] = { ...ref };
  else delete refs[String(slot)];
  draft.buildRefs = Object.keys(refs).length ? refs : undefined;
}

export function entryTarget(source: TeamEntrySource, slot: number) {
  const id = source.formation.members[slot]?.id;
  if (id === null || id === undefined) return;
  return source.editableTargets?.find(
    (target) => target.entityIndex === slot && target.shikigamiId === id,
  );
}

// An enabled but otherwise blank slot is created by the member picker.
export function hasMemberEquipment(source: TeamEntrySource, slot: number) {
  const member = source.formation.members[slot];
  const target = entryTarget(source, slot);
  return !!(
    member.yuhunSetGroups?.some((group) => group.length) ||
    member.twoPieceEffectIds?.length ||
    target?.metricId ||
    target?.targetScore ||
    target?.suitRequirements?.length ||
    target?.ranges?.length ||
    target?.highestStat ||
    Object.values(target?.mainStats ?? {}).some((stats) => stats.length) ||
    Object.values(target?.extraAttributes ?? {}).some(Boolean) ||
    target?.sixStarOnly ||
    target?.maxLevelOnly ||
    target?.excludeOccupied ||
    target?.scope === "unequipped"
  );
}

export function entryConfigEnabled(source: TeamEntrySource, slot: number) {
  const member = source.formation.members[slot];
  const entity = source.entities?.find((item) => item.index === slot);
  return (
    member.kind === "shikigami" &&
    member.occupied &&
    (entity
      ? entity.shikigamiId === member.id && entity.yuhunConfigEnabled === true
      : entryTarget(source, slot)?.yuhunConfigEnabled === true)
  );
}

function writeEntity(
  source: TeamEntrySource,
  slot: number,
  enabled: boolean | null,
) {
  const { index, kind, occupied, id } = source.formation.members[slot];
  source.entities = [
    ...(source.entities ?? []).filter((item) => item.index !== slot),
    {
      index,
      kind,
      occupied,
      shikigamiId: kind === "shikigami" ? id : null,
      yuhunConfigEnabled: enabled,
    },
  ].sort((left, right) => left.index - right.index);
}

export function setTeamEntryConfig(
  source: TeamEntrySource,
  slot: number,
  enabled: boolean,
) {
  const member = source.formation.members[slot];
  if (member.kind !== "shikigami" || !member.occupied || member.id === null)
    return;
  const target = entryTarget(source, slot);
  writeEntity(source, slot, enabled);

  if (target) {
    target.yuhunConfigEnabled = enabled;
  } else if (enabled) {
    source.editableTargets = [
      ...(source.editableTargets ?? []).filter(
        (item) => item.entityIndex !== slot,
      ),
      {
        entityIndex: slot,
        shikigamiId: member.id,
        yuhunConfigEnabled: true,
        metricId: 0,
        targetScore: null,
        highestStat: null,
      },
    ].sort((left, right) => left.entityIndex - right.entityIndex);
  }
}

export function replaceTeamEntryMember(
  source: TeamEntrySource,
  slot: number,
  id: number | null,
  defaultConfig = false,
) {
  const member = source.formation.members[slot];
  if (member.id === id) return;
  if (id !== null && (!Number.isSafeInteger(id) || id <= 0)) return;
  const enabled = member.occupied
    ? entryConfigEnabled(source, slot)
    : defaultConfig;
  source.formation.members[slot] = {
    ...member,
    id,
    occupied: id !== null,
    skills: [],
    yuhunSetGroups: [],
    twoPieceEffectIds: [],
  };
  if (source.editableTargets?.some((target) => target.entityIndex === slot)) {
    source.editableTargets = source.editableTargets.filter(
      (target) => target.entityIndex !== slot,
    );
  }
  if (member.kind === "shikigami" && id !== null) {
    setTeamEntryConfig(source, slot, enabled);
  } else {
    writeEntity(source, slot, null);
  }
}

export const fullSuitId = (id: number) =>
  id > 0 && id < 1000 ? 300000 + id : id;

export type TeamEntrySuitGroup = { ids: number[]; count: 2 | 4 };

export function teamEntrySuitGroups(
  source: TeamEntrySource,
  slot: number,
): TeamEntrySuitGroup[] {
  const target = entryTarget(source, slot);
  return (source.formation.members[slot].yuhunSetGroups ?? []).map(
    (ids, index) => {
      const fullIds = ids.map(fullSuitId);
      const counts = target?.suitRequirements
        ?.filter(
          (requirement) =>
            requirement.suitId !== undefined &&
            fullIds.includes(fullSuitId(requirement.suitId)),
        )
        .map((requirement) => requirement.count);
      const count = new Set(counts).size === 1 ? counts?.[0] : undefined;
      return {
        ids: fullIds,
        count: count === 2 || count === 4 ? count : index === 0 ? 4 : 2,
      };
    },
  );
}

export const TEAM_ENTRY_EFFECTS = formationEffectChoices;

export function setTeamEntrySuits(
  source: TeamEntrySource,
  slot: number,
  groups: TeamEntrySuitGroup[],
  effects: number[],
  suitNames: ReadonlyMap<number, string>,
) {
  const target = entryTarget(source, slot);
  if (!target) return;
  const member = source.formation.members[slot];
  const previousRequirements = target.suitRequirements ?? [];
  const previousSetIds = new Map(
    (member.yuhunSetGroups ?? []).flat().map((id) => [fullSuitId(id), id]),
  );
  const validGroups = groups.filter((group) => group.ids.length);
  member.yuhunSetGroups = validGroups.map(({ ids }) =>
    ids.map((id) => previousSetIds.get(id) ?? id),
  );
  member.twoPieceEffectIds = effects;
  target.suitRequirements = [
    ...validGroups.map(({ ids: [suitId], count }) => ({
      suitId,
      count,
      name:
        suitNames.get(suitId) ??
        previousRequirements.find((item) => item.suitId === suitId)?.name ??
        `御魂#${suitId}`,
    })),
    ...effects.map((effectId) => ({
      effectId,
      count: 2,
      name:
        effectLabel(effectId) ??
        previousRequirements.find((item) => item.effectId === effectId)?.name ??
        `效果#${effectId}`,
    })),
  ];
}

const sourceValue = (source: TeamEntrySource) => ({
  ...source,
  formation: {
    ...source.formation,
    teamDescription: cleanTeamText(source.formation.teamDescription),
  },
});

const alternativesValue = (
  value: Pick<DojoEntry, "alternatives" | "source" | "buildRefs">,
) => readDojoAlternatives(value.alternatives, value.source, value.buildRefs);

export function teamEntrySourceChanged(
  entry: DojoEntry,
  draft: TeamEntryDraft,
) {
  return (
    JSON.stringify(sourceValue(entry.source as TeamEntrySource)) !==
      JSON.stringify(sourceValue(draft.source)) ||
    JSON.stringify(alternativesValue(entry)) !==
      JSON.stringify(alternativesValue(draft))
  );
}

export function teamEntryDraftChanged(entry: DojoEntry, draft: TeamEntryDraft) {
  return (
    draft.title !== entry.title ||
    draft.scene !== entry.scene ||
    draft.speed !== entry.speed ||
    draft.operation !== entry.operation ||
    JSON.stringify(draft.buildRefs ?? {}) !==
      JSON.stringify(entry.buildRefs ?? {}) ||
    teamEntrySourceChanged(entry, draft)
  );
}

export function teamEntryDraftError(entry: DojoEntry, draft: TeamEntryDraft) {
  const nonnegative = (value: number | "") =>
    typeof value === "number" && Number.isFinite(value) && value >= 0;
  const original = entry.source as TeamEntrySource;
  for (const target of draft.source.editableTargets ?? []) {
    const slot = target.entityIndex;
    const previous = entryTarget(original, slot);
    if (JSON.stringify(target.ranges) === JSON.stringify(previous?.ranges))
      continue;
    if (
      target.ranges?.some(
        ({ min, max }) => !nonnegative(min) || !nonnegative(max) || +min > +max,
      )
    )
      return `${slot}号位的属性范围需要填写有效的上下限，且下限不得大于上限。`;
  }
  return "";
}

export function applyTeamEntryDraft(
  entry: DojoEntry,
  draft: TeamEntryDraft,
): DojoEntry {
  const sourceChanged = teamEntrySourceChanged(entry, draft);
  const text: Partial<DojoEntry> = {};
  if (draft.title !== entry.title)
    text.title =
      cleanTeamText(draft.title) ||
      cleanTeamText(draft.source.teamName) ||
      "未命名阵容";
  if (draft.scene !== entry.scene)
    text.scene = cleanTeamText(draft.scene) || undefined;
  if (draft.speed !== entry.speed)
    text.speed = cleanTeamText(draft.speed) || undefined;
  if (draft.operation !== entry.operation)
    text.operation = cleanTeamText(draft.operation);

  const result = {
    ...entry,
    ...text,
    ...(sourceChanged
      ? { source: clone(sourceValue(draft.source)), edited: true }
      : {}),
  } satisfies DojoEntry;
  if (draft.buildRefs) result.buildRefs = clone(draft.buildRefs);
  else delete result.buildRefs;
  const alternatives = alternativesValue(draft);
  if (alternatives) result.alternatives = alternatives;
  else delete result.alternatives;
  return result;
}

// A hand-built dojo lineup has five heroes and no game QR to render or restore.
export function newDojoEntry(
  role: DojoEntry["role"],
  title: string,
): DojoEntry {
  const source: TeamEntrySource = {
    teamName: null,
    slotCount: 6,
    formation: {
      version: 1,
      teamDescription: "",
      members: Array.from({ length: 6 }, (_, index) => ({
        index,
        kind: index === 0 ? "onmyoji" : "shikigami",
        occupied: false,
        id: null,
        skills: [],
        yuhunSetGroups: [],
        twoPieceEffectIds: [],
      })),
    },
    entities: [],
    editableTargets: [],
  };
  return { id: crypto.randomUUID(), role, title, source, edited: true };
}
