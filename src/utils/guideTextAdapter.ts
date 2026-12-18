import type { FormationBuild } from "@/types/formationBuild";
import { formationStats } from "./formationStats";
import type {
  GuideCandidate,
  GuideConfigGroup,
  GuideDocument,
  GuideLineup,
} from "@/types/guideDocument";
import { BUILD_GROUP_SIZE } from "./guideLab/configGroups";
import type { GuideDraft } from "./guideLab/draft";
import {
  restoreGuideProject,
  type GuideProject,
} from "./guideLab/guideProject";
import { expandLineupMatchup } from "./guideLab/lineupEditor";
import { readTeamBuildRef } from "./linkedTeams";
import {
  formationCatalog,
  buildIdFromRef,
  refFromBuildId,
  type FormationCatalog,
} from "./formationBuildRef";
import { draftFromBuild, normalizeTextBuild } from "./formationText";

type TextRecords = Pick<
  GuideDocument,
  "matchups" | "configs" | "onmyoji" | "unresolved" | "importInfo"
>;
type DraftLineup = GuideDraft["matchups"][number]["base"][number];

function invalid(): never {
  throw new Error("文字攻略条目或标识无效。");
}

// These constraints have no field in the independent AI exchange format.
// Carry only known values across draft edits, never an arbitrary input object.
function preserveTargetOptions(build: FormationBuild, old: FormationBuild) {
  if (
    typeof old.yuhunConfigEnabled === "boolean" ||
    old.yuhunConfigEnabled === null
  )
    build.yuhunConfigEnabled = old.yuhunConfigEnabled;
  if (old.scope === "all" || old.scope === "unequipped")
    build.scope = old.scope;
  if (
    old.highestStat === null ||
    formationStats.some((stat) => stat.id === old.highestStat)
  )
    build.highestStat = old.highestStat;
  for (const key of [
    "sixStarOnly",
    "maxLevelOnly",
    "excludeOccupied",
  ] as const) {
    if (typeof old[key] === "boolean") build[key] = old[key];
  }
  for (const key of [
    "attackPercent",
    "attack",
    "crit",
    "critDamage",
  ] as const) {
    const value = old.extraAttributes?.[key];
    if (typeof value === "number" && Number.isFinite(value) && value >= 0)
      (build.extraAttributes ??= {})[key] = value;
  }
}

function candidate(
  name: string,
  catalog: FormationCatalog,
  ref?: string | null,
): GuideCandidate {
  const id = catalog.heroId(name);
  return {
    name,
    ...(id && { id }),
    ...(ref && { buildId: ref.startsWith("code:") ? ref.slice(5) : ref }),
  };
}

export function textRecords(
  { id, draft, theme, keys }: GuideProject,
  previous?: GuideDocument,
): TextRecords {
  const catalog = formationCatalog(previous);
  const existing = new Map(
    previous?.configs
      .filter((group) => !group.game)
      .flatMap((group) =>
        group.members.map((member) => [member.key, member] as const),
      ),
  );
  const configs: GuideConfigGroup[] = [];
  for (let start = 0; start < draft.builds.length; start += BUILD_GROUP_SIZE) {
    configs.push({
      id: keys.builds[start],
      members: draft.builds
        .slice(start, start + BUILD_GROUP_SIZE)
        .map((row, index) => {
          const key = keys.builds[start + index];
          const build = normalizeTextBuild(row, key, catalog);
          const old = existing.get(key)?.build;
          if (old?.id === build.id && old.shikigamiId === build.shikigamiId)
            preserveTargetOptions(build, old);
          return {
            key,
            slot: index + 1,
            name: row.hero,
            ...(build.shikigamiId && { id: build.shikigamiId }),
            build,
          };
        }),
    });
  }

  return {
    matchups: draft.matchups.map((match, index) => {
      const key = keys.matchups[index];
      const lineupKeys = new Map<DraftLineup, string>();
      const { condition, operations, base } = expandLineupMatchup(
        match,
        (lineup, i) => lineupKeys.set(lineup, key.changes[i]),
      );
      return {
        id: key.id,
        condition,
        operations,
        lineups: base.map(({ label, picks, onmyoji, buildRefs }, i) => ({
          id: lineupKeys.get(base[i]) ?? key.base[i],
          ...(label && { label }),
          picks: picks.map((names, hand) =>
            names.map((name, choice) =>
              candidate(name, catalog, buildRefs?.[hand + 1]?.[choice]),
            ),
          ),
          onmyoji: onmyoji.map((name) => ({ name })),
        })),
      };
    }),
    configs,
    onmyoji: draft.onmyoji.map((row, i) => ({
      ...row,
      skills: [...row.skills],
      id: keys.onmyoji[i],
    })),
    unresolved: draft.unresolved.map((value, i) => ({
      id: keys.unresolved[i],
      text: value,
    })),
    importInfo: { id, title: draft.title, theme },
  };
}

function draftRef(pick: GuideCandidate): string | null {
  // v2 candidates had a source-relative reference, v3 stores the build id.
  const old = (pick as { buildRef?: unknown }).buildRef;
  if (pick.buildId === undefined && old === undefined) return null;
  const id = pick.buildId ?? buildIdFromRef(readTeamBuildRef(old));
  if (!id || !refFromBuildId(id)) invalid();
  return id.includes(":") ? "code:" + id : id;
}

function draftLineup({ label, picks, onmyoji }: GuideLineup): DraftLineup {
  const buildRefs: NonNullable<DraftLineup["buildRefs"]> = {};
  const names = picks.map((choices, hand) => {
    const refs = choices.map(draftRef);
    if (refs.some(Boolean)) buildRefs[hand + 1] = refs;
    return choices.map(({ name }) => name);
  });
  return {
    ...(label && { label }),
    picks: names,
    onmyoji: onmyoji.map(({ name }) => name),
    ...(Object.keys(buildRefs).length && { buildRefs }),
  };
}

/** Build the AI editor's transient view from the same records as the game editor. */
export function textProject(document: GuideDocument): GuideProject | undefined {
  const matchups = document.matchups.flatMap(({ lineups, ...match }) => {
    const rows = lineups.filter(({ game }) => !game);
    return rows.length || !lineups.length ? [{ ...match, lineups: rows }] : [];
  });
  const configs = document.configs.filter(({ game }) => !game);
  const { importInfo, onmyoji, unresolved } = document;
  if (!importInfo) {
    if (
      matchups.length ||
      configs.length ||
      onmyoji.length ||
      unresolved.length
    ) {
      invalid();
    }
    return;
  }
  const members = configs.flatMap(({ id, members }) => {
    if (id !== members[0]?.key || members.length > BUILD_GROUP_SIZE) invalid();
    return members;
  });
  const catalog = formationCatalog();
  const referenced = new Set(
    matchups.flatMap((match) =>
      match.lineups.flatMap((row) =>
        row.picks.flatMap((hand) => hand.map((pick) => pick.buildId)),
      ),
    ),
  );
  const project = restoreGuideProject(
    {
      version: 1,
      id: importInfo.id,
      theme: importInfo.theme,
      draft: {
        title: importInfo.title,
        matchups: matchups.map(({ lineups, condition, operations }) => ({
          condition,
          operations,
          base: lineups.map(draftLineup),
          changes: [],
        })),
        builds: members.map(({ name, build, key }) => {
          if ((document.version as number) === 2)
            return { ...build, hero: name };
          if (
            !build ||
            typeof build.id !== "string" ||
            !refFromBuildId(build.id) ||
            build.id.includes(":")
          )
            invalid();
          const draft = draftFromBuild(build, name, key, catalog);
          if (referenced.has(build.id)) draft.buildId = build.id;
          return draft;
        }),
        onmyoji,
        unresolved: unresolved.map(({ text }) => text),
      },
      keys: {
        matchups: matchups.map(({ id, lineups }) => ({
          id,
          base: lineups.map(({ id }) => id),
          changes: [],
        })),
        builds: members.map(({ key }) => key),
        onmyoji: onmyoji.map(({ id }) => id),
        unresolved: unresolved.map(({ id }) => id),
      },
    },
    { expandedLineups: true },
  );
  if (!project) invalid();
  return project;
}
