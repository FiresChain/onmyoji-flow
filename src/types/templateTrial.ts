import type { TemplateBinding } from "@/types/teamTemplate";

/** View data for an isolated template trial. Never saved with a card. */
export interface TrialFieldEntry {
  id: string;
  slot: number | null;
  field: string;
  label: string;
  value: string;
  original: string;
  visible: boolean;
  reason?: string;
  icon?: string;
  linked: number;
  editable: boolean;
}

export interface TrialFieldPatch {
  binding?: TemplateBinding;
  fontSize?: number;
  color?: string;
  align?: "left" | "center" | "right";
  fontWeight?: number | string;
  verticalAlign?: "top" | "middle" | "bottom";
}
