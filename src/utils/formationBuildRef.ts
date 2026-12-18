import {
  getAssetDataSource,
  isAssetCatalogLoaded,
} from "@/configs/assetCatalog";
import type { GuideDocument } from "@/types/guideDocument";
import { guideHeroKey } from "./guideLab/draft";
import { guideName } from "./guidePhrases";
import { readTeamBuildRef, type TeamBuildRef } from "./linkedTeams";

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;

/** Only the legacy code and draft tools need to know which input supplied a build. */
export function buildIdFromRef(ref?: TeamBuildRef) {
  if (!ref) return;
  const { entryId, slot } = ref;
  if (slot === 1 && entryId.startsWith("text-") && uuid.test(entryId.slice(5)))
    return entryId.slice(5);
  return entryId + ":" + slot;
}

export function refFromBuildId(id?: string): TeamBuildRef | undefined {
  if (typeof id !== "string" || !id) return;
  if (uuid.test(id)) return { entryId: "text-" + id, slot: 1 };
  const match = /^([a-zA-Z0-9_-]{1,96}):([1-6])$/.exec(id);
  if (match)
    return readTeamBuildRef({ entryId: match[1], slot: Number(match[2]) });
}

export interface FormationCatalog {
  heroId(name: string): number | undefined;
  suitId(name: string, count?: 2 | 4): number | undefined;
  suitName(id: number): string | undefined;
}

function indexNames() {
  const ids = new Map<string, number | null>();
  return {
    add(name: string, id: number) {
      if (!name || !Number.isSafeInteger(id) || id <= 0) return;
      const old = ids.get(name);
      ids.set(name, old === undefined || old === id ? id : null);
    },
    lookup(name: string) {
      return ids.get(name) ?? undefined;
    },
    has(name: string) {
      return ids.has(name);
    },
  };
}

/** Keep unresolved aliases as text. Never pick one of two matching catalog IDs. */
export function formationCatalog(previous?: GuideDocument): FormationCatalog {
  const heroes = indexNames(),
    aliases = indexNames(),
    suits = indexNames();
  const names = new Map<number, string>();
  const bosses = new Set<number>();
  const savedSuits = indexNames();
  if (isAssetCatalogLoaded()) {
    for (const item of getAssetDataSource("shikigami", "zh")) {
      heroes.add(guideHeroKey(item.name), Number(item.id));
      aliases.add(guideHeroKey(guideName(item.name)), Number(item.id));
    }
    for (const item of getAssetDataSource("yuhun", "zh")) {
      const id = Number(item.id);
      if (
        item.library !== "yuhun" ||
        id <= 300000 ||
        id >= 301000 ||
        !Number.isInteger(id)
      )
        continue;
      if (item.type === "PVE") bosses.add(id);
      suits.add(item.name, id);
      suits.add(item.shortName, id);
      names.set(id, item.name);
    }
  }
  // A removed catalog item must not turn a saved numeric ID back into a
  // guess. Use only the prior document, never data from other workspaces.
  if (previous) {
    const rememberHero = (name?: string, id?: number) => {
      if (!name || !id) return;
      const key = guideHeroKey(name);
      if (!heroes.has(key)) aliases.add(key, id);
    };
    for (const match of previous.matchups)
      for (const lineup of match.lineups)
        for (const hand of lineup.picks)
          for (const pick of hand) rememberHero(pick.name, pick.id);
    for (const group of previous.configs) {
      if (group.game) continue;
      for (const { build, name } of group.members) {
        if (!build) continue;
        rememberHero(name, build.shikigamiId);
        for (const suit of [
          ...(build.suitRequirements ?? []),
          ...(build.suitChoices ?? []).flatMap((choice) => choice.suits),
        ]) {
          if (
            !suit.name ||
            !suit.suitId ||
            !Number.isInteger(suit.suitId) ||
            suit.suitId <= 300000 ||
            suit.suitId >= 301000
          )
            continue;
          if (!names.has(suit.suitId)) names.set(suit.suitId, suit.name);
          savedSuits.add(suit.name, suit.suitId);
        }
        for (const count of [4, 2] as const) {
          const alias = build.wording?.suitAliases?.[count];
          if (!alias) continue;
          const options =
            build.suitChoices?.find((item) => item.count === count)?.suits ??
            build.suitRequirements?.filter(
              (item) => item.count === count && item.suitId !== undefined,
            ) ??
            [];
          const tokens = alias.text
            .split(/[/／、]|或/)
            .map((part) => part.trim());
          if (
            tokens.length === options.length &&
            options.every(
              (option, i) =>
                option.suitId === alias.suitIds[i] && names.has(option.suitId),
            )
          ) {
            options.forEach((option, i) =>
              savedSuits.add(tokens[i], option.suitId),
            );
          }
        }
      }
    }
  }
  return {
    heroId(name) {
      const key = guideHeroKey(name);
      return heroes.has(key) ? heroes.lookup(key) : aliases.lookup(key);
    },
    suitId(name, count) {
      const token = name.trim();
      const id = suits.has(token)
        ? suits.lookup(token)
        : savedSuits.lookup(token);
      return count === 4 && bosses.has(id) ? undefined : id;
    },
    suitName(id) {
      return names.get(id);
    },
  };
}
