import type { DisplayAssetRecord } from "@/configs/assetCatalog";
import { formationStats, type FormationRange } from "../formationStats";

type GuideSuit = Extract<DisplayAssetRecord, { library: "yuhun" }>;

// Only a fully recognized, unambiguous list can be edited as suit choices.
export function readGuideSuits(text: string, options: GuideSuit[]) {
  if (!text.trim()) return [];
  const names = new Map<string, GuideSuit | null>();
  for (const suit of options) {
    for (const name of [suit.name, suit.shortName].filter(Boolean)) {
      const known = names.get(name);
      names.set(name, known === undefined || known === suit ? suit : null);
    }
  }
  const choices = [];
  for (const token of text.split(/[/／、]|或/)) {
    const name = token.trim();
    const suit = names.get(name);
    if (!suit) return null;
    choices.push({ id: Number(suit.id), name });
  }
  return choices;
}

const number = String.raw`(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?`;
const floor = new RegExp(`^指标下限(?:≥|>=)(${number})$`, "i");
const interval = new RegExp(`^(${number})(%?)[-~–—至到](${number})(%?)$`, "i");
const threshold = new RegExp(`^(≥|>=|≤|<=|=)(${number})(%?)$`, "i");
const compact = (text: string) => text.normalize("NFKC").replace(/\s/g, "");

export function readGuideMetricFloor(text: string) {
  const match = floor.exec(compact(text));
  const value = match ? Number(match[1]) : NaN;
  return Number.isFinite(value) ? value : null;
}

export function readGuideRange(text: string): FormationRange | null {
  const value = compact(text).replace(
    /^(总速度|总速|速)(?=[:≥≤<>=\d])/,
    "速度",
  );
  for (const { id, label, percentage } of formationStats) {
    if (!value.startsWith(label)) continue;
    const tail = value.slice(label.length).replace(/^:/, "");
    const span = interval.exec(tail);
    if (span && Boolean(span[2] || span[4]) === percentage) {
      const min = Number(span[1]),
        max = Number(span[3]);
      if (Number.isFinite(min) && Number.isFinite(max))
        return { stat: id, percentage, min, max };
    }
    // The extractor preserves phrases such as “速度230+” verbatim.
    // Map only an explicit lower bound, leaving advice and relative text alone.
    const bound = threshold.exec(
      tail
        .replace(/^([\d.]+%?)(?:\+|以上|起)$/, "≥$1")
        .replace(/^(?:至少|不低于|不少于)/, "≥"),
    );
    if (bound && Boolean(bound[3]) === percentage) {
      const amount = Number(bound[2]);
      if (!Number.isFinite(amount)) continue;
      const [operator] = bound[1];
      const min = operator === "≤" || operator === "<" ? "" : amount;
      const max = operator === "≥" || operator === ">" ? "" : amount;
      return { stat: id, percentage, min, max };
    }
  }
  return null;
}

export function formatGuideRange({
  stat,
  percentage,
  min,
  max,
}: FormationRange) {
  const label = formationStats.find(({ id }) => id === stat)?.label ?? stat;
  const unit = percentage ? "%" : "";
  if (min !== "" && max !== "") return `${label} ${min}${unit}–${max}${unit}`;
  if (min !== "") return `${label} ≥ ${min}${unit}`;
  if (max !== "") return `${label} ≤ ${max}${unit}`;
  return "";
}
