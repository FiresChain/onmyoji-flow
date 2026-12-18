/** Public target units: panel percentages are points (100 = 100%).
 * Extra percentage attributes are ratios (0.1 = 10%). Missing bounds are open.
 * Order/slot belongs to the lineup or configuration group, never to the build.
 */
export interface FormationBuild {
  id: string;
  shikigamiId: number | null;
  yuhunConfigEnabled: boolean | null;
  metricId: number | null;
  targetScore?: number | null;
  /** Alternatives for a single set requirement, in the author’s order. */
  suitChoices?: { count: 2 | 4; suits: { suitId: number; name?: string }[] }[];
  suitRequirements?: {
    suitId?: number;
    effectId?: number;
    count?: number;
    name?: string;
  }[];
  mainStats?: Partial<Record<2 | 4 | 6, string[]>>;
  ranges?: { stat: string; percentage: boolean; min?: number; max?: number }[];
  highestStat?: string | null;
  extraAttributes?: Partial<
    Record<"attackPercent" | "attack" | "crit" | "critDamage", number>
  >;
  sixStarOnly?: boolean;
  maxLevelOnly?: boolean;
  scope?: "all" | "unequipped";
  excludeOccupied?: boolean;
  notes?: string[];
  wording?: BuildWording;
}

/** Presentation hints and advice which the numerical game fields cannot express. */
export interface BuildWording {
  metric?: string;
  sets?: string;
  twoPiece?: string;
  suitAliases?: Partial<Record<2 | 4, { suitIds: number[]; text: string }>>;
  twoPieceEffect?: string;
  mainStats?: Partial<Record<2 | 4 | 6, string[]>>;
  requirements?: (
    | { value: string; kind: string }
    | { range: string; value?: string; kind?: "" }
    | { floor: true; value?: string; kind?: "" }
  )[];
  explicitId?: true;
}
