import type { TeamTemplateData } from "@/types/teamTemplate";
import baseSpeeds from "@/data/guideSpeeds.json";
import { guideHeroId } from "./guideBounds";

// The formation editor's full range is [base speed, base speed + 165].
// Keep the original endpoints for comparisons, even when a label omits one.
const maxSoulSpeed = 57 + 6 * 18;
const speedsById: Readonly<Record<string, number>> = baseSpeeds;

interface SpeedMember {
  slot: number;
  name: string;
  min: number | null;
  max: number | null;
  defaultLower: boolean;
  defaultUpper: boolean;
  marked: boolean;
  boundBy: number | null;
}

const speedRange = (value?: string): [number, number] | null => {
  const line = value
    ?.split(/\r?\n/)
    .find((part) => part.trim().startsWith("速度"));
  const match = line
    ?.trim()
    .match(/^速度\s*(?:=\s*)?(\d+(?:\.\d+)?)(?:\s*[–—~-]\s*(\d+(?:\.\d+)?))?$/);
  if (!match) return null;
  const min = Number(match[1]);
  const max = Number(match[2] ?? match[1]);
  return Number.isFinite(min) && Number.isFinite(max) && min <= max
    ? [min, max]
    : null;
};

export function speedLimit(member: SpeedMember) {
  const { min, max, defaultLower, defaultUpper, boundBy } = member;
  if (min === null) return "";
  if (boundBy !== null || defaultUpper) return defaultLower ? "" : `≥${min}`;
  if (defaultLower) return `≤${max}`;
  return min === max ? `=${min}` : `${min}–${max}`;
}

const label = (member: SpeedMember) => {
  const limit = speedLimit(member);
  return limit ? `${member.name}（${limit}）` : member.name;
};

const joinNames = (members: SpeedMember[]) => members.map(label).join("、");

/** Number duplicates by original slot, including a disabled copy which is
 * still visible on the finished card. */
export function speedMembers(
  data: TeamTemplateData,
  alias: (name: string) => string,
  fullBounds = false,
): SpeedMember[] {
  const labels = data.members.map((m, i) =>
    i && m.occupied && m.main ? alias(m.main.name)?.trim() || m.main.name : "",
  );
  let lastMark: number | null = null;
  return data.members.flatMap((member, slot) => {
    if (
      !slot ||
      !member.occupied ||
      !member.main ||
      member.yuhunDisabled ||
      member.speedTargetEnabled === false
    )
      return [];
    const base = labels[slot];
    const copies = labels.flatMap((n, i) => (n === base ? [i] : []));
    const name =
      copies.length < 2
        ? base
        : base + String.fromCodePoint(0x2460 + copies.indexOf(slot));
    const range = speedRange(member.fields?.speed);
    const id = guideHeroId(member.main);
    const baseSpeed = id && speedsById[id];
    const variable =
      !fullBounds && !!baseSpeed && !!range && range[0] < range[1];
    const marked = member.fields?.highestStat === "速度最高";
    const boundBy = lastMark;
    if (marked) lastMark = slot;
    return [
      {
        slot,
        name,
        min: range?.[0] ?? null,
        max: range?.[1] ?? null,
        defaultLower: variable && range[0] === baseSpeed,
        defaultUpper: variable && range[1] === baseSpeed + maxSoulSpeed,
        marked,
        boundBy,
      },
    ];
  });
}

/** A display-only projection; never changes the decoded member constraints. */
export function guideSpeed(
  data: TeamTemplateData,
  mode: "exact" | "suggested",
  alias: (name: string) => string,
  fullBounds = false,
): { text: string; note: string; inferred: boolean } {
  const active = speedMembers(data, alias, fullBounds);
  const marks = active.filter((member) => member.marked);
  const ranged = active.filter((member) => speedLimit(member));
  if (!active.length || (!ranged.length && !marks.length))
    return { text: "", note: "", inferred: false };

  let exact = "";
  let note = "";
  if (marks.length) {
    const first = marks[0];
    const before = active.filter((member) => member.slot < first.slot);
    const ordered = before
      .filter((member) => speedLimit(member))
      .sort((a, b) => (b.min ?? 0) - (a.min ?? 0) || a.slot - b.slot);
    const prefixCertain =
      ordered.length === before.length &&
      first.max !== null &&
      ordered.every((member, index) =>
        index === ordered.length - 1
          ? member.min! > first.max!
          : member.min! >= ordered[index + 1].max!,
      );
    const prefix = prefixCertain
      ? ordered
          .map(
            (member, index) =>
              label(member) +
              (index === ordered.length - 1
                ? " > "
                : member.min === ordered[index + 1].max
                  ? " ≥ "
                  : " > "),
          )
          .join("")
      : "";
    const parts: string[] = [];
    for (const mark of marks) {
      const followers = active.filter((m) => m.boundBy === mark.slot);
      if (!followers.length && mark.boundBy !== null) continue;
      const start = mark === first ? prefix + label(mark) : label(mark);
      const continuation = followers.length ? " > " + joinNames(followers) : "";
      if (parts.length && parts[parts.length - 1].endsWith(" > " + start))
        parts[parts.length - 1] += continuation;
      else parts.push(start + continuation);
    }
    exact = parts.join("；");
    const independent = prefixCertain
      ? []
      : before.filter((member) => speedLimit(member));
    if (independent.length) note = `左侧独立：${joinNames(independent)}。`;
    const uncertain = marks.flatMap((mark) => {
      const followers = active.filter((member) => member.boundBy === mark.slot);
      return followers.length > 1
        ? [`${followers.map((member) => member.name).join("、")}先后未定`]
        : [];
    });
    note += uncertain.join("；");
  } else {
    const split = [...new Set(ranged.map((member) => member.max!))]
      .sort((a, b) => b - a)
      .map((cap) => ({
        cap,
        tail: ranged.filter((member) => member.max === cap),
        head: ranged.filter((member) => member.min! > cap),
      }))
      .find(
        ({ tail, head }) =>
          tail.length >= 2 &&
          tail.some((member) => !member.defaultUpper) &&
          head.length > 0 &&
          head.length + tail.length === ranged.length,
      );
    // A shared cap is useful only when it separates every ranged member.
    if (split) {
      const names = split.tail.map((m) => (m.defaultLower ? m.name : label(m)));
      exact = `${joinNames(split.head)} > ${split.cap} ≥ ${names.join("、")}`;
    } else {
      // Sort only disjoint bands. Group overlapping intervals rather than
      // treating a lower minimum as a guaranteed slower member.
      const sorted = [...ranged].sort(
        (a, b) => b.max! - a.max! || b.min! - a.min! || a.slot - b.slot,
      );
      const bands: SpeedMember[][] = [];
      for (const member of sorted) {
        const last = bands[bands.length - 1];
        if (
          last &&
          last.some(
            (m) =>
              m.min! < member.max! ||
              (m.min === m.max &&
                member.min === member.max &&
                member.min === m.min),
          )
        )
          last.push(member);
        else bands.push([member]);
      }
      exact = bands
        .map((band, i) => {
          const group = joinNames(band);
          if (!i) return group;
          return (
            (bands[i - 1].some((m) => m.min === band[0].max) ? " ≥ " : " > ") +
            group
          );
        })
        .join("");
    }
  }

  if (
    mode === "suggested" &&
    !fullBounds &&
    ranged.length >= 2 &&
    marks.every((m) => !m.defaultLower && m.min !== null)
  ) {
    const sorted = [...ranged].sort(
      (a, b) => b.min! - a.min! || a.slot - b.slot,
    );
    const hasOmitted =
      data.members
        .slice(1)
        .some(
          (member) =>
            member.occupied &&
            member.main &&
            (member.yuhunDisabled || member.speedTargetEnabled === false),
        ) || active.length !== ranged.length;
    const hasDynamicBranch = marks.some(
      (mark) =>
        ranged.filter((member) => member.boundBy === mark.slot).length > 1,
    );
    const collapseAt = sorted.findIndex((member, index) => {
      const rest = sorted.slice(index);
      return (
        !hasOmitted &&
        index > 0 &&
        rest.length >= 2 &&
        rest.every(
          (other) =>
            other.max === member.max &&
            other.boundBy === null &&
            other.min! < member.max!,
        ) &&
        member.max! <= sorted[index - 1].min!
      );
    });
    const leaders = collapseAt < 0 ? sorted : sorted.slice(0, collapseAt);
    const unresolvedEqualCap = leaders.some((member, index) =>
      leaders
        .slice(index + 1)
        .some((other) => member.max === other.max && member.min! <= other.max!),
    );
    const feasible = leaders.every((member, index) => {
      // A base stat is not an authored threshold. A capped member can end
      // a suggested chain but cannot define the order of the next member.
      if (
        member.defaultLower &&
        (index !== leaders.length - 1 || collapseAt >= 0)
      )
        return false;
      if (index && member.min! >= leaders[index - 1].min!) return false;
      if (
        (index < leaders.length - 1 || collapseAt >= 0 || marks.length > 0) &&
        member.boundBy === null &&
        member.max! <= member.min!
      )
        return false;
      if (member.boundBy !== null) {
        const sourceIndex = leaders.findIndex(
          (source) => source.slot === member.boundBy,
        );
        if (sourceIndex < 0 || sourceIndex >= index) return false;
      }
      return true;
    });
    if (
      feasible &&
      leaders.length >= 1 &&
      !hasDynamicBranch &&
      !unresolvedEqualCap
    ) {
      const tokens = leaders.flatMap((member, index) => {
        if (member.defaultLower)
          return [
            leaders[index - 1]?.min === member.max
              ? member.name
              : label(member),
          ];
        return index === leaders.length - 1 &&
          collapseAt < 0 &&
          !marks.length &&
          (member.min! < 128 || member.max === member.min)
          ? [member.name]
          : [member.name, String(member.min)];
      });
      if (collapseAt >= 0) tokens.push("其他");
      const omitted = active.filter(
        (member) => member.boundBy !== null && !speedLimit(member),
      );
      const branch = marks
        .flatMap((mark) => {
          const followers = omitted.filter(
            (member) => member.boundBy === mark.slot,
          );
          return followers.length
            ? [
                `${followers.map((member) => member.name).join("、")} < ${mark.name}`,
              ]
            : [];
        })
        .join("；");
      return { text: tokens.join(" > "), note: branch, inferred: true };
    }
  }
  return { text: exact, note, inferred: false };
}
