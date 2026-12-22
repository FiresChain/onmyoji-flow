import { computed, ref } from "vue";
import { textBuildSuits, type GuideConfigChoice } from "@/utils/buildChoices";
import {
  guideHeroKey,
  parseGuideDraft,
  type GuideDraft,
} from "@/utils/guideLab/draft";
import { textBuildGroup, skillGroup } from "@/utils/guideLab/configGroups";
import { guideBuildSpeed } from "@/utils/guideLab/buildSummary";
import {
  guideEditorAssets,
  guideEditorPortrait,
  selectGuideExcerpt,
  setGuideBuildRefs,
  type GuideBuild,
  type GuideDraftItem,
} from "@/utils/guideLab/draftEditor";
import type { GuideProject } from "@/utils/guideLab/guideProject";
import { toLineupMatchup } from "@/utils/guideLab/lineupEditor";

type DraftConfig =
  | (GuideConfigChoice & { build: GuideBuild })
  | (GuideConfigChoice & { onmyoji: GuideDraft["onmyoji"][number] });

export function useGuideDraftContent(
  source: GuideDraft,
  assets: ReturnType<typeof guideEditorAssets>,
  previous?: GuideProject,
  preserveLegacy = true,
) {
  const initial: GuideDraft = JSON.parse(JSON.stringify(source));
  initial.matchups = initial.matchups.map((matchup) =>
    toLineupMatchup(matchup),
  );
  const local = ref(initial);
  const before = JSON.stringify(local.value);
  const changed = computed(() => JSON.stringify(local.value) !== before);
  const origins = new WeakMap<object, GuideDraftItem>();
  const keys = new WeakMap<object, string>();
  const legacy = new WeakMap<object, string>();
  for (const [index, matchup] of local.value.matchups.entries()) {
    origins.set(matchup, { kind: "matchup", index });
    if (previous) keys.set(matchup, previous.keys.matchups[index].id);
    if (preserveLegacy && source.matchups[index].changes.length)
      legacy.set(matchup, JSON.stringify(matchup));
  }
  for (const [index, build] of local.value.builds.entries()) {
    origins.set(build, { kind: "build", index });
    if (previous) keys.set(build, previous.keys.builds[index]);
  }
  for (const [index, master] of local.value.onmyoji.entries()) {
    origins.set(master, { kind: "onmyoji", index });
    if (previous) keys.set(master, previous.keys.onmyoji[index]);
  }

  function key(item: object) {
    let id = keys.get(item);
    if (!id) {
      id = crypto.randomUUID();
      keys.set(item, id);
    }
    return id;
  }

  const heroByName = new Map(
    assets.heroes.map((hero) => [guideHeroKey(hero.name), hero]),
  );
  // Keep the five editable hero slots of a new team together. Grouping is
  // derived from order, independent of the stable keys used by lineup picks.
  const buildRows = computed(() =>
    local.value.builds.map((build, index) => {
      const name = build.hero.trim();
      const hero = heroByName.get(guideHeroKey(name));
      const display = textBuildSuits(build.sets, build.twoPiece, assets.suits);
      return {
        key: "build:" + key(build),
        group: textBuildGroup(index),
        name: name || "御魂配置 " + (index + 1),
        avatar: guideEditorPortrait(name, assets.heroes),
        suits: display.suits,
        summary: [guideBuildSpeed(build), display.summary]
          .filter(Boolean)
          .join(" · "),
        rarity: hero?.library === "shikigami" ? hero.rarity : undefined,
        heroId: Number(hero?.id),
        build,
      };
    }),
  );
  const buildChoices = computed(() =>
    buildRows.value.flatMap((row) => {
      const name = row.build.hero.trim();
      return name
        ? [{ ...row, name, key: row.build.buildId ?? key(row.build) }]
        : [];
    }),
  );
  const configRows = computed<DraftConfig[]>(() => [
    ...buildRows.value,
    ...local.value.onmyoji.map((onmyoji, index) => ({
      key: "onmyoji:" + key(onmyoji),
      group: skillGroup,
      master: true,
      name: onmyoji.name || "技能配置 " + (index + 1),
      avatar: guideEditorPortrait(onmyoji.name, assets.masters),
      summary: onmyoji.skills.join(" / "),
      onmyoji,
    })),
  ]);
  const hasEntries = computed(
    () =>
      local.value.matchups.length ||
      local.value.builds.length ||
      local.value.onmyoji.length ||
      local.value.unresolved.length,
  );

  function excerpt(original: string, item?: object) {
    const origin = item && origins.get(item);
    return origin ? selectGuideExcerpt(original, source, origin) : "";
  }

  function validated(codeRefs = new Set<string>(), standalone = false) {
    const matchups = local.value.matchups.map((matchup) => {
      const origin = origins.get(matchup);
      const original = legacy.get(matchup);
      return origin && original === JSON.stringify(matchup)
        ? source.matchups[origin.index]
        : matchup;
    });
    const draft: GuideDraft = JSON.parse(
      JSON.stringify({ ...local.value, matchups }),
    );
    if (standalone) {
      for (const matchup of draft.matchups) {
        for (const lineup of [...matchup.base, ...matchup.changes]) {
          for (const [slot, refs] of Object.entries(lineup.buildRefs ?? {})) {
            if (refs.some((id) => id?.startsWith("code:")))
              setGuideBuildRefs(
                lineup,
                Number(slot),
                refs.map((id) => (id?.startsWith("code:") ? null : id)),
              );
          }
        }
      }
    } else {
      for (const [index, build] of local.value.builds.entries()) {
        const id = build.buildId ?? key(build);
        if (codeRefs.has(id)) draft.builds[index].buildId = id;
      }
    }
    return parseGuideDraft(standalone ? JSON.stringify(draft) : draft, {
      projectRefs: !standalone,
      expandedLineups: !standalone,
    });
  }

  return {
    local,
    key,
    changed,
    configRows,
    buildChoices,
    excerpt,
    hasEntries,
    validated,
  };
}
