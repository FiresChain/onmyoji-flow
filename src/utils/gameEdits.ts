import type { DojoProject } from "@/types/dojo";
import type {
  GameBuildChoice,
  GameLineupView,
  GamePick,
  GameTarget,
} from "@/types/gameWorkspace";
import { isAssetCatalogLoaded } from "@/configs/assetCatalog";
import { dojoBuildChoices, textBuildSuits } from "./buildChoices";
import { buildIdFromRef, formationCatalog } from "./formationBuildRef";
import { orderedGuideItems } from "./guideOrder";
import { guideBuildSpeed } from "./guideLab/buildSummary";
import { guideHeroKey } from "./guideLab/draft";
import {
  guideEditorAssets,
  guideEditorPortrait,
  type GuideMatchup,
} from "./guideLab/draftEditor";
import { expandLineupMatchup } from "./guideLab/lineupEditor";
import { type DojoAlternative } from "./linkedTeams";
import { createTeamEntryDraft, type TeamEntryDraft } from "./teamEntryEdit";
import {
  createTeamCodePortraitResolver,
  resolveTeamCodeFormation,
} from "./teamCodeProjection";

type TextLineup = GuideMatchup["base"][number];
type TextPick = { name: string; key: string | null };
type BuildChoice = GameBuildChoice & { entryId: string; textIndex?: number };
type Assets = ReturnType<typeof guideEditorAssets>;

function uniqueIndex<T>(items: readonly T[], matches: (item: T) => boolean) {
  const first = items.findIndex(matches);
  return first < 0 || items.some((item, i) => i > first && matches(item))
    ? -1
    : first;
}

function choices(project: DojoProject, assets: Assets): BuildChoice[] {
  const guide = project.guide;
  const catalog = formationCatalog();
  const text =
    guide?.draft.builds.flatMap((build, textIndex) => {
      const entryId = guide.keys.builds[textIndex];
      const name = build.hero.trim();
      if (!name || !entryId) return [];
      const display = textBuildSuits(build.sets, build.twoPiece, assets.suits);
      return [
        {
          entryId,
          textIndex,
          key: build.buildId ?? entryId,
          name,
          heroId: catalog.heroId(name),
          avatar: guideEditorPortrait(name, assets.heroes),
          suits: display.suits,
          summary: [guideBuildSpeed(build), display.summary]
            .filter(Boolean)
            .join(" · "),
        },
      ];
    }) ?? [];
  const code = isAssetCatalogLoaded()
    ? dojoBuildChoices(project.entries).map(({ ref, ...choice }) => ({
        ...choice,
        entryId: ref.entryId,
      }))
    : [];
  return orderedGuideItems(
    project,
    "config",
    [...code, ...text],
    (choice) => choice.entryId,
  );
}

export function getGameBuilds(project: DojoProject): GameBuildChoice[] {
  return choices(project, guideEditorAssets()).map(
    ({ entryId: _entryId, textIndex: _textIndex, ...choice }) => choice,
  );
}

function textMatchup(project: DojoProject, target: GameTarget) {
  const guide = project.guide;
  if (!guide) return;
  const matchIndex = uniqueIndex(
    guide.keys.matchups,
    ({ id }) => id === target.entryId,
  );
  const source = guide.draft.matchups[matchIndex];
  const key = guide.keys.matchups[matchIndex];
  if (!source || key.base.length !== source.base.length) return;
  const keys = key.base.slice();
  const matchup = source.changes.length
    ? expandLineupMatchup(source, (_, i) => keys.push(key.changes[i]))
    : source;
  if (keys.some((id) => !id) || new Set(keys).size !== keys.length) return;
  const index =
    target.lineupId === undefined ? 0 : keys.indexOf(target.lineupId);
  if (target.lineupId !== undefined && index < 0) return;
  return { guide, matchIndex, matchup, index, keys };
}

function entryContext(project: DojoProject, target: GameTarget) {
  const entries = project.entries;
  const anchorIndex = uniqueIndex(
    entries,
    (entry) => entry.id === target.entryId,
  );
  const anchor = entries[anchorIndex];
  if (!anchor) return;
  const isBattle = project.layout === "dojo" && anchor.role === "battle";
  const groupId = anchor.matchupId ?? anchor.id;
  const group = isBattle
    ? orderedGuideItems(
        project,
        "battle",
        entries.filter(
          (entry) =>
            entry.role === "battle" &&
            (entry.matchupId ?? entry.id) === groupId,
        ),
        (entry) => entry.id,
      )
    : [anchor];
  const id = target.lineupId ?? anchor.id;
  const index = uniqueIndex(group, (entry) => entry.id === id);
  return index < 0
    ? undefined
    : { group, groupId, index, entry: group[index], isBattle };
}

function textHand(row: TextLineup, slot: number): TextPick[] {
  const names = slot ? row.picks[slot - 1] : row.onmyoji;
  return names.map((name, i) => ({
    name,
    key: row.buildRefs?.[slot]?.[i] ?? null,
  }));
}

function codeHand(draft: TeamEntryDraft, slot: number): DojoAlternative[] {
  const member = draft.source.formation.members[slot];
  if (!member.occupied || !member.id) return [];
  return [
    {
      id: member.id,
      buildRef: draft.buildRefs?.[slot],
      ...(slot === 0 ? { skills: member.skills } : {}),
    },
    ...(draft.alternatives?.[slot] ?? []),
  ];
}

export function getGameLineup(
  project: DojoProject,
  target: GameTarget,
): GameLineupView | undefined {
  const assets = guideEditorAssets();
  const text = textMatchup(project, target);
  const code = entryContext(project, target);
  if (text && code) return;
  const builds = choices(project, assets);
  const heroes = formationCatalog();
  const buildFor = (key: string | undefined) =>
    builds[uniqueIndex(builds, (build) => build.key === key)];
  if (text) {
    const { matchup, index, keys } = text;
    const row = matchup.base[index];
    return {
      kind: "text",
      label: row?.label ?? "",
      condition: matchup.condition,
      operations: matchup.operations.join("\n"),
      hands: row
        ? [0, ...row.picks.map((_, i) => i + 1)].map((slot) =>
            textHand(row, slot).map(({ name, key }) => {
              const buildKey = key?.replace(/^code:/, "");
              const configured = buildFor(buildKey);
              const build =
                configured &&
                sameBuildHero(name, configured, heroes.heroId(name))
                  ? configured
                  : undefined;
              return {
                name,
                avatar:
                  guideEditorPortrait(
                    name,
                    slot ? assets.heroes : assets.masters,
                  ) ?? build?.avatar,
                buildKey,
                summary: build?.summary,
              };
            }),
          )
        : [],
      lines: keys.map((id, i) => ({ id, label: matchup.base[i].label ?? "" })),
      canEditAlternatives: !!row,
    };
  }
  if (code) {
    const { entry, group, isBattle } = code;
    const draft = createTeamEntryDraft(entry);
    const loaded = isAssetCatalogLoaded();
    const resolvePortrait = loaded
      ? createTeamCodePortraitResolver()
      : undefined;
    const display = loaded ? resolveTeamCodeFormation(draft.source) : undefined;
    return {
      kind: project.layout === "dojo" ? "code" : "regular",
      label: entry.title ?? "",
      condition: entry.scene ?? "",
      operations: entry.operation ?? draft.source.formation.teamDescription,
      hands: draft.source.formation.members.map((_, slot) =>
        codeHand(draft, slot).map((pick, i): GamePick => {
          const member =
            i === 0 && display
              ? display.members[slot]
              : resolvePortrait?.(
                  pick.id,
                  slot ? "shikigami" : "onmyoji",
                  pick.skills,
                );
          const buildKey = buildIdFromRef(pick.buildRef);
          const configured = buildFor(
            buildKey ??
              (entry.role === "config" ? entry.id + ":" + slot : undefined),
          );
          const build = configured?.heroId === pick.id ? configured : undefined;
          const summary = slot
            ? [member?.fields?.sets, member?.fields?.speed]
                .filter(Boolean)
                .join(" · ")
            : (member?.skill ?? [])
                .map(({ name }) => name)
                .filter(Boolean)
                .join(" / ");
          return {
            name: member?.main?.name ?? (slot ? "式神#" : "阴阳师#") + pick.id,
            avatar: member?.main?.avatar,
            buildKey: buildKey ?? build?.key,
            summary: build?.summary || summary,
          };
        }),
      ),
      lines: isBattle
        ? group.map(({ id, title }) => ({ id, label: title ?? "" }))
        : [],
      canEditAlternatives: isBattle,
    };
  }
  const guide = project.guide;
  if (
    !guide ||
    (target.lineupId !== undefined && target.lineupId !== target.entryId)
  )
    return;
  const build =
    builds[
      uniqueIndex(
        builds,
        (item) =>
          item.textIndex !== undefined && item.entryId === target.entryId,
      )
    ];
  const masterIndex = uniqueIndex(
    guide.keys.onmyoji,
    (id) => id === target.entryId,
  );
  const master = guide.draft.onmyoji[masterIndex];
  if (!build && !master) return;
  return {
    kind: "text",
    label: build?.name ?? master.name,
    condition: master?.when ?? "",
    operations: "",
    hands: build
      ? [
          [],
          [
            {
              name: build.name,
              avatar: build.avatar,
              buildKey: build.key,
              summary: build.summary,
            },
          ],
        ]
      : [
          [
            {
              name: master.name,
              avatar: guideEditorPortrait(master.name, assets.masters),
              summary: master.skills.join(" / "),
            },
          ],
          [],
        ],
    lines: [],
    canEditAlternatives: false,
  };
}

function sameBuildHero(name: string, build: GameBuildChoice, heroId?: number) {
  return (
    guideHeroKey(name) === guideHeroKey(build.name) ||
    (heroId !== undefined && heroId === build.heroId)
  );
}
