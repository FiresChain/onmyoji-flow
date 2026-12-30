import type {
  GuidePresentation,
  TeamTemplateData,
  TemplateAsset,
  TemplateMemberField,
} from "@/types/teamTemplate";
import { guideHeroId } from "./guideBounds";
import {
  guideAlias,
  guideMemberField,
  memberSpeedLabels,
} from "./guidePhrases";
import { visibleGuideData } from "./guideRules";
import { guideSpeed, speedMembers } from "./guideSpeed";
import { guideMemberNames } from "./guideSummary";
import type { TeamBatchEntry } from "./teamCardLayout";
import type { DecodedTarget } from "./teamCodeConstraints";
import {
  cleanTeamText,
  createTeamCodePortraitResolver,
  resolveTeamCodeFormation,
} from "./teamCodeProjection";

export type LinkedRole = "config" | "battle";

export type TeamBuildRef = { entryId: string; slot: number };
export type DojoAlternative = {
  id: number;
  buildRef?: TeamBuildRef;
  skills?: { id: number; level: number }[];
};
export const MAX_DOJO_ALTERNATIVES = 11;
export const linkedEntryIdPattern = /^[a-zA-Z0-9_-]{1,96}$/;

export interface LinkedEntry extends TeamBatchEntry {
  id?: string;
  role?: LinkedRole;
  /** A retained lineup build must not change other teams' automatic matches. */
  explicitOnly?: true;
  scene?: string;
  operation?: string;
  speed?: string;
  buildRefs?: Record<string, TeamBuildRef>;
  alternatives?: Record<string, DojoAlternative[]>;
  matchupId?: string;
}

export function hasDojoAlternatives(entry: Pick<LinkedEntry, "alternatives">) {
  return Object.values(entry.alternatives ?? {}).some((picks) => picks.length);
}

export interface LinkedResult {
  configs: LinkedGroup[];
  battles: LinkedGroup[];
  skills?: LinkedGroup[];
  unresolved?: LinkedGroup[];
  warnings: string[];
  matched: number;
  total: number;
}

export interface LinkedGroup {
  entryId?: string;
  partId?: string;
  textConfig?: true;
  startsGroup?: true;
  title: string;
  members: LinkedMember[];
  speed: string;
  scene: string;
  operation: string;
  matchupId?: string;
  memberSlots?: number[];
  alternatives?: Record<string, (LinkedMember & { key: string })[]>;
}

export interface LinkedMember {
  asset: TemplateAsset;
  name: string;
  skills: string;
  skillAssets?: TemplateAsset[];
  skillLabels?: string[];
  sets: string;
  /** Canonical labels before a presentation rule applies a suit alias. */
  soulNames?: string;
  suitCounts?: TeamTemplateData["members"][number]["suitCounts"];
  twoPiece: string;
  metric: string;
  mainStats: string;
  requirements: string;
  /** Long guides place the original build requirements and notes on separate rows. */
  buildRequirements?: string;
  buildNotes?: string;
  sourceTitle?: string;
  speed?: string;
  /** In-memory identity of the linked configuration, independent of display order. */
  configKey?: string;
  inlineBuild?: true;
  distinguishBuild?: boolean;
  missingPortrait?: true;
}

type Member = TeamTemplateData["members"][number];
type DecodedSlot = {
  kind: "onmyoji" | "shikigami";
  index: number;
  occupied: boolean;
  id: number | null;
  yuhunSetGroups: number[][];
  twoPieceEffectIds: number[];
};
type DecodedConfig = {
  entities?: {
    index: number;
    kind: "onmyoji" | "shikigami";
    occupied: boolean;
    shikigamiId: number | null;
    yuhunConfigEnabled: boolean | null;
  }[];
  editableTargets?: (DecodedTarget & { shikigamiName?: string })[];
  formation?: { members?: DecodedSlot[] };
};

export function readTeamBuildRef(input: unknown): TeamBuildRef | undefined {
  if (!input || typeof input !== "object" || Array.isArray(input)) return;
  const { entryId, slot } = input as Partial<TeamBuildRef>;
  if (
    typeof entryId === "string" &&
    linkedEntryIdPattern.test(entryId) &&
    typeof slot === "number" &&
    Number.isInteger(slot) &&
    slot >= 1 &&
    slot <= 6
  )
    return { entryId, slot };
}

const alternativeKey = ({ id, buildRef }: DojoAlternative) =>
  buildRef ? `${id}_ref_${buildRef.entryId}_${buildRef.slot}` : `${id}_auto`;

const isPositiveId = (id: unknown): id is number =>
  typeof id === "number" && Number.isSafeInteger(id) && id > 0;

function readAlternativeSkills(value: unknown): DojoAlternative["skills"] {
  if (!Array.isArray(value)) return;
  const skills: NonNullable<DojoAlternative["skills"]> = [];
  const seen = new Set<number>();
  for (const skill of value as unknown[]) {
    if (!skill || typeof skill !== "object" || Array.isArray(skill)) continue;
    const { id, level } = skill as Record<string, unknown>;
    if (
      !isPositiveId(id) ||
      typeof level !== "number" ||
      !Number.isSafeInteger(level) ||
      level < 0 ||
      seen.has(id)
    )
      continue;
    seen.add(id);
    skills.push({ id, level });
  }
  return skills.length ? skills : undefined;
}

export function readDojoAlternatives(
  input: unknown,
  source: LinkedEntry["source"],
  buildRefs?: LinkedEntry["buildRefs"],
) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return;
  const members = (source as DecodedConfig).formation?.members;
  if (!Array.isArray(members)) return;
  const result: Record<string, DojoAlternative[]> = {};
  members.slice(0, 7).forEach((primary, index) => {
    if (!primary?.occupied || !isPositiveId(primary.id)) return;
    const slot = String(index);
    const picks = (input as Record<string, unknown>)[slot];
    if (!Array.isArray(picks)) return;
    const seen = new Set([
      alternativeKey({
        id: primary.id,
        buildRef: index ? buildRefs?.[slot] : undefined,
      }),
    ]);
    const alternatives: DojoAlternative[] = [];
    for (const pick of picks as unknown[]) {
      if (alternatives.length >= MAX_DOJO_ALTERNATIVES) break;
      if (!pick || typeof pick !== "object" || Array.isArray(pick)) continue;
      const {
        id,
        buildRef: rawRef,
        skills: rawSkills,
      } = pick as Record<string, unknown>;
      if (!isPositiveId(id)) continue;
      const buildRef = index ? readTeamBuildRef(rawRef) : undefined;
      if (index && rawRef !== undefined && !buildRef) continue;
      const skills = index ? undefined : readAlternativeSkills(rawSkills);
      const alternative = {
        id,
        ...(buildRef ? { buildRef } : {}),
        ...(skills ? { skills } : {}),
      };
      const key = alternativeKey(alternative);
      if (seen.has(key)) continue;
      seen.add(key);
      alternatives.push(alternative);
    }
    if (alternatives.length) result[slot] = alternatives;
  });
  return Object.keys(result).length ? result : undefined;
}

function configSlots(input: TeamBatchEntry["source"]) {
  const source = input as DecodedConfig;
  const { editableTargets, entities } = source;
  const members = source.formation?.members;
  if (!Array.isArray(members)) return [];
  return members.flatMap((member) => {
    if (
      member?.kind !== "shikigami" ||
      !member.occupied ||
      !Number.isSafeInteger(member.id) ||
      member.id! <= 0
    )
      return [];
    const slot = member.index;
    const matches = Array.isArray(editableTargets)
      ? editableTargets.filter(
          (target) =>
            target?.entityIndex === slot && target.shikigamiId === member.id,
        )
      : [];
    const target = matches.length === 1 ? matches[0] : undefined;
    const slotEntities = Array.isArray(entities)
      ? entities.filter((entity) => entity?.index === slot)
      : [];
    const [entity] = slotEntities;
    const enabled = entity
      ? slotEntities.length === 1 &&
        entity.kind === "shikigami" &&
        entity.occupied &&
        entity.shikigamiId === member.id &&
        entity.yuhunConfigEnabled === true
      : target?.yuhunConfigEnabled === true;
    return [
      {
        member,
        enabled,
        disabled: entity
          ? slotEntities.length === 1 &&
            entity.kind === "shikigami" &&
            entity.occupied &&
            entity.shikigamiId === member.id &&
            entity.yuhunConfigEnabled === false
          : target?.yuhunConfigEnabled === false,
        target:
          enabled && target?.yuhunConfigEnabled === true ? target : undefined,
      },
    ];
  });
}

type ConfigSlot = ReturnType<typeof configSlots>[number];

const defaultRole = (slots: ConfigSlot[]): LinkedRole =>
  slots.length > 0 && slots.every(({ enabled }) => enabled)
    ? "config"
    : "battle";

export function detectLinkedRole(source: TeamBatchEntry["source"]): LinkedRole {
  return defaultRole(configSlots(source));
}

export function hasLinkedBuild(source: TeamBatchEntry["source"]): boolean {
  return configSlots(source).some((slot) => slot.enabled);
}

// A mix of ordinary teams is common. Suggest a linked output only when
// disabled slots on a second lineup can actually borrow from a full build.
export function hasLinkedPair(sources: TeamBatchEntry["source"][]) {
  const configured = new Set<number>();
  const requested = new Set<number>();
  for (const source of sources) {
    const slots = configSlots(source);
    if (defaultRole(slots) === "config") {
      for (const { member, target } of slots)
        if (target) configured.add(member.id!);
    } else if (slots.length && slots.every((slot) => slot.disabled)) {
      for (const slot of slots) requested.add(slot.member.id!);
    }
  }
  return [...requested].some((id) => configured.has(id));
}

/** Compare decoded requirements before applying names, display rules or rounding. */
function configFingerprint({ member, target }: ConfigSlot) {
  const { entityIndex, shikigamiName, ...requirements } = target!;
  return JSON.stringify(
    [member.yuhunSetGroups, member.twoPieceEffectIds, requirements],
    (_, value) =>
      value && typeof value === "object" && !Array.isArray(value)
        ? Object.fromEntries(
            Object.entries(value).sort(([a], [b]) => a.localeCompare(b)),
          )
        : value,
  );
}

function resolveEntry(entry: LinkedEntry) {
  const data: TeamTemplateData = {
    ...resolveTeamCodeFormation(entry.source),
    teamCode: entry.code,
  };
  const slots = configSlots(entry.source);
  const picks = readDojoAlternatives(
    entry.alternatives,
    entry.source,
    entry.buildRefs,
  );
  return {
    entry,
    data,
    slots,
    title: cleanTeamText(entry.title) || data.teamName,
    role: entry.role ?? (picks ? "battle" : defaultRole(slots)),
    picks,
  };
}

type ResolvedEntry = ReturnType<typeof resolveEntry>;
type BuildSource = {
  entryId?: string;
  slot: number;
  title: string;
  fingerprint: string;
  positionBound: boolean;
};
type NativeBuild = BuildSource & { member: Member };
type Build = NativeBuild | (BuildSource & { display: LinkedMember });
export type TextBuild = {
  entryId: string;
  title: string;
  display: LinkedMember;
  fingerprint: string;
};

function buildKey(entryId: string | undefined, slot: number) {
  return entryId ? entryId + ":" + slot : undefined;
}

const configId = (member: Member) => guideHeroId(member.main);

// An unresolved or disabled slot remains a portrait. The basic formation
// projection can still carry stale set assets from the code's disabled config.
const withoutConfig = (member: Member): Member => ({
  ...member,
  fields: undefined,
  yuhun: [],
  suitCounts: undefined,
  speedTargetEnabled: false,
});

function configuredMember(member: Member, decoded: DecodedSlot): Member {
  if (
    !Array.isArray(decoded.yuhunSetGroups) ||
    decoded.yuhunSetGroups.length ||
    !Array.isArray(decoded.twoPieceEffectIds) ||
    decoded.twoPieceEffectIds.length
  )
    return member;
  const loose = member.yuhun.find(({ id }) => id === "300000")?.name;
  return loose
    ? { ...member, fields: { ...member.fields, sets: loose } }
    : member;
}

function borrowedMember(
  member: Member,
  build: NativeBuild,
  independent = false,
): Member {
  const fields = { ...build.member.fields };
  if (fields.highestStat === "速度最高") delete fields.highestStat;
  if (independent && build.positionBound) delete fields.speed;
  return {
    ...member,
    fields,
    yuhun: build.member.yuhun,
    yuhunDisabled: false,
    suitCounts: build.member.suitCounts,
    speedTargetEnabled: build.member.speedTargetEnabled,
  };
}

function borrowedText(
  {
    name,
    asset,
    skills,
    missingPortrait,
  }: Pick<LinkedMember, "name" | "asset" | "skills" | "missingPortrait">,
  display: LinkedMember,
  title: string,
): LinkedMember {
  return {
    ...display,
    name,
    asset,
    skills,
    missingPortrait,
    sourceTitle: title,
    distinguishBuild: true,
  };
}

function linkedMember(
  member: Member,
  name: string,
  speed: string,
  presentation: GuidePresentation,
  sourceTitle?: string,
  configKey?: string,
): LinkedMember {
  const { mode = "suggested", rules } = presentation;
  const format = (
    field: TemplateMemberField,
    value = member.fields?.[field] || "",
  ) =>
    mode === "original"
      ? value
      : guideMemberField(field, value, mode, member.main, rules);
  const sets = member.fields?.sets?.split("\n") ?? [];
  const soulNames = sets.filter((line) => !line.endsWith("两件套")).join("\n");
  const setLabel = format("sets", soulNames);
  return {
    asset: member.main!,
    name,
    skills: format("skills"),
    ...(member.skill.length &&
      !rules?.hidden?.includes("skills") && { skillAssets: member.skill }),
    sets: setLabel,
    ...(setLabel !== soulNames && { soulNames }),
    ...(member.suitCounts && { suitCounts: member.suitCounts }),
    twoPiece: sets.filter((line) => line.endsWith("两件套")).join("\n"),
    metric: format("metric"),
    mainStats: format("mainStats"),
    requirements: [
      format("ranges"),
      format("highestStat"),
      format("bonus"),
      speed,
    ]
      .filter(Boolean)
      .join("\n"),
    ...(sourceTitle ? { sourceTitle } : {}),
    ...(configKey ? { configKey } : {}),
    ...(speed ? { speed } : {}),
  };
}

function groupSpeed(
  data: TeamTemplateData,
  presentation: GuidePresentation,
  borrowed: boolean,
) {
  const { names = "short", mode = "suggested", rules } = presentation;
  const alias = guideAlias(data, names, rules);
  const speed = guideSpeed(
    data,
    mode === "suggested" ? "suggested" : "exact",
    alias,
    rules?.bounds === "full" || mode === "original",
  );
  const text = [speed.text, speed.note].filter(Boolean).join("；");
  return text && (borrowed || speed.inferred) ? `建议 ${text}` : text;
}

function linkedGroup(
  row: ResolvedEntry,
  data: TeamTemplateData,
  displaySlots: number[],
  presentation: GuidePresentation,
  origins: Map<number, NativeBuild> = new Map(),
  alternatives?: LinkedGroup["alternatives"],
  textBuilds?: ReadonlyMap<number, LinkedMember>,
): LinkedGroup {
  const names = guideMemberNames(data, presentation.names, presentation.rules);
  // Relative speed marks depend on the original code's arrangement.
  // A cross-code reference may only contribute independent speed ranges.
  const independent = !!alternatives;
  const nativeBounds =
    origins.size || independent
      ? speedMembers(
          {
            ...data,
            members: data.members.map((member, slot) =>
              origins.has(slot) ? withoutConfig(member) : member,
            ),
          },
          (name) => name,
        )
      : [];
  const speedData =
    origins.size || independent
      ? {
          ...data,
          members: data.members.map((member, slot) => {
            if (!member.fields) return member;
            const fields = { ...member.fields };
            const origin = origins.get(slot);
            if (fields.highestStat === "速度最高") delete fields.highestStat;
            if (
              origin?.positionBound ||
              nativeBounds.some(
                (item) => item.slot === slot && item.boundBy !== null,
              )
            )
              delete fields.speed;
            return { ...member, fields };
          }),
        }
      : data;
  const display = visibleGuideData(
    independent ? speedData : data,
    presentation.rules,
  );
  const alias = guideAlias(
    data,
    presentation.names ?? "short",
    presentation.rules,
  );
  const full =
    presentation.rules?.bounds === "full" || presentation.mode === "original";
  const positions = speedMembers(speedData, alias, full);
  const speedLabels = memberSpeedLabels(speedData, alias, full);
  const { entry, title } = row;
  return {
    ...(entry.id ? { entryId: entry.id } : {}),
    title,
    members: displaySlots.flatMap((slot) => {
      const member = display.members[slot];
      const origin = origins.get(slot);
      const position = positions.find((item) => item.slot === slot);
      const speed =
        position?.defaultUpper || position?.boundBy != null
          ? speedLabels[slot] || ""
          : speedData.members[slot]?.fields?.speed || "";
      if (!member?.main) return [];
      const borrowed = textBuilds?.get(slot);
      if (borrowed) return [borrowed];
      const inline =
        row.role === "battle" &&
        slot !== 0 &&
        row.slots.some((s) => s.member.index === slot && s.target);
      const displayMember = linkedMember(
        member,
        names[slot],
        speed,
        presentation,
        origin?.title,
        origin
          ? buildKey(origin.entryId, origin.slot)
          : row.role === "config" || inline
            ? buildKey(entry.id, slot)
            : undefined,
      );
      if (inline) displayMember.inlineBuild = true;
      return [displayMember];
    }),
    speed:
      cleanTeamText(entry.speed) ||
      (independent
        ? ""
        : groupSpeed(speedData, presentation, origins.size > 0)),
    scene: cleanTeamText(entry.scene),
    operation: cleanTeamText(entry.operation ?? display.teamDescription),
    ...(entry.matchupId ? { matchupId: entry.matchupId } : {}),
    ...(row.role === "battle" ? { memberSlots: displaySlots } : {}),
    ...(alternatives ? { alternatives } : {}),
  };
}

export function linkTeams(
  entries: LinkedEntry[],
  presentation: GuidePresentation = {},
): LinkedResult {
  return linkTeamSources(entries, presentation).result;
}

export function linkTeamSources(
  entries: LinkedEntry[],
  presentation: GuidePresentation,
  textBuilds: TextBuild[] = [],
) {
  const rows = entries.map(resolveEntry);
  const result: LinkedResult = {
    configs: [],
    battles: [],
    warnings: [],
    matched: 0,
    total: 0,
  };
  const builds = new Map<string, Build[]>();
  const explicit = new Map<string, NativeBuild>();
  const textByRef = new Map<string, Build>();
  function addBuild(id: string, build: Build) {
    const buildsForHero = builds.get(id) ?? [];
    buildsForHero.push(build);
    builds.set(id, buildsForHero);
  }
  for (const { entryId, title, display, fingerprint } of textBuilds) {
    const build: Build = {
      entryId,
      slot: 1,
      title,
      display,
      fingerprint,
      positionBound: false,
    };
    textByRef.set(entryId, build);
    const id = guideHeroId(display.asset);
    if (id) addBuild(id, build);
  }

  function matchBuild(
    id: string | undefined,
    position: string,
    ref?: TeamBuildRef,
  ) {
    const retained = ref && explicit.get(buildKey(ref.entryId, ref.slot)!);
    const matching =
      retained && configId(retained.member) === id
        ? [retained]
        : (builds.get(id ?? "") ?? []);
    const candidates = ref
      ? matching.filter(
          (build) => build.entryId === ref.entryId && build.slot === ref.slot,
        )
      : matching;
    const [build] = candidates;
    if (!build || (ref && candidates.length !== 1)) {
      result.warnings.push(
        ref
          ? `${position} 指定的配装已失效，请重新选择配置`
          : `${position} 找不到同式神 ID 的配装`,
      );
      return;
    }
    if (
      candidates.some(({ fingerprint }) => fingerprint !== build.fingerprint)
    ) {
      const sources = [
        ...new Set(candidates.map(({ title }) => `「${title}」`)),
      ];
      result.warnings.push(
        `${position} 有不同的配装来源（${sources.join("、")}）`,
      );
      return;
    }
    result.matched++;
    return candidates.some(({ positionBound }) => positionBound)
      ? { ...build, positionBound: true }
      : build;
  }

  for (const row of rows) {
    if (row.role !== "config") continue;
    const { data, slots, title } = row;
    const positions = speedMembers(data, (name) => name);
    const enabled = slots.filter((slot) => slot.enabled);
    const active = new Map<number, Member>();
    if (!enabled.length)
      result.warnings.push(`「${title}」没有已开启配装的式神`);
    for (const slot of enabled) {
      const index = slot.member.index;
      const member = data.members[index];
      const id = configId(member);
      if (!id || !slot.target) {
        result.warnings.push(
          `「${title}」第 ${index} 位 ${member.main?.name ?? "式神"} 缺少可核实的配装数据`,
        );
        continue;
      }
      const configured = configuredMember(member, slot.member);
      active.set(index, configured);
      const build: NativeBuild = {
        entryId: row.entry.id,
        slot: index,
        title,
        fingerprint: configFingerprint(slot),
        member: configured,
        positionBound: positions.some(
          (item) => item.slot === index && item.boundBy !== null,
        ),
      };
      if (row.entry.explicitOnly && row.entry.id)
        explicit.set(buildKey(row.entry.id, index)!, build);
      else addBuild(id, build);
    }
    const configData = {
      ...data,
      members: data.members.map(
        (member, slot) => active.get(slot) ?? withoutConfig(member),
      ),
    };
    result.configs.push(
      linkedGroup(
        row,
        configData,
        enabled.map(({ member }) => member.index),
        presentation,
      ),
    );
  }

  let resolvePortrait:
    | ReturnType<typeof createTeamCodePortraitResolver>
    | undefined;
  for (const row of rows) {
    if (row.role !== "battle") continue;
    const { data, title, slots, entry, picks } = row;
    const visible = data.members.flatMap((member, slot) =>
      member.occupied && member.main ? [slot] : [],
    );
    const origins = new Map<number, NativeBuild>();
    const borrowedTextBuilds = new Map<
      number,
      Extract<Build, { display: LinkedMember }>
    >();
    const members = data.members.map((member, slot) => {
      if (slot === 0 || !member.occupied || !member.main) return member;
      result.total++;
      const own = slots.find(({ member }) => member.index === slot);
      if (own?.target) {
        result.matched++;
        return configuredMember(member, own.member);
      }
      const position = `「${title}」第 ${slot} 位 ${member.main.name}`;
      if (own?.enabled) {
        result.warnings.push(`${position} 缺少可核实的本码配装数据`);
        return withoutConfig(member);
      }
      const build = matchBuild(
        configId(member),
        position,
        entry.buildRefs?.[String(slot)],
      );
      if (!build) return withoutConfig(member);
      if ("display" in build) {
        borrowedTextBuilds.set(slot, build);
        return withoutConfig(member);
      }
      origins.set(slot, build);
      return borrowedMember(member, build);
    });
    let alternatives: LinkedGroup["alternatives"];
    if (picks) {
      resolvePortrait ??= createTeamCodePortraitResolver();
      const projected = Object.entries(picks).flatMap(([slot, candidates]) =>
        candidates.map((candidate, index) => {
          const member = resolvePortrait!(
            candidate.id,
            slot === "0" ? "onmyoji" : "shikigami",
            candidate.skills,
          );
          const key = "candidate_" + slot + "_" + alternativeKey(candidate);
          let build: Build | undefined;
          if (slot !== "0") {
            result.total++;
            const position = `「${title}」第 ${slot} 位候选 ${index + 2} ${member.main!.name}`;
            build = matchBuild(configId(member), position, candidate.buildRef);
          }
          return {
            slot,
            key,
            member:
              build && "member" in build
                ? borrowedMember(member, build, true)
                : member,
            build,
          };
        }),
      );
      const alias = guideAlias(
        {
          ...data,
          members: [...members, ...projected.map(({ member }) => member)],
        },
        presentation.names ?? "short",
        presentation.rules,
      );
      const display = visibleGuideData(
        { ...data, members: projected.map(({ member }) => member) },
        presentation.rules,
      );
      alternatives = {};
      for (const [i, { slot, key, build }] of projected.entries()) {
        const member = display.members[i];
        const name = member.main!.name;
        const projectedMember = linkedMember(
          member,
          slot === "0" ? name : alias(name),
          member.fields?.speed ?? "",
          presentation,
          build?.title,
          build && buildKey(build.entryId, build.slot),
        );
        (alternatives[slot] ??= []).push({
          key,
          ...(build && "display" in build
            ? borrowedText(projectedMember, build.display, build.title)
            : projectedMember),
        });
      }
    }
    const names = guideMemberNames(
      data,
      presentation.names,
      presentation.rules,
    );
    const textMembers = new Map(
      [...borrowedTextBuilds].map(([slot, build]) => [
        slot,
        borrowedText(
          {
            asset: data.members[slot].main!,
            name: names[slot],
            skills: "",
          },
          build.display,
          build.title,
        ),
      ]),
    );
    result.battles.push(
      linkedGroup(
        row,
        { ...data, members },
        visible,
        presentation,
        origins,
        alternatives,
        textMembers,
      ),
    );
  }

  function resolveTextBuild(
    member: LinkedMember,
    position: string,
    ref?: TeamBuildRef,
    allowUnrecognized = false,
  ): LinkedMember {
    const id = guideHeroId(member.asset);
    if (!ref && !(id && builds.has(id))) return member;
    result.total++;
    // The draft validates the original spelling of local text references.
    // They can remain readable even before the asset catalog can identify them.
    if (allowUnrecognized && ref && !id) {
      const build = textByRef.get(ref.entryId);
      if (build && "display" in build) {
        result.matched++;
        return borrowedText(member, build.display, build.title);
      }
    }
    const build = matchBuild(id, position, ref);
    if (!build) return member;
    if ("display" in build)
      return borrowedText(member, build.display, build.title);
    const borrowed = borrowedMember(build.member, build, true);
    const {
      members: [visible],
    } = visibleGuideData(
      {
        members: [borrowed],
        teamName: "",
        teamCode: "",
        teamDescription: "",
      },
      presentation.rules,
    );
    return {
      ...linkedMember(
        visible,
        member.name,
        borrowed.fields?.speed ?? "",
        presentation,
        build.title,
        buildKey(build.entryId, build.slot),
      ),
      distinguishBuild: true,
    };
  }
  return { result, resolveTextBuild };
}
