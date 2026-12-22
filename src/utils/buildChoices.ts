import {
  getAssetDataSource,
  type DisplayAssetRecord,
} from "@/configs/assetCatalog";
import { suitThumbnails } from "./guideInlineAssets";
import type { DojoEntry } from "@/types/dojo";
import type { TeamBuildRef } from "./linkedTeams";
import {
  entryConfigEnabled,
  entryTarget,
  fullSuitId,
  teamEntrySuitGroups,
  type TeamEntrySource,
} from "./teamEntryEdit";
import { resolveTeamCodeFormation } from "./teamCodeProjection";
import { speedMembers } from "./guideSpeed";
import { effectAsset } from "./yuhunEffects";

type SuitIcon = { name: string; avatar?: string };
type SuitGroup = {
  count: 2 | 4;
  options: (SuitIcon & { separator?: "/" | ">" })[];
};
type SuitThumbnail = {
  suit: SuitIcon;
  pair?: SuitIcon;
  separator?: "/" | ">" | "+";
};

export type BuildChoice = {
  key: string;
  name: string;
  avatar?: string;
  suits?: SuitThumbnail[];
  position?: number;
  summary: string;
};
export type GuideConfigChoice = BuildChoice & {
  rarity?: string;
  master?: boolean;
  empty?: boolean;
  group: { id: string; title: string; imported?: boolean; edited?: boolean };
};

export type DojoBuildChoice = BuildChoice & {
  heroId: number;
  ref: TeamBuildRef;
};

function suitDisplay(groups: SuitGroup[]) {
  const summary = groups
    .map(({ options }) => {
      const label = options
        .map(
          ({ name, separator }, index) =>
            (index ? ` ${separator ?? "/"} ` : "") + name,
        )
        .join("");
      return options.length > 1 && groups.length > 1 ? `(${label})` : label;
    })
    .join(" + ");
  const main = groups.find(({ count }) => count === 4);
  const pair = groups.find(({ count }) => count === 2);
  const suits: SuitThumbnail[] =
    groups.length === 2 &&
    main?.options.length === 1 &&
    pair?.options.length === 1
      ? [{ suit: main.options[0], pair: pair.options[0] }]
      : groups.flatMap(({ options }, group) =>
          options.map((suit, index) => ({
            suit,
            separator: index
              ? (suit.separator ?? "/")
              : group
                ? "+"
                : undefined,
          })),
        );
  return {
    summary,
    suits: suits.some(({ suit, pair }) => suit.avatar || pair?.avatar)
      ? suits
      : [],
  };
}

export function textBuildSuits(
  sets: string,
  twoPiece: string | null,
  catalog: DisplayAssetRecord[],
) {
  const labels = (value: string) =>
    value
      .split(/[+＋]/u)
      .map((label) => label.trim())
      .filter(Boolean);
  const main = labels(sets);
  const groups: SuitGroup[] = [
    ...(main.length ? main : [""]).map(
      (label, index): SuitGroup => ({
        count: index ? 2 : 4,
        options: suitThumbnails(label, catalog, index > 0),
      }),
    ),
    ...labels(twoPiece ?? "").map(
      (label): SuitGroup => ({
        count: 2,
        options: suitThumbnails(label, catalog, true),
      }),
    ),
  ];
  const display = suitDisplay(groups.filter(({ options }) => options.length));
  return sets.trim() || twoPiece?.trim()
    ? display
    : { ...display, summary: "" };
}

export function dojoBuildChoices(
  entries: Pick<DojoEntry, "id" | "role" | "source" | "title">[],
): DojoBuildChoice[] {
  if (!entries.some((entry) => entry.role === "config")) return [];
  const catalog = new Map(
    getAssetDataSource("yuhun", "zh").map((item) => [Number(item.id), item]),
  );
  return entries.flatMap((entry) => {
    if (entry.role !== "config") return [];
    const source = entry.source as TeamEntrySource;
    const team = resolveTeamCodeFormation(source);
    const speeds = speedMembers({ ...team, teamCode: "" }, (name) => name);
    return team.members.flatMap((member, slot) => {
      const heroId = source.formation.members[slot].id;
      if (!heroId || !member.main || !entryConfigEnabled(source, slot))
        return [];
      const target = entryTarget(source, slot);
      if (!target?.yuhunConfigEnabled) return [];
      const speed = speeds.find((item) => item.slot === slot);
      const score =
        target.metricId === 7 && Number.isFinite(target.targetScore)
          ? (target.targetScore ?? 0)
          : 0;
      const lower = Math.max(
        score,
        speed && !speed.defaultLower ? (speed.min ?? 0) : 0,
      );
      const groups: SuitGroup[] = teamEntrySuitGroups(source, slot).flatMap(
        ({ ids, count }) => {
          const options = [...new Set(ids)].flatMap((id) => {
            if (!Number.isSafeInteger(id) || id <= 0) return [];
            const suit = catalog.get(id);
            const requirement = target.suitRequirements?.find(
              ({ suitId }) => suitId !== undefined && fullSuitId(suitId) === id,
            );
            const name = suit?.name || requirement?.name || `御魂#${id}`;
            return [
              {
                name: count === 2 ? name + "两件套" : name,
                avatar: suit?.avatar,
              },
            ];
          });
          return options.length ? [{ count, options }] : [];
        },
      );
      const effects = source.formation.members[slot].twoPieceEffectIds ?? [];
      for (const id of new Set(effects)) {
        const effect = effectAsset(id);
        if (!effect) continue;
        groups.push({
          count: 2,
          options: [{ name: effect.name + "两件套", avatar: effect.avatar }],
        });
      }
      const hasRequirements = groups.length > 0;
      if (!groups.some(({ count }) => count === 4))
        groups.unshift({
          count: 4,
          options: [{ name: "散件", avatar: catalog.get(300000)?.avatar }],
        });
      const display = suitDisplay(groups);
      return [
        {
          key: entry.id + ":" + slot,
          heroId,
          ref: { entryId: entry.id, slot },
          name: member.main.name,
          avatar: member.main.avatar,
          suits: display.suits,
          summary: [
            lower > 0 ? "速度 ≥" + lower : "",
            hasRequirements ? display.summary : "",
          ]
            .filter(Boolean)
            .join(" · "),
        },
      ];
    });
  });
}
