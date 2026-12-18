import type { GuidePresentation, TeamTemplate } from "@/types/teamTemplate";
import type { LinkedEntry, LinkedRole } from "@/utils/linkedTeams";

/** Decoded display data only. Raw codes, files and network state stay out of the project. */
export interface DojoEntry extends Omit<LinkedEntry, "code"> {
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
  order?: { battle: string[]; config: string[]; starts?: string[] };
  layout?: "portrait" | "cover" | "dojo";
  /** Legacy dojo projects without this field use pagination. */
  dojoLayout?: "long" | "pages";
  customTemplate?: TeamTemplate;
  version: 1;
  entries: DojoEntry[];
  /** Free-text entries share the same layout, theme and canvas as decoded teams. */
  guide?: import("@/utils/guideLab/guideProject").GuideProject;
  theme: string;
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
