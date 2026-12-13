import type { GraphDocument } from "@/ts/schema";
import type {
  FocusField,
  GuidePresentation,
  TeamTemplateData,
} from "@/types/teamTemplate";
import { normalizeGuideRules } from "./guideRules";
import { isBrief } from "./briefLayout";

export const DEFAULT_FOCUS: readonly FocusField[] = [
  "highestStat",
  "metric",
  "ranges",
  "crit",
];

const choices = {
  mode: ["suggested", "exact", "original"],
  names: ["short", "full"],
  suits: ["text", "icons", "both"],
  details: ["member", "team", "focus", "both"],
  speed: ["both", "chain"],
} as const;

export function validatePresentation(value: unknown): GuidePresentation {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("模板展示设置无效");
  const prefs: GuidePresentation = {};
  for (const key of Object.keys(choices) as (keyof typeof choices)[]) {
    if (!Object.prototype.hasOwnProperty.call(value, key)) continue;
    const option = (value as Record<string, unknown>)[key];
    if (
      typeof option !== "string" ||
      !(choices[key] as readonly string[]).includes(option)
    )
      throw new Error("模板展示设置无效：" + key);
    Object.assign(prefs, { [key]: option });
  }
  if ("focus" in value) {
    const list = value.focus;
    if (
      !Array.isArray(list) ||
      list.some((k) => !DEFAULT_FOCUS.includes(k)) ||
      new Set(list).size !== list.length
    )
      throw new Error("模板重点字段或顺序无效");
    prefs.focus = [...list];
  }
  if ("rules" in value) {
    const rules = normalizeGuideRules(value.rules);
    if (rules) prefs.rules = rules;
  }
  return prefs;
}

export function guideCapabilities(graph: GraphDocument) {
  const bindings = graph.nodes.map((n) => n.properties.templateBinding);
  const free = bindings.some((b) => b?.kind === "display");
  const brief = isBrief(graph);
  const hasSummary = bindings.some(
    (b) =>
      (b?.kind === "guide" || b?.kind === "display") && b.field === "summary",
  );
  const fields = new Set<string>();
  for (const b of bindings) {
    if (b?.kind === "display" || b?.kind === "memberText") {
      fields.add(b.field);
      if (b.kind === "memberText" && b.field === "ranges") fields.add("crit");
    }
    if (b?.kind === "teamQr") fields.add("qr");
    if (
      (b?.kind === "text" && b.field === "teamDescription") ||
      (b?.kind === "guide" && b.field === "note")
    )
      fields.add("note");
  }
  if (hasSummary)
    for (const field of [...DEFAULT_FOCUS, "bonus"]) fields.add(field);
  const hasDetails = bindings.some(
    (b) =>
      (b?.kind === "memberText" || b?.kind === "display") &&
      isPanelField(b.field),
  );
  const written = new Set(
    bindings.flatMap((b) =>
      (b?.kind === "guide" && b.field === "build" && !b.decoration && b.slot) ||
      ((b?.kind === "memberText" || b?.kind === "display") &&
        b.field === "sets" &&
        b.slot !== undefined)
        ? [b.slot]
        : [],
    ),
  );
  const mains = new Set(
    graph.nodes
      .filter((n) => {
        const b = n.properties.templateBinding;
        return (
          b?.kind === "asset" &&
          b.role === "main" &&
          b.slot > 0 &&
          n.properties.assetName?.visible !== false
        );
      })
      .map((n) => n.id),
  );
  return {
    free,
    fields,
    brief,
    hasDetails,
    hasSummary,
    names:
      hasSummary ||
      bindings.some(
        (b) =>
          b?.kind === "display" &&
          ((b.field === "name" && b.slot !== 0) || b.field === "speedChain"),
      ) ||
      bindings.some((b) => b?.kind === "assetName" && mains.has(b.ownerId)),
    suits: bindings.some(
      (b) => b?.kind === "asset" && b.role === "yuhun" && written.has(b.slot),
    ),
    details: hasSummary && (hasDetails || free),
    rules: brief || free,
    focus: hasSummary && (free || (brief && hasDetails)),
    speed:
      bindings.some(
        (b) =>
          (b?.kind === "guide" && b.field === "speed" && !b.decoration) ||
          (b?.kind === "display" && b.field === "speedChain"),
      ) &&
      bindings.some(
        (b) =>
          (b?.kind === "memberText" || b?.kind === "display") &&
          b.field === "speed",
      ),
    mode: bindings.some(
      (b) =>
        b?.kind === "display" ||
        b?.kind === "guide" ||
        (b?.kind === "memberText" &&
          b.field !== "skills" &&
          b.field !== "speed"),
    ),
    suggested:
      free ||
      hasSummary ||
      bindings.some(
        (b) =>
          (b?.kind === "guide" && b.field === "speed") ||
          (b?.kind === "memberText" && b.field === "ranges"),
      ),
  };
}

export function resolvePresentation(
  graph: GraphDocument,
  pref: GuidePresentation = {},
): Required<Omit<GuidePresentation, "speed" | "focus" | "rules">> &
  Pick<GuidePresentation, "speed" | "focus" | "rules"> {
  const c = guideCapabilities(graph);
  const rules = c.rules && normalizeGuideRules(pref.rules);
  if (rules && !c.brief) delete rules.order;
  const independent = c.free && !c.brief;
  const details = !c.details
    ? "member"
    : c.focus && pref.details === "focus"
      ? "focus"
      : !c.hasDetails || pref.details === "team"
        ? "team"
        : independent && pref.details !== "member"
          ? "both"
          : "member";
  return {
    ...(rules && Object.keys(rules).length ? { rules } : {}),
    mode: !c.mode
      ? "original"
      : !c.suggested && pref.mode !== "original"
        ? "exact"
        : (pref.mode ?? "suggested"),
    names: c.names ? (pref.names ?? (independent ? "short" : "full")) : "full",
    suits: c.suits ? (pref.suits ?? "both") : "text",
    details,
    ...(details === "focus"
      ? { focus: [...(pref.focus ?? DEFAULT_FOCUS)] }
      : {}),
    ...(c.speed && pref.speed ? { speed: pref.speed } : {}),
  };
}

export const isPanelField = (field: string) =>
  field === "crit" ||
  field === "metric" ||
  field === "ranges" ||
  field === "highestStat" ||
  field === "bonus";

// Text can be omitted only when the entire requirement is represented by
// visible icon bindings. Mixed alternatives and two-piece effects stay legible.
export function guideSoulDisplay(
  graph: GraphDocument,
  data: TeamTemplateData,
  style: GuidePresentation["suits"],
) {
  const written = new Set<number>();
  const bound = new Map<number, Set<number>>();
  for (const node of graph.nodes) {
    const b = node.properties.templateBinding;
    if (b?.kind === "asset" && b.role === "yuhun") {
      if (!bound.has(b.slot)) bound.set(b.slot, new Set());
      bound.get(b.slot)!.add(b.index);
    } else if (
      ((b?.kind === "memberText" || b?.kind === "display") &&
        b.field === "sets" &&
        b.slot !== undefined) ||
      (b?.kind === "guide" && b.field === "build" && !b.decoration && b.slot)
    ) {
      written.add(b.slot);
    }
  }
  const showIcon = (slot: number, index: number) => {
    const m = data.members[slot];
    const asset = m?.yuhun[index];
    if (!m?.occupied || !asset) return false;
    if (!written.has(slot)) return true;
    if (m.yuhunDisabled || style === "text") return false;
    if (!m.fields?.sets)
      return asset.assetId !== "yuhun:300000" && !!asset.avatar;
    return !!asset.avatar && asset.name === m.fields.sets.split("\n")[index];
  };
  const iconsOnly = new Set<number>();
  if (style === "icons") {
    for (const [slot, indices] of bound) {
      const sets = data.members[slot]?.fields?.sets;
      if (
        sets &&
        written.has(slot) &&
        sets.split("\n").every((_, i) => indices.has(i) && showIcon(slot, i))
      )
        iconsOnly.add(slot);
    }
  }
  return { showIcon, iconsOnly };
}
