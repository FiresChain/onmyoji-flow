import type {
  GuideMode,
  GuideRules,
  TeamTemplateData,
} from "@/types/teamTemplate";
import { DEFAULT_HIGHLIGHT } from "./guideRules";
import { guideAlias, guideMemberField, guideEscape } from "./guidePhrases";

interface Condition {
  key: string;
  label: string;
}

interface SummaryLine {
  names: string;
  body: string;
}

type Member = TeamTemplateData["members"][number];

function memberConditions(
  member: Member,
  mode: GuideMode,
  rules?: GuideRules,
): Condition[] {
  if (member.yuhunDisabled) return [{ key: "disabled", label: "配装关闭" }];

  const fields = member.fields;
  const values = {
    metric: [fields?.metric],
    highestStat: [fields?.highestStat],
    bonus: [fields?.bonus],
    ranges: fields?.ranges?.split(/\r?\n/) ?? [],
  };
  const conditions = new Map<string, Condition>();
  for (const field of ["metric", "highestStat", "ranges", "bonus"] as const) {
    for (const value of values[field]) {
      const raw = value?.trim();
      if (!raw) continue;
      const label =
        mode === "original"
          ? raw
          : guideMemberField(field, raw, mode, member.main, rules);
      if (!label) continue;
      // Compare the actual requirements on the card. Two different heroes
      // can have different natural ceilings but the same authored minimum.
      const key = `${field}\0${field === "ranges" ? label : raw}`;
      conditions.set(key, { key, label });
    }
  }
  return [...conditions.values()];
}

export function guideMemberNames(
  data: TeamTemplateData,
  names: "full" | "short" = "short",
  rules?: GuideRules,
): string[] {
  const full = data.members.map((member, slot) => {
    if (!member.occupied) return "";
    if (!slot) return member.main?.name ?? "";
    return member.main?.name?.trim() || `第${slot}位`;
  });
  const alias = guideAlias(data, names, rules);
  // Include visible members with no conditions when numbering copies.
  return full.map((name, slot) => {
    if (!slot || !name) return name;
    const base = alias(name);
    const copies = full.flatMap((other, i) =>
      i > 0 && other === name ? [i] : [],
    );
    return copies.length > 1
      ? base + String.fromCodePoint(0x2460 + copies.indexOf(slot))
      : base;
  });
}

export function guideSummary(
  data: TeamTemplateData,
  mode: GuideMode,
  names: "full" | "short" = "short",
  rules?: GuideRules,
): { lines: SummaryLine[]; text: string } {
  const labels = guideMemberNames(data, names, rules);
  const profiles = new Map<
    string,
    { names: string[]; conditions: Condition[] }
  >();
  const shared = new Map<string, { slots: number[]; label: string }>();
  data.members.forEach((member, slot) => {
    if (!slot || !member.occupied) return;
    const conditions = memberConditions(member, mode, rules);
    if (!conditions.length) return;
    const signature = JSON.stringify(conditions.map(({ key }) => key).sort());
    const existing = profiles.get(signature);
    if (existing) existing.names.push(labels[slot]);
    else profiles.set(signature, { names: [labels[slot]], conditions });

    for (const { key, label } of conditions) {
      const group = shared.get(key);
      if (group) group.slots.push(slot);
      else shared.set(key, { slots: [slot], label });
    }
  });

  const groupedByMember = [...profiles.values()].map(
    ({ names, conditions }) => ({
      names: names.join("、"),
      body: conditions.map(({ label }) => label).join(" · "),
    }),
  );
  const sharedRows = new Map<string, { names: string; labels: string[] }>();
  for (const { slots, label } of shared.values()) {
    const scope = slots.join(",");
    const row = sharedRows.get(scope);
    if (row) row.labels.push(label);
    else
      sharedRows.set(scope, {
        names: slots.map((slot) => labels[slot]).join("、"),
        labels: [label],
      });
  }
  const groupedByCondition = [...sharedRows.values()].map(
    ({ names, labels }) => ({
      names,
      body: labels.join(" · "),
    }),
  );

  const asText = (lines: SummaryLine[]) =>
    lines.map(({ names, body }) => `${names} ${body}`).join("\n");
  const membersText = asText(groupedByMember);
  const conditionsText = asText(groupedByCondition);
  // Keep each member's conditions together unless sharing improves readability
  // without adding lines or consuming more room on the card.
  if (
    groupedByCondition.length <= groupedByMember.length &&
    conditionsText.length < membersText.length
  ) {
    return { lines: groupedByCondition, text: conditionsText };
  }
  return { lines: groupedByMember, text: membersText };
}

// Both styles produce normal editable rich text. Only the formatter provides
// markup; member and constraint strings are escaped before any emphasis.
export function guideSummaryHtml(
  lines: SummaryLine[],
  focus = false,
  color = DEFAULT_HIGHLIGHT,
) {
  const accent = (text: string) =>
    '<span style="color:' + color + ';font-weight:700">' + text + "</span>";
  const bold = (text: string) =>
    '<span style="font-weight:750">' + guideEscape(text) + "</span>";
  const html = lines
    .map(({ names, body }) => {
      if (!names && focus) {
        const cut = body.indexOf(" ");
        const text = guideEscape(body.slice(cut + 1)).replace(
          /[≥≤]?\d+(?:\.\d+)?/g,
          (value) => accent(value),
        );
        return bold(body.slice(0, cut)) + "　" + text;
      }
      return (
        bold(names) +
        "　" +
        body
          .split(" · ")
          .map((value) => {
            const text = guideEscape(value);
            return /最高$|^(?:满|[\d.]+)暴$|[≥≤]/.test(value)
              ? accent(text)
              : text;
          })
          .join(" · ")
      );
    })
    .join("<br>");
  // Keep author typography on the base node; a promoted block has more
  // leading so a wrapped numeric chain stays easy to scan on a phone.
  return focus && html
    ? '<span style="font-size:106%;line-height:1.45">' + html + "</span>"
    : html;
}
