import type {
  FocusField,
  GuideMode,
  GuideRules,
  TeamTemplateData,
} from "@/types/teamTemplate";
import { guideMemberField, guideRanges, isCritLabel } from "./guidePhrases";
import { guideMemberNames } from "./guideSummary";

interface FocusLine {
  names: string;
  body: string;
}

interface Condition {
  label: string;
  slots: Set<number>;
}

interface Interval extends Condition {
  min?: string;
  max?: string;
}

const metricThreshold = /^[^\r\n]+[ \t]+≥[ \t]*\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i;
const panelRange =
  /^(攻击|生命|防御|暴击|暴击伤害|暴伤|效果命中|效果抵抗) [≥≤=]?\d+(?:\.\d+)?(?:e[+-]?\d+)?(?:–\d+(?:\.\d+)?(?:e[+-]?\d+)?)?%?$/i;
const chainStats = ["攻击", "生命", "防御"];
const interval =
  /^(?:≥(\d+(?:\.\d+)?)|≤(\d+(?:\.\d+)?)|(\d+(?:\.\d+)?)–(\d+(?:\.\d+)?))$/;

function intervalGroup(condition: Condition): Interval | undefined {
  const match = interval.exec(condition.label.split(" ")[1]);
  if (!match) return;
  const [, lower, upper, min, max] = match;
  if (min !== undefined && !(Number(min) < Number(max))) return;
  return { ...condition, min: lower ?? min, max: upper ?? max };
}

function chainRange(
  stat: string,
  groups: Condition[],
  names: (slots: Set<number>) => string,
): string {
  const intervals = groups.flatMap((condition) => {
    const value = intervalGroup(condition);
    return value ? [value] : [];
  });
  if (intervals.length < 2) return "";

  const slots = groups.flatMap((group) => [...group.slots]);
  if (new Set(slots).size !== slots.length) return "";

  const next = new Map<Interval, Interval>();
  const successors = new Set<Interval>();
  for (const group of intervals) {
    if (group.min === undefined) continue;
    if (intervals.filter((other) => other.min === group.min).length !== 1)
      continue;
    const candidates = intervals.filter((other) => other.max === group.min);
    // Preserve a unique continuing interval when a shared threshold also
    // has a cap-only branch. Render every unused branch explicitly below.
    const continuing = candidates.filter((other) => other.min !== undefined);
    const successor =
      candidates.length === 1
        ? candidates[0]
        : continuing.length === 1
          ? continuing[0]
          : undefined;
    if (successor) {
      next.set(group, successor);
      successors.add(successor);
    }
  }
  if (!next.size) return "";

  const used = new Set<string>();
  const labels: string[] = [];
  for (const head of next.keys()) {
    if (successors.has(head)) continue;
    const parts: string[] = head.max === undefined ? [] : [head.max];
    for (
      let group: Interval | undefined = head;
      group;
      group = next.get(group)
    ) {
      used.add(group.label);
      const minimum = group.min === undefined ? "" : ` ≥${group.min}`;
      parts.push(names(group.slots) + minimum);
    }
    labels.push(parts.join(" ≥ "));
  }
  for (const { label, slots } of groups) {
    if (!used.has(label))
      labels.push(`${names(slots)} ${label.slice(stat.length + 1)}`);
  }
  return `${stat} ${labels.join("；")}`;
}

function compactRanges(
  groups: Condition[],
  names: (slots: Set<number>) => string,
): (Condition | FocusLine)[] {
  const chains = new Map<string, string>();
  for (const stat of chainStats) {
    const candidates = groups.filter(({ label }) =>
      label.startsWith(stat + " "),
    );
    const body = chainRange(stat, candidates, names);
    if (body) chains.set(stat, body);
  }
  if (!chains.size) return groups;

  const compacted: (Condition | FocusLine)[] = [];
  for (const group of groups) {
    const stat = group.label.split(" ")[0];
    if (!chains.has(stat)) compacted.push(group);
    else {
      const body = chains.get(stat);
      if (body) compacted.push({ names: "", body });
      chains.set(stat, "");
    }
  }
  return compacted;
}

export function guideFocus(
  data: TeamTemplateData,
  mode: GuideMode,
  names: "short" | "full",
  focus: readonly FocusField[],
  rules?: GuideRules,
): { lines: FocusLine[]; remaining: TeamTemplateData } {
  if (!focus.length) return { lines: [], remaining: data };

  const selected = new Map<FocusField, Map<string, Condition>>();
  for (const field of focus) selected.set(field, new Map());
  const original = mode === "original";
  const members = data.members.map((member, slot) => {
    if (!slot || !member.occupied || !member.fields || member.yuhunDisabled)
      return member;

    const fields = { ...member.fields };
    const promote = (field: FocusField, label: string) => {
      const groups = selected.get(field);
      if (!groups || !label) return false;
      const group = groups.get(label);
      if (group) group.slots.add(slot);
      else groups.set(label, { label, slots: new Set([slot]) });
      return true;
    };

    const highest = fields.highestStat?.trim();
    if (
      highest &&
      promote(
        "highestStat",
        original ? highest : guideMemberField("highestStat", highest, mode),
      )
    )
      delete fields.highestStat;

    const metric = fields.metric?.trim();
    if (
      metric &&
      metricThreshold.test(metric) &&
      promote(
        "metric",
        original ? metric : guideMemberField("metric", metric, mode),
      )
    )
      delete fields.metric;

    if (fields.ranges && (selected.has("ranges") || selected.has("crit"))) {
      const source = fields.ranges.split(/\r?\n/);
      const remaining = source.filter((line) => {
        const raw = line.trim();
        const match = panelRange.exec(raw);
        const field =
          match?.[1] === "暴击" || isCritLabel(raw) ? "crit" : "ranges";
        if ((!match && field !== "crit") || !selected.has(field)) return true;
        return !promote(field, guideRanges(raw, mode, member.main, rules));
      });
      if (remaining.length !== source.length) {
        if (remaining.some((line) => line.trim()))
          fields.ranges = remaining.join(
            fields.ranges.includes("\r\n") ? "\r\n" : "\n",
          );
        else delete fields.ranges;
      }
    }
    return { ...member, fields };
  });

  const labels = guideMemberNames(data, names, rules);
  const nameGroup = (slots: Set<number>) =>
    [...slots].map((slot) => labels[slot]).join("、");
  const rows: { names: string; labels: string[] }[] = [];
  const shared = new Map<string, (typeof rows)[number]>();
  for (const [field, groups] of selected) {
    const conditions = [...groups.values()];
    const entries =
      field === "ranges" && !original
        ? compactRanges(conditions, nameGroup)
        : conditions;
    for (const entry of entries) {
      if (!("slots" in entry)) {
        rows.push({ names: entry.names, labels: [entry.body] });
        continue;
      }
      const scope = [...entry.slots].join(",");
      const row = shared.get(scope);
      if (row) {
        if (!row.labels.includes(entry.label)) row.labels.push(entry.label);
      } else {
        const first = { names: nameGroup(entry.slots), labels: [entry.label] };
        shared.set(scope, first);
        rows.push(first);
      }
    }
  }

  return {
    lines: rows.map(({ names, labels }) => ({
      names,
      body: labels.join(" · "),
    })),
    remaining: { ...data, members },
  };
}
