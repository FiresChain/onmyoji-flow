export const formationMainPositions = [2, 4, 6] as const;
export type FormationMainPosition = (typeof formationMainPositions)[number];

type MainStatDefinition = {
  label: string;
  short: string;
  aliases?: readonly string[];
  legacyShort?: string;
  effectId?: number;
};

// Keys and effect IDs match the team-code encoder. A stat can appear on
// different positions regardless of whether it has a two-piece effect.
const mainStats = {
  attackPercent: {
    label: "攻击加成",
    short: "攻",
    aliases: ["攻击", "攻击%"],
    effectId: 0,
  },
  hpPercent: {
    label: "生命加成",
    short: "生",
    aliases: ["生命", "生命%"],
    effectId: 6,
  },
  defensePercent: {
    label: "防御加成",
    short: "防",
    aliases: ["防御", "防御%"],
    effectId: 7,
  },
  speed: { label: "速度", short: "速" },
  effectHit: { label: "效果命中", short: "命", aliases: ["命中"], effectId: 4 },
  effectResist: {
    label: "效果抵抗",
    short: "抗",
    legacyShort: "抵",
    aliases: ["抵抗"],
    effectId: 5,
  },
  crit: { label: "暴击", short: "暴", aliases: ["暴击率"], effectId: 1 },
  critDamage: {
    label: "暴击伤害",
    short: "爆伤",
    legacyShort: "暴伤",
    effectId: 2,
  },
} satisfies Record<string, MainStatDefinition>;

export type FormationMainStatKey = keyof typeof mainStats;

const commonStats = ["attackPercent", "hpPercent", "defensePercent"] as const;
const keysByPosition = {
  2: [...commonStats, "speed"],
  4: [...commonStats, "effectHit", "effectResist"],
  6: [...commonStats, "crit", "critDamage"],
} as const satisfies Record<
  FormationMainPosition,
  readonly FormationMainStatKey[]
>;

export type FormationMainStatChoice = MainStatDefinition & {
  key: FormationMainStatKey;
};

const mainStatChoices = (
  keys: readonly FormationMainStatKey[],
): readonly FormationMainStatChoice[] =>
  keys.map((key) => ({ key, ...mainStats[key] }));

export const formationMainStatChoices = {
  2: mainStatChoices(keysByPosition[2]),
  4: mainStatChoices(keysByPosition[4]),
  6: mainStatChoices(keysByPosition[6]),
};

const normalize = (text: string) => text.normalize("NFKC").trim();

function matchesStat(stat: FormationMainStatChoice, value: string) {
  return (
    [stat.key, stat.label, stat.short, stat.legacyShort].includes(value) ||
    (stat.aliases?.includes(value) ?? false)
  );
}

export function mainStatFor(position: FormationMainPosition, text: string) {
  const value = normalize(text);
  return formationMainStatChoices[position].find((stat) =>
    matchesStat(stat, value),
  )?.key;
}

export function mainStatLabel(position: FormationMainPosition, key: string) {
  return formationMainStatChoices[position].find((stat) => stat.key === key)
    ?.short;
}

// Stable metric IDs shared by decoded and manually configured targets.
export const formationMetricChoices: readonly {
  id: number;
  label: string;
  aliases?: readonly string[];
}[] = [
  { id: 1, label: "伤害输出", aliases: ["伤害"] },
  { id: 2, label: "效果命中", aliases: ["命中", "命"] },
  { id: 3, label: "效果抵抗", aliases: ["抵抗", "抵", "抗"] },
  { id: 4, label: "生命", aliases: ["生"] },
  { id: 5, label: "攻击", aliases: ["攻"] },
  { id: 6, label: "防御", aliases: ["防"] },
  { id: 7, label: "速度", aliases: ["速", "总速", "总速度"] },
  { id: 8, label: "暴击", aliases: ["暴击率", "暴"] },
  { id: 9, label: "暴击伤害", aliases: ["暴伤", "爆伤"] },
  { id: 10, label: "治疗量", aliases: ["治疗"] },
  { id: 11, label: "命抗双修" },
  { id: 12, label: "防御输出" },
];

export function metricIdFor(text: string | null) {
  if (text === null) return null;
  const value = normalize(text);
  return (
    formationMetricChoices.find(
      ({ label, aliases }) => label === value || aliases?.includes(value),
    )?.id ?? null
  );
}

export function metricLabel(id: number) {
  return formationMetricChoices.find((metric) => metric.id === id)?.label;
}

const twoPieceStats = mainStatChoices(
  Object.keys(mainStats) as FormationMainStatKey[],
).filter((stat) => stat.effectId !== undefined);

export const formationEffectChoices = twoPieceStats
  .map(({ effectId, label }) => [effectId!, label] as const)
  .sort(([a], [b]) => a - b);

// Call only for an explicitly two-piece field, since a bare stat name can
// otherwise describe a metric, a main stat or a panel requirement.
export function effectIdFor(text: string) {
  const value = normalize(text)
    .replace(/\s*(?:两件套|二件套|2\s*件套|2)$/u, "")
    .trim();
  return twoPieceStats.find((stat) => matchesStat(stat, value))?.effectId;
}

export function effectLabel(id: number) {
  return twoPieceStats.find((stat) => stat.effectId === id)?.label;
}
