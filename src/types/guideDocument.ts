import type { FormationBuild } from "./formationBuild";
import type { DojoProject } from "./dojo";
import type { GuideGameDetails } from "@/utils/guideGameAdapter";
import type { GuideDraft } from "@/utils/guideLab/draft";

/** Numeric game ids and names not yet in the catalog are both valid identities. */
export interface GuideCandidate {
  id?: number;
  name?: string;
  /** Explicit link to a config. Inline builds represent the lineup's own equipment. */
  buildId?: string;
  build?: FormationBuild;
  skills?: { id: number; level: number }[];
  yuhunSetGroups?: number[][];
  twoPieceEffectIds?: number[];
}

export interface GuideLineup {
  id: string;
  label?: string;
  picks: GuideCandidate[][];
  onmyoji: GuideCandidate[];
  game?: GuideGameDetails;
}

export interface GuideMatchupRecord {
  id: string;
  condition: string;
  operations: string[];
  lineups: GuideLineup[];
}

export interface GuideConfigMember extends GuideCandidate {
  key: string;
  slot: number;
  alternatives?: GuideCandidate[];
}

export interface GuideConfigGroup {
  id: string;
  title?: string;
  members: GuideConfigMember[];
  game?: GuideGameDetails;
}

/** The order of records is the display order, independent of how they were added. */
export interface GuideDocument extends Omit<
  DojoProject,
  "version" | "entries" | "guide" | "order" | "layout"
> {
  version: 3;
  layout: "dojo";
  matchups: GuideMatchupRecord[];
  configs: GuideConfigGroup[];
  onmyoji: (GuideDraft["onmyoji"][number] & { id: string })[];
  unresolved: { id: string; text: string }[];
  importInfo?: {
    id: string;
    title: string;
    theme: string;
    /** Only needed until replacing the old text-only drawing on its first edit. */
    legacyNotes?: {
      id: string;
      count: number;
      operations: string[];
      changes: GuideDraft["matchups"][number]["changes"];
      keys: string[];
    }[];
  };
}

export type TeamOutput = GuideDocument | DojoProject;
