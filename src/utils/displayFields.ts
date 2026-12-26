import type {
  DisplayBinding,
  GuideMode,
  GuidePresentation,
  TeamTemplateData,
} from "@/types/teamTemplate";
import {
  guideAlias,
  guideEscape,
  guideMemberField,
  memberSpeedLabels,
} from "./guidePhrases";
import { guideMemberNames, guideSummary } from "./guideSummary";
import { guideFocus } from "./guideFocus";
import { DEFAULT_FOCUS, isPanelField } from "./guidePresentation";
import { isCritRange } from "./guideRules";
import { guideSpeed } from "./guideSpeed";

export function memberSource(
  data: TeamTemplateData,
  b: DisplayBinding,
): string {
  const member = data.members[b.slot!];
  if (!member?.occupied) return "";
  const field = b.field;
  if (field === "name") return member.main?.name ?? "";
  if (field === "speedChain" || field === "summary") return "";
  if (member.yuhunDisabled) return field === "metric" ? "配装关闭" : "";
  if (field === "ranges" || field === "crit")
    return (member.fields?.ranges ?? "")
      .split(/\r?\n/)
      .filter((line) => isCritRange(line) === (field === "crit"))
      .join("\n");
  return member.fields?.[field] ?? "";
}

// Unlike the poster-specific rich text, free text boxes keep their own type,
// position and alignment. The only input here is a decoded team, never HTML.
export function createDisplayProjection(
  source: TeamTemplateData,
  visible: TeamTemplateData,
  presentation: GuidePresentation,
  iconsOnly: ReadonlySet<number>,
) {
  const {
    names = "short",
    mode = "suggested",
    rules,
    details,
    focus,
  } = presentation;
  const projections = new Map<string, ReturnType<typeof project>>();
  function project(format: GuideMode, style: "short" | "full") {
    const alias = guideAlias(source, style, rules);
    const labels = guideMemberNames(source, style, rules);
    const original = format === "original";
    const full = rules?.bounds === "full";
    const speeds = original ? [] : memberSpeedLabels(source, alias, full);
    const speed = original
      ? {
          text: source.members
            .flatMap((m, i) =>
              i && m.occupied && !m.yuhunDisabled && m.fields?.speed
                ? [labels[i] + " " + m.fields.speed.replace(/^速度 /, "")]
                : [],
            )
            .join("；"),
          note: "",
          inferred: false,
        }
      : guideSpeed(source, format, alias, full);
    const chain =
      source.speedChain?.trim() ||
      [speed.text && (speed.inferred ? "建议 " : "") + speed.text, speed.note]
        .filter(Boolean)
        .join("\n");
    const focused =
      details === "focus"
        ? guideFocus(visible, format, style, focus ?? DEFAULT_FOCUS, rules)
        : undefined;
    const summary = focused
      ? focused.lines
          .map((line) => [line.names, line.body].filter(Boolean).join("　"))
          .join("\n")
      : details === "member"
        ? ""
        : guideSummary(visible, format, style, rules).text;
    const remaining = focused?.remaining ?? visible;
    return { labels, chain, speeds, summary, remaining };
  }
  function get(b: DisplayBinding) {
    const format = mode === "original" ? "original" : (b.format ?? mode);
    const style = format === "original" ? "full" : b.format ? "short" : names;
    const key = format + style;
    if (!projections.has(key)) projections.set(key, project(format, style));
    return { format, ...projections.get(key)! };
  }
  function value(b: DisplayBinding) {
    const { field, slot } = b;
    const state = get(b);
    if (field === "speedChain") return state.chain;
    if (field === "summary") return state.summary;
    if (slot === undefined || !source.members[slot]?.occupied) return "";
    if (field === "name") return state.labels[slot];
    if (field === "sets" && iconsOnly.has(slot)) return "";
    if (isPanelField(field) && details === "team") return "";
    if (field === "speed") {
      if (presentation.speed === "chain" && state.chain) return "";
      if (state.format !== "original") return state.speeds[slot] ?? "";
    }
    const raw = memberSource(state.remaining, b);
    if (!raw || state.format === "original") return raw;
    return guideMemberField(
      field === "crit" ? "ranges" : field,
      raw,
      state.format,
      source.members[slot].main,
      rules,
    );
  }
  return (binding: DisplayBinding) => {
    const text = value(binding);
    return text?.trim()
      ? (binding.prefix ?? "") + text + (binding.suffix ?? "")
      : "";
  };
}

// An explicit fallback is for genuinely missing source data. An invisible
// slot, filter, deliberately collapsed bound or promoted field must stay empty.
export function displayFallback(
  b: DisplayBinding,
  source: TeamTemplateData,
  prefs: GuidePresentation,
) {
  if (!b.emptyText?.trim()) return "";
  const { field, slot } = b;
  if (field === "speedChain") {
    return source.members.some(
      (m) =>
        m.occupied &&
        !m.yuhunDisabled &&
        (m.fields?.speed || m.fields?.highestStat === "速度最高"),
    )
      ? ""
      : b.emptyText;
  }
  if (field === "summary") {
    if (
      prefs.details === "member" ||
      (prefs.details === "focus" && !prefs.focus?.length)
    )
      return "";
    return guideSummary(source, "original", "full").lines.length
      ? ""
      : b.emptyText;
  }
  const member = source.members[slot!];
  if (!member?.occupied || member.yuhunDisabled || memberSource(source, b))
    return "";
  if (prefs.details === "team" && isPanelField(field)) return "";
  if (field === "speed" && prefs.speed === "chain") return "";
  if (field === "sets" && prefs.suits === "icons" && member.yuhun.length)
    return "";
  if (
    field !== "name" &&
    field !== "sets" &&
    field !== "speed" &&
    prefs.mode !== "original" &&
    prefs.rules?.hidden?.includes(field)
  )
    return "";
  return b.emptyText;
}

// Keep slot alternatives together when the column is too narrow. Only known
// numeric tokens get emphasis. Never use user strings as markup or CSS.
export function displayMarkup(
  b: DisplayBinding,
  value: string,
  highlight?: string,
) {
  const stats = b.field === "mainStats" && value.includes("/");
  const accent =
    highlight &&
    [
      "speedChain",
      "summary",
      "crit",
      "ranges",
      "highestStat",
      "metric",
    ].includes(b.field);
  if (!value || (!stats && !accent)) return;
  const prefix = b.prefix ?? "",
    suffix = b.suffix ?? "";
  const body = value.slice(prefix.length, value.length - suffix.length);
  const escape = (text: string) => guideEscape(text).replace(/\r?\n/g, "<br>");
  const content = stats
    ? body
        .split("/")
        .map(
          (part, i, parts) =>
            '<span style="white-space:nowrap">' +
            escape(part) +
            (i < parts.length - 1 ? "/" : "") +
            "</span>",
        )
        .join("<wbr>")
    : body
        .split(
          /(攻击最高|生命最高|速度最高|暴伤最高|防御最高|满暴|建议|[≥≤=]?\d+(?:\.\d+)?(?:–\d+(?:\.\d+)?)?(?:%|w|暴)?)/g,
        )
        .map((part, index) =>
          index % 2 === 0
            ? escape(part)
            : '<span style="color:' +
              highlight +
              ';font-weight:700">' +
              escape(part) +
              "</span>",
        )
        .join("");
  return (
    '<p data-flow-display="1">' +
    escape(prefix) +
    content +
    escape(suffix) +
    "</p>"
  );
}
