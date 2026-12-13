import {
  createOriginalTemplates,
  isOriginalDesign,
  originalIds,
} from "./originals";

// Use a single catalog for import, the manager, batch rendering and export.
export const DEFAULT_TEAM_TEMPLATE_ID = "builtin-moon";
export const BUILTIN_TEAM_TEMPLATE_IDS = originalIds;
export const isBuiltinTeamTemplate = isOriginalDesign;
export const createBuiltinTeamTemplates = createOriginalTemplates;
