import type { GraphDocument, GraphNode, RootDocument } from "@/ts/schema";

export type TemplateAssetRole = "main" | "yuhun" | "skill";

export const TEMPLATE_MEMBER_FIELDS = [
  "sets",
  "mainStats",
  "metric",
  "speed",
  "ranges",
  "bonus",
  "highestStat",
  "skills",
] as const;
export type TemplateMemberField = (typeof TEMPLATE_MEMBER_FIELDS)[number];

/**
 * Content and placement are separate: a fixed frame can still move, repeat,
 * or hide with the member or resource it decorates.
 */
export type TemplateElementScope =
  | { kind: "canvas" }
  | { kind: "team" }
  | { kind: "member"; slot: number }
  | {
      kind: "resource";
      slot: number;
      role: TemplateAssetRole;
      index: number;
    };

export const GUIDE_FIELDS = [
  "title",
  "author",
  "section",
  "credit",
  "buff",
  "speed",
  "config",
  "summary",
  "limits",
  "operation",
  "note",
  "skill",
  "action",
  "build",
  "borrow",
  "fire",
  "buffIcons",
] as const;
export type GuideField = (typeof GUIDE_FIELDS)[number];

export const DISPLAY_FIELDS = [
  "name",
  "sets",
  "mainStats",
  "metric",
  "speed",
  "ranges",
  "crit",
  "highestStat",
  "skills",
  "bonus",
  "speedChain",
  "summary",
] as const;
export type DisplayField = (typeof DISPLAY_FIELDS)[number];

/** One independent text box in a creator's layout. No coordinates or code
 * data live in the binding. Multiple boxes may read the same field. */
export interface DisplayBinding {
  kind: "display";
  field: DisplayField;
  slot?: number;
  format?: GuideMode;
  prefix?: string;
  suffix?: string;
  emptyText?: string;
}

export type TemplateBinding =
  | DisplayBinding
  | { kind: "teamQr" }
  | {
      kind: "guide";
      variant?: "qiling";
      field: GuideField;
      slot?: number;
      decoration?: boolean;
    }
  /** Intentionally omitted from generated formations; retained for later rebinding. */
  | { kind: "hidden" }
  | { kind: "fixed" }
  | { kind: "asset"; slot: number; role: TemplateAssetRole; index: number }
  | { kind: "assetName"; ownerId: string }
  | { kind: "text"; field: "teamName" | "teamDescription"; emptyText?: string }
  | { kind: "memberText"; slot: number; field: TemplateMemberField }
  | { kind: "member"; slot: number }
  | { kind: "team" };

export interface TemplateRepeatRule {
  slot: number;
  role: "yuhun" | "skill";
  prototypeNodeId: string;
  stepX: number;
  stepY: number;
}

/**
 * A shikigami layout can either retain independently designed members or
 * repeat one member group across the decoded slots.
 */
export type TemplateMemberLayout =
  | { mode: "expanded" }
  | {
      mode: "repeat";
      prototypeGroupId: string;
      direction: "horizontal" | "vertical";
      gap: number;
    };

export interface TeamTemplate {
  kind: "onmyoji-flow-team-template";
  version: 1;
  id: string;
  name: string;
  graph: GraphDocument;
  repeatRules: TemplateRepeatRule[];
  memberLayout?: TemplateMemberLayout;
  /** Optional author defaults. Older v1 designs retain their original layout. */
  presentation?: GuidePresentation;
}

export interface TeamTemplateBundle {
  kind: "onmyoji-flow-team-template-bundle";
  version: 1;
  templates: TeamTemplate[];
}

export type TemplateAsset = NonNullable<
  GraphNode["properties"]["selectedAsset"]
>;

/** Import-time presentation only. A saved graph contains its materialized text. */
export type GuideMode = "suggested" | "exact" | "original";
export type FocusField = "highestStat" | "metric" | "ranges" | "crit";

export type GuideHiddenField =
  | "mainStats"
  | "metric"
  | "highestStat"
  | "ranges"
  | "crit"
  | "bonus"
  | "skills"
  | "note"
  | "qr";
export type GuideSection = "speed" | "members" | "summary";

/** Reusable author preferences only. Keys are canonical names, never slot IDs. */
export interface GuideRules {
  heroes?: Record<string, string>;
  suits?: Record<string, string>;
  bounds?: "full" | "compact";
  crit?: "numeric" | "short";
  highlight?: string;
  hidden?: GuideHiddenField[];
  order?: GuideSection[];
}

export interface GuidePresentation {
  mode?: GuideMode;
  names?: "full" | "short";
  suits?: "text" | "icons" | "both";
  details?: "member" | "team" | "focus" | "both";
  /** Ordered categories promoted into the brief header. No formation-specific values. */
  focus?: FocusField[];
  speed?: "both" | "chain";
  rules?: GuideRules;
}

export interface TeamTemplateData {
  /** Authored speed order for the whole team, before inferred member speeds. */
  speedChain?: string;
  teamName: string;
  teamDescription: string;
  teamCode: string;
  teamQr?: string;
  members: {
    occupied: boolean;
    yuhunDisabled?: boolean;
    /** Only enabled calculation targets participate in ordered speed bounds. */
    speedTargetEnabled?: boolean;
    main: TemplateAsset | null;
    yuhun: TemplateAsset[];
    /** Verified decoded suit counts for the trial inspector, keyed by assetId. */
    suitCounts?: Record<string, 2 | 4>;
    skill: TemplateAsset[];
    fields?: Partial<Record<TemplateMemberField, string>>;
  }[];
}

export interface TeamTemplateImport {
  root: RootDocument;
  data: TeamTemplateData;
}
