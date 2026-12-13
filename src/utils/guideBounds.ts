import panels from "@/data/guidePanelStats.json";
import type { TemplateAsset } from "@/types/teamTemplate";

export function guideHeroId(main?: TemplateAsset | null) {
  return main?.library === "shikigami"
    ? /^(?:shikigami:)?(\d+)$/.exec(main.assetId)?.[1]
    : undefined;
}

type Panel = (typeof panels)[keyof typeof panels];
const byId: Readonly<Record<string, Panel>> = panels;

// These are observed editor range endpoints, not achievable build targets.
// Do not extrapolate a sparse upper bound to unrelated base stats.
function bounds(
  panel: Panel,
  stat: string,
  id: string,
): [number, number?] | undefined {
  switch (stat) {
    case "攻击":
      return [panel.attack, panel.attack + 18000];
    case "生命":
      return [panel.hp, panel.hp + 75000];
    case "防御":
      return [panel.defense, panel.defense + 2800];
    case "暴击":
      return [panel.crit, panel.crit + 208];
    case "暴伤":
      return [
        panel.critDamage,
        id === "372" && panel.critDamage === 165 ? 432 : undefined,
      ];
    case "效果命中":
      return [panel.effectHit, panel.effectHit === 0 ? 238 : undefined];
    case "效果抵抗":
      return [panel.effectResist, panel.effectResist === 0 ? 238 : undefined];
    default:
      return undefined;
  }
}

// Only accept canonical formatted range lines, never comments, score metrics,
// calculation bonuses, equalities or arbitrary numbers from the design.
export function compactPanelRange(line: string, main?: TemplateAsset | null) {
  const id = guideHeroId(main);
  const panel = id && byId[id];
  if (!panel || !id) return line;
  const match =
    /^(攻击|生命|防御|暴击|暴伤|效果命中|效果抵抗) (\d+(?:\.\d+)?)–(\d+(?:\.\d+)?)(%?)$/.exec(
      line,
    );
  if (!match) return line;
  const [, stat, lo, hi, unit] = match;
  if (
    (unit === "%") !==
    ["暴击", "暴伤", "效果命中", "效果抵抗"].includes(stat)
  )
    return line;
  const range = bounds(panel, stat, id);
  if (!range || !(Number(lo) < Number(hi))) return line;
  // Only round the *reference*, never the submitted limits or a nearby cap.
  const lower = Number(lo) === Number(range[0].toFixed(1));
  const upper =
    range[1] !== undefined && Number(hi) === Number(range[1].toFixed(1));
  if (lower && upper) return "";
  if (lower) return stat + " ≤" + hi + unit;
  if (upper) return stat + " ≥" + lo + unit;
  return line;
}
