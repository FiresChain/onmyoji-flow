import type { DojoProject } from "./dojo";
import type { BuildChoice } from "@/utils/buildChoices";

/** A selection in the active project. Slot 0 is the onmyoji, candidate 0 the first choice. */
export interface GameTarget {
  entryId: string;
  lineupId?: string;
  slot?: number;
  candidate?: number;
  field?:
    | "condition"
    | "label"
    | "operations"
    | "build"
    | "skill"
    | "portrait"
    | "name"
    | "gear"
    | "lineup"
    | "entry";
}

/** The controls belong to this exact physical layer, even when the same
 * underlying asset appears in several places on the sheet. */
export interface ElementBinding {
  id: string;
  assetAction?: { label: string; pick: () => void };
}

export interface GamePick {
  name: string;
  avatar?: string;
  buildKey?: string;
  summary?: string;
}

export interface GameLineupView {
  kind: "text" | "code" | "regular";
  label: string;
  condition: string;
  operations: string;
  hands: GamePick[][];
  lines: { id: string; label: string }[];
  canEditAlternatives: boolean;
}

export type GameBuildChoice = BuildChoice & { heroId?: number };
export type GameEdit =
  | { type: "replace"; name: string; buildKey?: string }
  | {
      type: "text";
      field: "label" | "condition" | "operations";
      value: string;
    };
export type GameEditContext = {
  target: GameTarget;
  edit: GameEdit | { type: "equipment"; assetNodeId?: string };
};
export type GameUpdate = { project: DojoProject; target: GameTarget };
