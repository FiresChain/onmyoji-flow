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
import { cleanTeamText, resolveTeamCodeFormation } from "./teamCodeProjection";

export type LinkedRole = "config" | "battle";

export interface LinkedEntry extends TeamBatchEntry {
  role?: LinkedRole;
  scene?: string;
  operation?: string;
  speed?: string;
}

export interface LinkedResult {
  configs: LinkedGroup[];
  battles: LinkedGroup[];
  warnings: string[];
  matched: number;
  total: number;
}

export interface LinkedGroup {
  title: string;
  members: LinkedMember[];
  speed: string;
  scene: string;
  operation: string;
}

export interface LinkedMember {
  asset: TemplateAsset;
  name: string;
  skills: string;
  sets: string;
  twoPiece: string;
  metric: string;
  mainStats: string;
  requirements: string;
  sourceTitle?: string;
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
  return {
    entry,
    data,
    slots,
    title: cleanTeamText(entry.title) || data.teamName,
    role: entry.role ?? defaultRole(slots),
  };
}

type ResolvedEntry = ReturnType<typeof resolveEntry>;
type Build = {
  title: string;
  fingerprint: string;
  member: Member;
  positionBound: boolean;
};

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

function linkedMember(
  member: Member,
  name: string,
  speed: string,
  presentation: GuidePresentation,
  sourceTitle?: string,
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
  return {
    asset: member.main!,
    name,
    skills: format("skills"),
    sets: format(
      "sets",
      sets.filter((line) => !line.endsWith("两件套")).join("\n"),
    ),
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
  origins: Map<number, Build> = new Map(),
): LinkedGroup {
  const names = guideMemberNames(data, presentation.names, presentation.rules);
  const display = visibleGuideData(data, presentation.rules);
  // Relative speed marks depend on the original code's arrangement.
  // A cross-code reference may only contribute independent speed ranges.
  const nativeBounds = origins.size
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
  const speedData = origins.size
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
    title,
    members: displaySlots.flatMap((slot) => {
      const member = display.members[slot];
      const position = positions.find((item) => item.slot === slot);
      const speed =
        position?.defaultUpper || position?.boundBy != null
          ? speedLabels[slot] || ""
          : speedData.members[slot]?.fields?.speed || "";
      return member?.main
        ? [
            linkedMember(
              member,
              names[slot],
              speed,
              presentation,
              origins.get(slot)?.title,
            ),
          ]
        : [];
    }),
    speed:
      cleanTeamText(entry.speed) ||
      groupSpeed(speedData, presentation, origins.size > 0),
    scene: cleanTeamText(entry.scene),
    operation: cleanTeamText(entry.operation ?? display.teamDescription),
  };
}

export function linkTeams(
  entries: LinkedEntry[],
  presentation: GuidePresentation = {},
): LinkedResult {
  const rows = entries.map(resolveEntry);
  const result: LinkedResult = {
    configs: [],
    battles: [],
    warnings: [],
    matched: 0,
    total: 0,
  };
  const builds = new Map<string, Build[]>();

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
      const build: Build = {
        title,
        fingerprint: configFingerprint(slot),
        member: configured,
        positionBound: positions.some(
          (item) => item.slot === index && item.boundBy !== null,
        ),
      };
      const candidates = builds.get(id) ?? [];
      candidates.push(build);
      builds.set(id, candidates);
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

  for (const row of rows) {
    if (row.role !== "battle") continue;
    const { data, title, slots } = row;
    const visible = data.members.flatMap((member, slot) =>
      member.occupied && member.main ? [slot] : [],
    );
    const origins = new Map<number, Build>();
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
      const candidates = builds.get(configId(member) ?? "") ?? [];
      const [build] = candidates;
      if (!build) {
        result.warnings.push(`${position} 找不到同式神 ID 的配装`);
        return withoutConfig(member);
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
        return withoutConfig(member);
      }
      origins.set(
        slot,
        candidates.some(({ positionBound }) => positionBound)
          ? { ...build, positionBound: true }
          : build,
      );
      result.matched++;
      const fields = { ...build.member.fields };
      if (fields.highestStat === "速度最高") delete fields.highestStat;
      return {
        ...member,
        fields,
        yuhun: build.member.yuhun,
        yuhunDisabled: false,
        suitCounts: build.member.suitCounts,
        speedTargetEnabled: build.member.speedTargetEnabled,
      };
    });
    result.battles.push(
      linkedGroup(row, { ...data, members }, visible, presentation, origins),
    );
  }

  return result;
}
