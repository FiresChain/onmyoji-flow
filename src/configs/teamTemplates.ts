import {
  createOriginalTemplates,
  isOriginalDesign,
  originalIds,
} from "./originals";

import { regularExtras, recolor, isThemePackLoaded } from "./themePack";
// Use a single catalog for import, the manager, batch rendering and export.
export const DEFAULT_TEAM_TEMPLATE_ID = "builtin-moon";
export const BUILTIN_TEAM_TEMPLATE_IDS = originalIds;
export const isBuiltinTeamTemplate = isOriginalDesign;
export function createBuiltinTeamTemplates(slots: 6 | 7 = 6) {
  const cards = createOriginalTemplates(slots);
  if (!isThemePackLoaded()) return cards;
  for (const t of regularExtras) {
    if (t.base === "regular-guide") continue;
    const card = recolor(cards.find((c) => c.id === t.base)!, t);
    card.id = t.id;
    card.name = t.name;
    const art = card.graph.nodes.find((n) => n.properties.image?.effect)
      ?.properties.image;
    if (art && t.cover) art.url = t.cover;
    cards.push(card);
  }
  return cards;
}
