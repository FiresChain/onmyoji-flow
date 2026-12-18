export const formationStats = [
  { id: "speed", label: "速度", percentage: false },
  { id: "crit", label: "暴击", percentage: true },
  { id: "critDamage", label: "暴击伤害", percentage: true },
  { id: "attack", label: "攻击", percentage: false },
  { id: "hp", label: "生命", percentage: false },
  { id: "defense", label: "防御", percentage: false },
  { id: "effectHit", label: "效果命中", percentage: true },
  { id: "effectResist", label: "效果抵抗", percentage: true },
];

export type FormationRange = {
  stat: string;
  percentage: boolean;
  min: number | "";
  max: number | "";
};

export function formationRangeLabel({ stat, percentage }: FormationRange) {
  return (
    (formationStats.find(({ id }) => id === stat)?.label ?? stat) +
    (percentage ? "（%）" : "")
  );
}
