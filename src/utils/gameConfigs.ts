import { isAssetCatalogLoaded } from "@/configs/assetCatalog";
import type { DojoEntry, DojoProject } from "@/types/dojo";
import type { GameTarget } from "@/types/gameWorkspace";
import { dojoBuildChoices, type GuideConfigChoice } from "./buildChoices";
import { projectLinkedResult } from "./dojoGraph";
import { getGameBuilds } from "./gameEdits";
import { guideBuildGroup, orderedGuideItems } from "./guideOrder";
import { skillGroup } from "./guideLab/configGroups";
import { guideHeroKey } from "./guideLab/draft";
import { guideEditorAssets, guideEditorPortrait } from "./guideLab/draftEditor";
import type { TeamEntrySource } from "./teamEntryEdit";

export type GameConfigRow = GuideConfigChoice & { target: GameTarget };

function configTarget(entryId: string, slot: number, lineupId?: string) {
  return {
    entryId,
    ...(lineupId && { lineupId }),
    slot,
    candidate: 0,
    field: slot === 0 ? "skill" : "gear",
  } as const;
}

export function getGameConfigRows(
  project: DojoProject,
  skillSources: readonly GameTarget[] = [],
): GameConfigRow[] {
  const assets = guideEditorAssets();
  const heroesById = new Map(
    assets.heroes.map((hero) => [Number(hero.id), hero]),
  );
  const heroesByName = new Map(
    assets.heroes.map((hero) => [guideHeroKey(hero.name), hero]),
  );
  const builds = new Map(
    getGameBuilds(project).map((build) => [build.key, build]),
  );
  const guide = project.guide;

  function codeRow(
    entry: DojoEntry,
    slot: number,
    heroId: number | null,
  ): GameConfigRow {
    const key = entry.id + ":" + slot;
    const hero = heroId === null ? undefined : heroesById.get(heroId);
    const build = builds.get(key);
    return {
      key,
      target: configTarget(entry.id, slot, entry.id),
      group: { id: "team:" + entry.id, title: entry.title },
      empty: !heroId,
      name: hero?.name || (heroId ? "#" + heroId : "选择式神"),
      avatar: hero?.avatar,
      rarity: hero?.library === "shikigami" ? hero.rarity : undefined,
      suits: build?.suits,
      summary:
        entry.role === "battle"
          ? ["本手配装", build?.summary, entry.title]
              .filter(Boolean)
              .join(" · ")
          : (build?.summary ?? ""),
    };
  }

  const code = project.entries.flatMap((entry) => {
    if (entry.role !== "config") return [];
    const source = entry.source as TeamEntrySource;
    const members = source.formation.members.filter(
      (m) => m.index && m.occupied,
    );
    return members.length
      ? members.map(({ index, id }) => codeRow(entry, index, id))
      : [codeRow(entry, 1, null)];
  });
  const text =
    guide?.draft.builds.flatMap((build, index): GameConfigRow[] => {
      const id = guide.keys.builds[index];
      if (!id) return [];
      const name = build.hero.trim();
      const hero = heroesByName.get(guideHeroKey(name));
      const display = builds.get(build.buildId ?? id);
      return [
        {
          key: "build:" + id,
          target: configTarget(id, 1),
          group: guideBuildGroup(project, id, index),
          name: name || "御魂配置 " + (index + 1),
          avatar: display?.avatar,
          rarity: hero?.library === "shikigami" ? hero.rarity : undefined,
          suits: display?.suits,
          summary: display?.summary ?? "",
        },
      ];
    }) ?? [];

  let position = 0;
  const configs = orderedGuideItems(
    project,
    "config",
    [...code, ...text],
    (item) => item.target.entryId,
  ).map((item) => (item.empty ? item : { ...item, position: ++position }));
  const masters =
    guide?.draft.onmyoji.flatMap((master, index): GameConfigRow[] => {
      const id = guide.keys.onmyoji[index];
      if (!id) return [];
      return [
        {
          key: "onmyoji:" + id,
          target: configTarget(id, 0),
          group: skillGroup,
          master: true,
          name: master.name || "技能配置 " + (index + 1),
          avatar: guideEditorPortrait(master.name, assets.masters),
          summary: master.skills.join(" / "),
        },
      ];
    }) ?? [];

  // Inline builds share the battle's source. Follow the same projection as the
  // canvas so borrowed and disabled targets never turn into editable copies.
  const battles = project.entries.filter(({ role }) => role === "battle");
  if (!battles.length || !isAssetCatalogLoaded())
    return [...configs, ...masters];
  const battleById = new Map(battles.map((entry) => [entry.id, entry]));
  const groups = projectLinkedResult(project).battles;
  const inlineSkills = skillSources.flatMap((target): GameConfigRow[] => {
    const group = groups.find((row) => row.entryId === target.entryId);
    if (!group) return [];
    const candidate = target.candidate ?? 0;
    const member = candidate
      ? group.alternatives?.["0"]?.[candidate - 1]
      : group.members.find((row) => row.asset.library === "onmyoji");
    if (!member?.skills) return [];
    return [
      {
        key: `codeMaster:${target.entryId}:${candidate}`,
        target,
        group: skillGroup,
        master: true,
        name: member.name,
        avatar: member.asset.avatar,
        summary: member.skills,
      },
    ];
  });
  const inline = groups.flatMap((group) => {
    const entry = group.entryId && battleById.get(group.entryId);
    if (!entry) return [];
    const source = entry.source as TeamEntrySource;
    const slots = group.members.flatMap(({ inlineBuild, configKey }) => {
      const prefix = entry.id + ":";
      if (!inlineBuild || !configKey?.startsWith(prefix)) return [];
      const slot = Number(configKey.slice(prefix.length));
      return Number.isInteger(slot) &&
        slot > 0 &&
        source.formation.members[slot]
        ? [slot]
        : [];
    });
    return slots.length ? [{ entry, source, slots }] : [];
  });
  const inlineBuilds = dojoBuildChoices(
    inline.map(({ entry }) => ({ ...entry, role: "config" })),
  );
  for (const build of inlineBuilds) builds.set(build.key, build);
  return [
    ...configs,
    ...inline.flatMap(({ entry, source, slots }) =>
      slots.map((slot) =>
        codeRow(entry, slot, source.formation.members[slot].id),
      ),
    ),
    ...masters,
    ...inlineSkills,
  ];
}
