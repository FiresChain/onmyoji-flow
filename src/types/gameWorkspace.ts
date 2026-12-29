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
