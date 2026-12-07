import type { GraphDocument, GraphNode, RootDocument } from "@/ts/schema";

export type TemplateAssetRole = "main" | "yuhun" | "skill";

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

export type TemplateBinding =
  /** Intentionally omitted from generated formations; retained for later rebinding. */
  | { kind: "hidden" }
  | { kind: "fixed" }
  | { kind: "asset"; slot: number; role: TemplateAssetRole; index: number }
  | { kind: "assetName"; ownerId: string }
  | { kind: "text"; field: "teamName" | "teamDescription" }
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
 * A shikigami layout can either retain five independently designed members or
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
}

export interface TeamTemplateBundle {
  kind: "onmyoji-flow-team-template-bundle";
  version: 1;
  templates: TeamTemplate[];
}

export type TemplateAsset = NonNullable<
  GraphNode["properties"]["selectedAsset"]
>;

export interface TeamTemplateData {
  teamName: string;
  teamDescription: string;
  teamCode: string;
  members: {
    occupied: boolean;
    main: TemplateAsset | null;
    yuhun: TemplateAsset[];
    skill: TemplateAsset[];
  }[];
}

export interface TeamTemplateImport {
  root: RootDocument;
  data: TeamTemplateData;
}
