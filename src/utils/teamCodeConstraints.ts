import { formationStats } from "./formationStats";
import type { FormationBuild } from "@/types/formationBuild";
import type { TemplateMemberField } from "@/types/teamTemplate";
import {
  formationMainPositions,
  formationMainStatChoices,
  mainStatLabel,
  metricLabel,
} from "@/utils/formationDictionary";

/** The decoder assigns a slot and always supplies both ends of each interval. */
export interface DecodedTarget extends Omit<
  FormationBuild,
  "id" | "wording" | "notes" | "suitChoices"
> {
  entityIndex: number;
  shikigamiId: number;
  suitRequirements?: (NonNullable<
    FormationBuild["suitRequirements"]
  >[number] & { name: string })[];
  metricId: number;
  targetScore: number | null;
  ranges?: Required<NonNullable<FormationBuild["ranges"]>[number]>[];
  highestStat: string | null;
}

const PANEL_STAT_NAMES = new Map(
  formationStats.map(({ id, label }) => [id, label]),
);
const PERCENT_STATS = new Set(
  formationStats.filter((s) => s.percentage).map((s) => s.id),
);

const nonnegativeNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0;

const formatMainStats = (mainStats: DecodedTarget["mainStats"]) => {
  if (!mainStats) return undefined;
  const positions = formationMainPositions.map((position) => {
    const choices = mainStats[position];
    if (!Array.isArray(choices) || !choices.length) return "X";
    const labels = [...new Set(choices)].map((key) =>
      mainStatLabel(position, key),
    );
    if (labels.includes(undefined)) return undefined;
    // Game exports encode unrestricted slots as the full legal set.
    if (labels.length === formationMainStatChoices[position].length) return "X";
    const label = labels.join("/");
    return position !== 6 && labels.length > 1 ? `（${label}）` : label;
  });
  if (
    positions.includes(undefined) ||
    positions.every((value) => value === "X")
  )
    return undefined;
  return positions.join("");
};

// The decoder reports percent *ranges* in points but extra attributes as
// ratios. They are calculation inputs, never thresholds for the player.
const bonusRatio = new Intl.NumberFormat("en-US", {
  style: "percent",
  useGrouping: false,
  maximumFractionDigits: 12,
});
const bonusNames = {
  attackPercent: "攻击加成",
  attack: "固定攻击",
  crit: "暴击",
  critDamage: "暴击伤害",
};
function calculationBonus(target: DecodedTarget) {
  if (target.yuhunConfigEnabled !== true || !target.extraAttributes) return "";
  const parts = (
    Object.keys(bonusNames) as (keyof typeof bonusNames)[]
  ).flatMap((key) => {
    const value = target.extraAttributes?.[key];
    if (!nonnegativeNumber(value) || value === 0) return [];
    return [
      bonusNames[key] +
        " +" +
        (key === "attack" ? String(value) : bonusRatio.format(value)),
    ];
  });
  return parts.length ? "计算加成　" + parts.join("、") : "";
}

export const formatShikigamiConstraints = (
  target: DecodedTarget,
): Partial<Record<TemplateMemberField, string>> => {
  const fields: Partial<Record<TemplateMemberField, string>> = {};
  const bonus = calculationBonus(target);
  if (bonus) fields.bonus = bonus;
  const mainStats = formatMainStats(target.mainStats);
  if (mainStats) fields.mainStats = mainStats;

  const metric = metricLabel(target.metricId);
  if (metric) {
    const score = target.targetScore;
    fields.metric =
      nonnegativeNumber(score) && score > 0 ? `${metric} ≥${score}` : metric;
  }

  const highestStat = PANEL_STAT_NAMES.get(target.highestStat ?? "");
  if (highestStat) fields.highestStat = `${highestStat}最高`;

  const ranges: string[] = [];
  for (const range of Array.isArray(target.ranges) ? target.ranges : []) {
    const name = PANEL_STAT_NAMES.get(range?.stat);
    if (
      !name ||
      !nonnegativeNumber(range.min) ||
      !nonnegativeNumber(range.max) ||
      range.min > range.max ||
      range.percentage !== PERCENT_STATS.has(range.stat)
    )
      continue;
    const limits =
      range.min === range.max ? `=${range.min}` : `${range.min}–${range.max}`;
    const label = `${name} ${limits}${range.percentage ? "%" : ""}`;
    if (range.stat === "speed") fields.speed = label;
    else ranges.push(label);
  }
  if (ranges.length) fields.ranges = ranges.join("\n");
  return fields;
};
