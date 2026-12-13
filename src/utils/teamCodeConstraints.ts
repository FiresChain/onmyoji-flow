import type { TemplateMemberField } from "@/types/teamTemplate";

export interface DecodedTarget {
  entityIndex: number;
  shikigamiId: number;
  yuhunConfigEnabled: boolean | null;
  suitRequirements?: {
    suitId?: number;
    effectId?: number;
    name: string;
    count?: number;
  }[];
  mainStats?: Partial<Record<2 | 4 | 6, string[]>>;
  metricId: number;
  targetScore: number | null;
  ranges?: { stat: string; min: number; max: number; percentage: boolean }[];
  highestStat: string | null;
  extraAttributes?: Partial<
    Record<"attackPercent" | "attack" | "crit" | "critDamage", number>
  >;
}

// Public metric IDs follow onmyoji-yuhun's TEAM_METRIC_NAMES.
const METRIC_NAMES = new Map([
  [1, "伤害输出"],
  [2, "效果命中"],
  [3, "效果抵抗"],
  [4, "生命"],
  [5, "攻击"],
  [6, "防御"],
  [7, "速度"],
  [8, "暴击"],
  [9, "暴击伤害"],
  [10, "治疗量"],
  [11, "命抗双修"],
  [12, "防御输出"],
]);
const MAIN_STAT_NAMES = new Map([
  ["attackPercent", "攻"],
  ["hpPercent", "生"],
  ["defensePercent", "防"],
  ["speed", "速"],
  ["effectHit", "命"],
  ["effectResist", "抗"],
  ["crit", "暴"],
  ["critDamage", "爆伤"],
]);
const COMMON_MAIN_STATS = ["attackPercent", "hpPercent", "defensePercent"];
const ALLOWED_MAIN_STATS = {
  2: [...COMMON_MAIN_STATS, "speed"],
  4: [...COMMON_MAIN_STATS, "effectHit", "effectResist"],
  6: [...COMMON_MAIN_STATS, "crit", "critDamage"],
};

const PANEL_STAT_NAMES = new Map([
  ["effectResist", "效果抵抗"],
  ["crit", "暴击"],
  ["attack", "攻击"],
  ["effectHit", "效果命中"],
  ["hp", "生命"],
  ["critDamage", "暴击伤害"],
  ["speed", "速度"],
  ["defense", "防御"],
]);
const PERCENT_STATS = new Set([
  "effectResist",
  "crit",
  "effectHit",
  "critDamage",
]);

const nonnegativeNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0;

const formatMainStats = (mainStats: DecodedTarget["mainStats"]) => {
  if (!mainStats) return undefined;
  const positions = ([2, 4, 6] as const).map((position) => {
    const choices = mainStats[position];
    if (!Array.isArray(choices) || !choices.length) return "X";
    const allowed = ALLOWED_MAIN_STATS[position];
    const unique = [...new Set(choices)];
    if (unique.some((choice) => !allowed.includes(choice))) return undefined;
    // Game exports encode unrestricted slots as the full legal set.
    if (unique.length === allowed.length) return "X";
    const label = unique.map((choice) => MAIN_STAT_NAMES.get(choice)).join("/");
    return position !== 6 && unique.length > 1 ? `（${label}）` : label;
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

  const metric = METRIC_NAMES.get(target.metricId);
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
