import type { ExtraTheme } from "../themePack";
import { createInk } from "./ink";
import { createMoon } from "./moon";
import { createPalace } from "./palace";
import { createPulse } from "./pulse";
import { createSakura } from "./sakura";
import { createWhite } from "./white";

export const regularExtras: ExtraTheme[] = [];
const designs = {
  "builtin-moon": createMoon,
  "builtin-sakura": createSakura,
  "builtin-ink": createInk,
  "builtin-palace": createPalace,
  "builtin-white": createWhite,
  "builtin-pulse": createPulse,
};

export const originalIds = Object.keys(designs) as (keyof typeof designs)[];
// The continuous guide renders from the whole workspace, unlike a reusable
// single-team card. Keep the standalone card bundle and its IDs unchanged.
export const dreamFlightId = "builtin-dream-flight";
export const regularThemeIds = [dreamFlightId, ...originalIds] as const;
export const isRegularTheme = (id: string) =>
  id === dreamFlightId ||
  isOriginalDesign(id) ||
  regularExtras.some((t) => t.id === id);
export const isOriginalDesign = (id: string) =>
  Object.prototype.hasOwnProperty.call(designs, id) ||
  regularExtras.some((t) => t.id === id && t.base !== "regular-guide");

export function createOriginalTemplates(slots: 6 | 7 = 6) {
  return originalIds.map((id) => designs[id](slots));
}
