import type { GuidePresentation, TeamTemplate } from "@/types/teamTemplate";
import type { LinkedEntry, LinkedRole } from "@/utils/linkedTeams";

/** Decoded display data only. Raw codes, files and network state stay out of the project. */
export interface DojoEntry extends Omit<LinkedEntry, "code"> {
  id: string;
  role: LinkedRole;
  filename?: string;
  fingerprint?: string;
  /** Includes the four-module quiet zone on each side. */
  qrModules?: number;
}

/** Older files with a dojo field always use the dojo layout. */
export interface DojoProject {
  layout?: "portrait" | "cover" | "dojo";
  /** Legacy dojo projects without this field use pagination. */
  dojoLayout?: "long" | "pages";
  customTemplate?: TeamTemplate;
  version: 1;
  entries: DojoEntry[];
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
  side?: "before" | "after";
}
