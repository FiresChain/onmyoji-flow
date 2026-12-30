import type { GuidePresentation, TeamTemplate } from "@/types/teamTemplate";
import type { LinkedEntry, LinkedRole } from "@/utils/linkedTeams";
import type { NodeProperties, NodeStyle } from "@/ts/schema";

// Shared by guide generation, live measurement and workspace restoration.
export const guideHeightLimit = 14000;
export const guideNodeLimit = 1300;

export const longSectionKeys = [
  "cover",
  "description",
  "author",
  "preface",
  "lineups",
  "builds",
  "skills",
  "footer",
] as const;
export const authorFields = [
  "authorAvatar",
  "authorName",
  "authorBio",
] as const;
export type AuthorField = (typeof authorFields)[number];
export const longDetailKeys = [
  ...authorFields,
  "title",
  "counts",
  "tactics",
  "buildNames",
  "requirements",
  "skillUse",
  "pickNames",
  "badges",
  "numbers",
  "buildNotes",
  "skillLevels",
  "lineupTitle",
  "buildsTitle",
  "skillsTitle",
  "codesTitle",
] as const;
export const longTextKeys = [
  "authorName",
  "authorBio",
  "heading",
  "counts",
  "lineups",
  "builds",
  "skills",
  "codes",
  "unresolved",
  "footer",
] as const;
export const longDisplayDefaults = {
  hero: "both",
  soul: "icons",
  master: "both",
  skill: "both",
} as const;
export type LongDisplayMode = "both" | "icons" | "text";
export type LongTextKey = (typeof longTextKeys)[number];
export type LongPageEditKey =
  | Exclude<LongTextKey, "heading">
  | "prefaceHeading"
  | "prefaceText"
  | "authorAvatar";
export type LongPageEdit = {
  dx?: number;
  dy?: number;
  zIndex?: number;
  style?: Partial<NodeStyle>;
  text?: NodeProperties["text"];
  image?: Partial<NonNullable<NodeProperties["image"]>> & {
    plain?: true;
  };
  name?: string;
  visible?: boolean;
  locked?: boolean;
  hiddenBeforeSection?: boolean;
  longMinHeight?: number;
};
export const matchupOperationFontLimit = 6;
export const matchupOperationTones = {
  rose: "#b45467",
  bamboo: "#43846b",
  blue: "#49669f",
} as const;

export type MatchupLayout = {
  spacing?: "tight" | "wide";
  showNames?: boolean;
  showBadges?: boolean;
  operationFontDelta?: number;
  operationTone?: keyof typeof matchupOperationTones;
};
export type LongDetail = (typeof longDetailKeys)[number];
export type LongSection = (typeof longSectionKeys)[number];

/** Decoded display data only. Raw codes, files and network state stay out of the project. */
export interface DojoEntry extends Omit<LinkedEntry, "code"> {
  /** Optional author copy for each regular guide column, scoped to its actual member. */
  columnNotes?: Record<
    number,
    {
      heroId: number;
      name?: string;
      skills?: string;
      sets?: string;
      mainStats?: string;
      metric?: string;
    }
  >;
  id: string;
  role: LinkedRole;
  filename?: string;
  fingerprint?: string;
  /** The displayed formation or targets no longer represent the game QR. */
  edited?: true;
  /** Includes the four-module quiet zone on each side. */
  qrModules?: number;
}

/** Older files with a dojo field always use the dojo layout. */
/** Editable projection for the code tools and external draft exchange.
 * Only regular cards persist this v1 shape. Guides use GuideDocument. */
export interface DojoProject {
  regular?: RegularGuideSettings;
  order?: { battle: string[]; config: string[]; starts?: string[] };
  layout?: "portrait" | "cover" | "dojo";
  /** Legacy dojo projects without this field use pagination. */
  dojoLayout?: "long" | "pages";
  /** New guides use the article layout. Older drawings omit the field. */
  longEdition?: "article";
  longDisplay?: Partial<
    Record<keyof typeof longDisplayDefaults, LongDisplayMode>
  >;
  pendingLongContent?: import("./longContent").PendingLongContent;
  longDetails?: Partial<Record<LongDetail, boolean>>;
  longSections?: Partial<Record<LongSection, boolean>>;
  /** Local overrides for article sections, keyed by the stable matchup ID. */
  matchupLayouts?: Record<string, MatchupLayout>;
  /** Baseline for automatic reflow. Rich text lives only on the canvas. */
  prefaceHeight?: number;
  /** Measured body rows keyed by stable generated text node IDs. Zero collapses an optional field. */
  longBodyHeights?: Record<string, number>;
  longTextHeights?: Partial<Record<LongTextKey, number>>;
  /** User edits to generated long-sheet fields without a corresponding page layer. */
  longPageEdits?: Partial<Record<LongPageEditKey, LongPageEdit>>;
  customTemplate?: TeamTemplate;
  version: 1;
  entries: DojoEntry[];
  /** Free-text entries share the same layout, theme and canvas as decoded teams. */
  guide?: import("@/utils/guideLab/guideProject").GuideProject;
  theme: string;
  byline?: string;
  title: string;
  note: string;
  presentation: GuidePresentation;
  showNames: boolean;
  showSpeed: boolean;
  showQr: boolean;
  /** Fixed origin when appending to an existing drawing. */
  origin?: { x: number; y: number };
}

export type DojoInput = LinkedEntry & { filename?: string };

export const regularSwitches = [
  "cover",
  "preface",
  "title",
  "subtitle",
  "author",
  "authorName",
  "authorBio",
  "authorAvatar",
  "numbers",
  "skills",
  "builds",
  "mainStats",
  "metric",
  "requirements",
  "tactics",
  "footer",
] as const;

export type RegularGuideSettings = Partial<
  Record<(typeof regularSwitches)[number], boolean>
> & {
  master?: "auto" | "text" | "hidden" | "icons" | "both";
  qrPosition?: "right" | "below";
  coverUrl?: string;
  prefaceText?: string;
  footerText?: string;
  authorContent?: { name: string; bio: string; avatar: string };
};

/** A local tree operation. No image, raw code or decoded data enters DataTransfer. */
export interface TeamTransfer {
  fromRoot: string;
  entryId: string;
  toRoot: string;
  role?: LinkedRole;
  anchorId?: string;
  /** A tree row can represent a whole range of text builds. */
  buildGroup?: boolean;
  side?: "before" | "after";
}
