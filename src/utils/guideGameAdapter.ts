import type { DojoEntry } from "@/types/dojo";
import type { FormationBuild } from "@/types/formationBuild";
import type {
  GuideCandidate,
  GuideConfigGroup,
  GuideConfigMember,
  GuideLineup,
  GuideMatchupRecord,
} from "@/types/guideDocument";
import { displaySource, dojoEntry } from "./dojoProject";
import { buildIdFromRef, refFromBuildId } from "./formationBuildRef";
import {
  linkedEntryIdPattern,
  MAX_DOJO_ALTERNATIVES,
  readDojoAlternatives,
  readTeamBuildRef,
} from "./linkedTeams";
import {
  fullSuitId,
  teamEntrySuitGroups,
  type TeamEntrySource,
} from "./teamEntryEdit";

type Member = TeamEntrySource["formation"]["members"][number];
type Entity = NonNullable<TeamEntrySource["entities"]>[number];
type Target = NonNullable<TeamEntrySource["editableTargets"]>[number];
type SlotEntity = Omit<Entity, "shikigamiId"> & { shikigamiId?: number | null };
type SlotTarget = Omit<Target, "shikigamiId"> & { shikigamiId?: number };
type MatchupText = Pick<GuideMatchupRecord, "condition" | "operations">;

export interface GuideGameDetails {
  slotCount: number;
  formationVersion?: number;
  teamName?: string | null;
  description?: string;
  filename?: string;
  scene?: string | null;
  speed?: string;
  operation?: string | null;
  matchupId?: string;
  edited?: true;
  explicitOnly?: true;
  qrModules?: number;
  fingerprint?: string;
  onmyoji?: GuideCandidate[];
  emptySlots?: Record<
    string,
    Partial<
      Pick<Member, "id" | "skills" | "yuhunSetGroups" | "twoPieceEffectIds">
    > &
      Pick<GuideCandidate, "buildId">
  >;
  entities?: SlotEntity[];
  targets?: SlotTarget[];
  /** Slots whose build carries a target. Zero consumes the next standalone target. */
  targetOrder?: number[];
}

const isId = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0;
const invalid = (): never => {
  throw new Error("攻略阵容槽位或配装数据无效");
};

function inheritOperation(matchup?: MatchupText) {
  if (matchup?.operations.length) return matchup.operations.join("\n");
}

function gameDetails(
  entry: DojoEntry,
  source: TeamEntrySource,
  matchup?: MatchupText,
): GuideGameDetails {
  const { slotCount, teamName, formation, entities } = source;
  const { filename, scene, speed, operation, matchupId, edited } = entry;
  const emptySlots: GuideGameDetails["emptySlots"] = {};
  for (const member of formation.members) {
    if (member.occupied) continue;
    const { id, skills, yuhunSetGroups, twoPieceEffectIds } = member;
    const buildId = buildIdFromRef(
      readTeamBuildRef(entry.buildRefs?.[member.index]),
    );
    // The normal empty slot can be reconstructed from its index.
    if (
      buildId ||
      id !== null ||
      skills?.length !== 0 ||
      yuhunSetGroups?.length !== 0 ||
      twoPieceEffectIds?.length !== 0
    ) {
      emptySlots[member.index] = {
        id,
        skills,
        yuhunSetGroups,
        twoPieceEffectIds,
        buildId,
      };
    }
  }
  return {
    slotCount,
    formationVersion: formation.version,
    teamName,
    description: formation.teamDescription,
    filename,
    ...(scene !== (matchup?.condition || undefined)
      ? { scene: scene ?? null }
      : {}),
    speed,
    ...(operation !== inheritOperation(matchup)
      ? { operation: operation ?? null }
      : {}),
    matchupId,
    edited,
    ...(entry.explicitOnly && { explicitOnly: true as const }),
    qrModules: entry.qrModules,
    fingerprint: entry.fingerprint,
    ...(Object.keys(emptySlots).length ? { emptySlots } : {}),
    ...(Array.isArray(entities)
      ? {
          entities: entities.map(
            ({ index, kind, occupied, shikigamiId, yuhunConfigEnabled }) => ({
              index,
              kind,
              occupied,
              yuhunConfigEnabled,
              ...(shikigamiId !== source.formation.members[index]?.id ||
              index === 0
                ? { shikigamiId }
                : {}),
            }),
          ),
        }
      : {}),
  };
}

function formationCandidates(entry: DojoEntry, source: TeamEntrySource) {
  const alternatives = readDojoAlternatives(
    entry.alternatives,
    source,
    entry.buildRefs,
  );
  return source.formation.members.map((member): GuideCandidate[] => {
    const { index, occupied, id, skills, yuhunSetGroups, twoPieceEffectIds } =
      member;
    if (!occupied || !isId(id)) return [];
    const buildId = index
      ? buildIdFromRef(readTeamBuildRef(entry.buildRefs?.[index]))
      : undefined;
    return [
      {
        id,
        skills,
        yuhunSetGroups,
        twoPieceEffectIds,
        ...(buildId ? { buildId } : {}),
      },
      ...(alternatives?.[index] ?? []).map(({ buildRef, ...pick }) => {
        const buildId = buildIdFromRef(buildRef);
        return { ...pick, ...(buildId ? { buildId } : {}) };
      }),
    ];
  });
}

function slotTarget(input: Target, source: TeamEntrySource): SlotTarget {
  const { shikigamiId, ...target } = input;
  return {
    ...target,
    ...(shikigamiId !== source.formation.members[target.entityIndex]?.id
      ? { shikigamiId }
      : {}),
  };
}

function targetBuild(
  input: Target,
  source: TeamEntrySource,
  entryId: string,
): FormationBuild {
  const { entityIndex, ranges, ...target } = input;
  const suitChoices = teamEntrySuitGroups(source, entityIndex)
    .filter(({ ids }) => ids.length > 1)
    .map(({ count, ids }) => ({
      count,
      suits: ids.map((suitId) => ({ suitId })),
    }));
  return {
    ...target,
    id: `${entryId}:${entityIndex}`,
    ...(suitChoices.length ? { suitChoices } : {}),
    ...(ranges !== undefined
      ? {
          ranges: ranges.map(({ min, max, ...range }) => ({
            ...range,
            ...(min !== "" ? { min } : {}),
            ...(max !== "" ? { max } : {}),
          })),
        }
      : {}),
  };
}

function attachTargets(
  entryId: string,
  source: TeamEntrySource,
  slots: GuideCandidate[][],
  game: GuideGameDetails,
) {
  if (!Array.isArray(source.editableTargets)) return;
  const standalone: SlotTarget[] = [];
  const order = source.editableTargets.map((target, _, all) => {
    const { entityIndex: slot, shikigamiId } = target;
    const primary = slots[slot]?.[0];
    if (
      slot > 0 &&
      primary &&
      primary.id === shikigamiId &&
      all.filter((t) => t.entityIndex === slot && t.shikigamiId === shikigamiId)
        .length === 1
    ) {
      primary.build = targetBuild(target, source, entryId);
      return slot;
    }
    standalone.push(slotTarget(target, source));
    return 0;
  });
  game.targets = standalone;
  if (order.some(Boolean)) game.targetOrder = order;
}

export function gameLineup(
  entry: DojoEntry,
  matchup?: MatchupText,
): GuideLineup {
  const source = displaySource(entry.source, false) as TeamEntrySource;
  const candidates = formationCandidates(entry, source);
  const [onmyoji, ...picks] = candidates;
  const game = gameDetails(entry, source, matchup);
  attachTargets(entry.id, source, candidates, game);
  return { id: entry.id, label: entry.title, picks, onmyoji, game };
}

export function gameConfig(entry: DojoEntry): GuideConfigGroup {
  const source = displaySource(entry.source, false) as TeamEntrySource;
  const candidates = formationCandidates(entry, source);
  const [onmyoji, ...slots] = candidates;
  const game = { ...gameDetails(entry, source), onmyoji };
  attachTargets(entry.id, source, candidates, game);
  const members = slots.flatMap(
    ([primary, ...alternatives], index): GuideConfigMember[] => {
      if (!primary) return [];
      const slot = index + 1;
      return [
        {
          ...primary,
          key: entry.id + ":" + slot,
          slot,
          ...(alternatives.length ? { alternatives } : {}),
        },
      ];
    },
  );
  return { id: entry.id, title: entry.title, members, game };
}

function readBuildRef(value: Pick<GuideCandidate, "buildId">) {
  if (value.buildId !== undefined)
    return refFromBuildId(value.buildId) ?? invalid();
  if ("buildRef" in value && value.buildRef !== undefined)
    return readTeamBuildRef(value.buildRef) ?? invalid();
}

function readPicks(input: GuideCandidate[], slot: number) {
  if (!Array.isArray(input) || input.length > MAX_DOJO_ALTERNATIVES + 1)
    return invalid();
  return input.map((pick) => {
    const id = pick?.id;
    if (!isId(id)) return invalid();
    const buildRef = slot ? readBuildRef(pick) : undefined;
    if (
      (pick.skills !== undefined &&
        (!Array.isArray(pick.skills) ||
          pick.skills.some(
            (skill) => !isId(skill?.id) || !Number.isFinite(skill?.level),
          ))) ||
      (pick.yuhunSetGroups !== undefined &&
        (!Array.isArray(pick.yuhunSetGroups) ||
          pick.yuhunSetGroups.some(
            (group) => !Array.isArray(group) || !group.every(isId),
          ))) ||
      (pick.twoPieceEffectIds !== undefined &&
        (!Array.isArray(pick.twoPieceEffectIds) ||
          pick.twoPieceEffectIds.some(
            (effect) => !Number.isSafeInteger(effect) || effect < 0,
          )))
    )
      return invalid();
    return { ...pick, id, buildRef };
  });
}

function readConfig(group: GuideConfigGroup, game: GuideGameDetails) {
  if (!Array.isArray(group.members)) return invalid();
  const all = Array.from(
    { length: game.slotCount },
    (): GuideCandidate[] => [],
  );
  all[0] = game.onmyoji ?? [];
  for (const member of group.members) {
    const slot = member?.slot;
    if (
      !Number.isInteger(slot) ||
      slot < 1 ||
      slot >= game.slotCount ||
      all[slot].length
    )
      return invalid();
    all[slot] = [member, ...(member.alternatives ?? [])];
  }
  return all;
}

function readBuildTarget(pick: GuideCandidate, entryId: string, slot: number) {
  const { build } = pick;
  if (build === undefined) return;
  if (!build || typeof build !== "object" || Array.isArray(build))
    return invalid();

  // The version 2 configuration record embedded the entire decoded target.
  if ("target" in build) {
    const target = build.target as Target | undefined;
    if (target?.entityIndex !== slot || target.shikigamiId !== pick.id)
      return invalid();
    return target;
  }

  const { id, shikigamiId, ranges, suitChoices, notes, wording, ...target } =
    build;
  if (id !== `${entryId}:${slot}` || shikigamiId !== pick.id) return invalid();
  if (ranges !== undefined && !Array.isArray(ranges)) return invalid();
  return {
    ...target,
    entityIndex: slot,
    shikigamiId,
    ...(ranges !== undefined
      ? {
          ranges: ranges.map(({ min, max, ...range }) => ({
            ...range,
            min: min === undefined ? "" : min,
            max: max === undefined ? "" : max,
          })),
        }
      : {}),
  } as Target;
}

function restoreSuitChoices(
  source: TeamEntrySource,
  slot: number,
  choices: NonNullable<FormationBuild["suitChoices"]>,
) {
  if (!Array.isArray(choices)) return invalid();
  const member = source.formation.members[slot];
  const native = teamEntrySuitGroups(source, slot);
  const unused = new Set(native.keys());
  const changed: { count: 2 | 4; ids: number[] }[] = [];
  for (const choice of choices) {
    const { count, suits } = choice ?? {};
    if (
      (count !== 2 && count !== 4) ||
      !Array.isArray(suits) ||
      !suits.length ||
      suits.some((suit) => !isId(suit?.suitId))
    )
      return invalid();
    const ids = suits.map(({ suitId }) => fullSuitId(suitId));
    const exact = Array.from(unused).find((index) => {
      const group = native[index];
      return (
        group.count === count &&
        group.ids.length === ids.length &&
        group.ids.every((id, i) => id === ids[i])
      );
    });
    if (exact === undefined) changed.push({ count, ids });
    else unused.delete(exact);
  }
  if (!changed.length) return;

  const groups = [...member.yuhunSetGroups];
  for (const { count, ids } of changed) {
    const matches = Array.from(unused).filter(
      (index) => native[index].count === count,
    );
    const overlapping = matches.filter((index) =>
      native[index].ids.some((id) => ids.includes(id)),
    );
    const candidates = overlapping.length ? overlapping : matches;
    if (candidates.length !== 1) return invalid();
    const [index] = candidates;
    unused.delete(index);
    const original = new Map(groups[index].map((id) => [fullSuitId(id), id]));
    groups[index] = ids.map((id) => original.get(id) ?? id);
  }
  member.yuhunSetGroups = groups;
}

function orderedTargets(
  game: GuideGameDetails,
  buildTargets: ReadonlyMap<number, Target>,
) {
  if (game.targets !== undefined && !Array.isArray(game.targets))
    return invalid();
  if (!game.targetOrder) {
    if (!game.targets && !buildTargets.size) return;
    return [...buildTargets.values(), ...(game.targets ?? [])];
  }
  if (!Array.isArray(game.targetOrder)) return invalid();
  let offset = 0;
  const seen = new Set<number>();
  const targets = game.targetOrder.map((slot) => {
    const target =
      slot === 0 ? game.targets?.[offset++] : buildTargets.get(slot);
    if (!target || (slot !== 0 && seen.has(slot))) return invalid();
    if (slot !== 0) seen.add(slot);
    return target;
  });
  if (offset !== (game.targets?.length ?? 0) || seen.size !== buildTargets.size)
    return invalid();
  return targets;
}

function readTarget(
  target: SlotTarget,
  members: { id?: number | null }[],
): Target {
  const slot = target?.entityIndex;
  const shikigamiId = target?.shikigamiId ?? members[slot]?.id;
  if (
    !Number.isInteger(slot) ||
    slot <= 0 ||
    slot >= members.length ||
    !isId(shikigamiId) ||
    (target.yuhunConfigEnabled != null &&
      typeof target.yuhunConfigEnabled !== "boolean") ||
    (target.metricId != null && !Number.isFinite(target.metricId)) ||
    (target.targetScore != null && !Number.isFinite(target.targetScore))
  )
    return invalid();
  if (
    (target.ranges !== undefined &&
      (!Array.isArray(target.ranges) ||
        target.ranges.some(
          (range) => !range || typeof range.stat !== "string",
        ))) ||
    (target.suitRequirements !== undefined &&
      (!Array.isArray(target.suitRequirements) ||
        target.suitRequirements.some(
          (requirement) =>
            !requirement ||
            (requirement.name !== undefined &&
              typeof requirement.name !== "string"),
        )))
  )
    return invalid();
  return { ...target, shikigamiId };
}

export function gameEntry(
  row: GuideLineup | GuideConfigGroup,
  matchup?: GuideMatchupRecord,
): DojoEntry {
  const { game } = row;
  if (
    !game ||
    (game.slotCount !== 6 && game.slotCount !== 7) ||
    typeof row.id !== "string" ||
    !linkedEntryIdPattern.test(row.id)
  )
    return invalid();

  const lineup = "picks" in row;
  const all = lineup ? [row.onmyoji, ...row.picks] : readConfig(row, game);
  if (all.length !== game.slotCount) return invalid();

  const buildRefs: NonNullable<DojoEntry["buildRefs"]> = {};
  const alternatives: NonNullable<DojoEntry["alternatives"]> = {};
  const buildTargets = new Map<number, Target>();
  const suitChoices = new Map<
    number,
    NonNullable<FormationBuild["suitChoices"]>
  >();
  const members = all.map((input, index) => {
    const [primary, ...extra] = readPicks(input, index);
    const empty = game.emptySlots?.[index];
    const data = primary ??
      empty ?? {
        id: null,
        skills: [],
        yuhunSetGroups: [],
        twoPieceEffectIds: [],
      };
    if (index && primary) {
      const target = readBuildTarget(primary, row.id, index);
      if (target) buildTargets.set(index, target);
      if (primary.build?.suitChoices !== undefined)
        suitChoices.set(index, primary.build.suitChoices);
    }
    const buildRef = primary
      ? primary.buildRef
      : index && empty
        ? readBuildRef(empty)
        : undefined;
    if (buildRef) buildRefs[index] = buildRef;
    if (extra.length)
      alternatives[index] = extra.map(({ id, buildRef, skills }) => ({
        id,
        ...(buildRef ? { buildRef } : {}),
        ...(skills ? { skills } : {}),
      }));
    return {
      index,
      kind: index === 0 ? "onmyoji" : "shikigami",
      occupied: Boolean(primary),
      id: data.id,
      skills: data.skills,
      yuhunSetGroups: data.yuhunSetGroups,
      twoPieceEffectIds: data.twoPieceEffectIds,
    };
  });
  const targets = orderedTargets(game, buildTargets);
  const source = {
    slotCount: game.slotCount,
    teamName: game.teamName,
    formation: {
      version: game.formationVersion ?? 1,
      teamDescription: game.description,
      members,
    },
    entities: game.entities?.map((entity) => ({
      ...entity,
      shikigamiId:
        entity.shikigamiId === undefined
          ? (members[entity.index]?.id ?? null)
          : entity.shikigamiId,
    })),
    editableTargets: targets?.map((target) => readTarget(target, members)),
  };
  for (const [slot, choices] of suitChoices)
    restoreSuitChoices(source as TeamEntrySource, slot, choices);
  const entry = dojoEntry({
    source,
    role: lineup ? "battle" : "config",
    title: lineup ? row.label : row.title,
    filename: game.filename,
    scene:
      (game.scene === undefined ? matchup?.condition : game.scene) ?? undefined,
    speed: game.speed,
    operation:
      (game.operation === undefined
        ? inheritOperation(matchup)
        : game.operation) ?? undefined,
    matchupId:
      game.matchupId ?? (matchup?.id !== row.id ? matchup?.id : undefined),
    buildRefs,
    alternatives,
  });
  return {
    ...entry,
    id: row.id,
    ...(!lineup && game.explicitOnly === true
      ? { explicitOnly: true as const }
      : {}),
    ...(game.edited === true ? { edited: true } : {}),
    ...(typeof game.qrModules === "number" &&
    game.qrModules >= 29 &&
    game.qrModules <= 185 &&
    game.qrModules % 4 === 1
      ? { qrModules: game.qrModules }
      : {}),
    ...(typeof game.fingerprint === "string" &&
    /^[a-f0-9]{64}$/.test(game.fingerprint)
      ? { fingerprint: game.fingerprint }
      : {}),
  };
}
