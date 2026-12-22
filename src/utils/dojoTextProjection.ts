import { getAssetDataSource } from "@/configs/assetCatalog";
import type { GuidePresentation, TemplateAsset } from "@/types/teamTemplate";
import { guideBuildSpeed, guideBuildSummary } from "./guideLab/buildSummary";
import { readGuideRange } from "./guideLab/buildFields";
import { guideHeroKey, type GuideDraft } from "./guideLab/draft";
import type { GuideProject } from "./guideLab/guideProject";
import { expandLineupMatchup } from "./guideLab/lineupEditor";
import { guideMemberField, guideName, shortGuideAlias } from "./guidePhrases";
import {
  readTeamBuildRef,
  type LinkedGroup,
  type LinkedMember,
  type TextBuild,
  type TeamBuildRef,
} from "./linkedTeams";

type Library = "shikigami" | "onmyoji";
type Matchup = GuideDraft["matchups"][number];
type Lineup = Matchup["base"][number];

const statLabels = new Map([
  ["速度", "速"],
  ["攻击", "攻"],
  ["生命", "生"],
  ["防御", "防"],
  ["命中", "命"],
  ["效果命中", "命"],
  ["抵抗", "抗"],
  ["效果抵抗", "抗"],
  ["暴击", "暴"],
  ["暴击伤害", "暴伤"],
]);

function catalog(library: Library) {
  const byName = new Map<string, TemplateAsset | null>();
  const byAlias = new Map<string, TemplateAsset | null>();
  function index(
    names: Map<string, TemplateAsset | null>,
    name: string,
    asset: TemplateAsset,
  ) {
    const key = guideHeroKey(name);
    const other = names.get(key);
    names.set(
      key,
      other === undefined || other?.id === asset.id ? asset : null,
    );
  }
  for (const { id, name, avatar } of getAssetDataSource(library, "zh")) {
    const asset = { id, name, avatar, library, assetId: library + ":" + id };
    index(byName, name, asset);
    if (library === "shikigami") index(byAlias, guideName(name), asset);
  }
  return (name: string): LinkedMember => {
    const key = guideHeroKey(name);
    const asset = byName.has(key) ? byName.get(key) : byAlias.get(key);
    return {
      asset: asset ?? { id: "", assetId: "", name, avatar: "", library },
      name,
      skills: "",
      sets: "",
      twoPiece: "",
      metric: "",
      mainStats: "",
      requirements: "",
      ...(!asset ? { missingPortrait: true } : {}),
    };
  };
}

function textRef(value: string | null | undefined): TeamBuildRef | undefined {
  if (!value) return;
  if (!value.startsWith("code:")) return { entryId: "text-" + value, slot: 1 };
  const [, entryId, slot] = value.split(":");
  return readTeamBuildRef({ entryId, slot: Number(slot) });
}

function guideGroup(
  entryId: string,
  title: string,
  fields: Partial<LinkedGroup> = {},
): LinkedGroup {
  return {
    entryId,
    title,
    members: [],
    speed: "",
    scene: "",
    operation: "",
    ...fields,
  };
}

export function projectTextGuide(
  { draft, keys }: GuideProject,
  { mode = "suggested", names = "short", rules }: GuidePresentation,
) {
  const hero = catalog("shikigami");
  const master = catalog("onmyoji");
  const hidden = new Set(rules?.hidden);
  const alias = shortGuideAlias(
    draft.builds.map(({ hero: name }) => hero(name).asset.name),
    rules,
  );
  const displayName = (
    asset: TemplateAsset,
    label: ReturnType<typeof shortGuideAlias>,
  ) => (names === "short" ? label(asset.name) : asset.name);

  const builds: TextBuild[] = [];
  const configs = draft.builds.map((build, index) => {
    const entryId = keys.builds[index];
    const {
      hero: raw,
      sets,
      twoPiece,
      metric,
      main246,
      requirements,
      notes,
    } = build;
    const member = hero(raw || "未指定");
    const main = main246.map((group) =>
      group?.length
        ? group
            .map((value) =>
              mode === "original" ? value : (statLabels.get(value) ?? value),
            )
            .join("或")
        : "X",
    );
    const demands = requirements.flatMap(({ value, kind }) => {
      if (!value) return [];
      const range = readGuideRange(value);
      if (
        range?.stat === "crit"
          ? hidden.has("crit")
          : range && hidden.has("ranges")
      )
        return [];
      const label =
        kind === "soft" ? "建议" : kind === "fallback" ? "备选" : "";
      return [label && !value.startsWith(label) ? label + value : value];
    });
    const remarks = notes.filter(
      (note) => !requirements.some(({ value }) => value === note),
    );
    const setLabel =
      mode === "original"
        ? sets
        : guideMemberField("sets", sets, mode, member.asset, rules);
    const display = {
      ...member,
      configKey: "text:" + entryId,
      name: displayName(member.asset, alias),
      sets: setLabel,
      ...(setLabel !== sets && { soulNames: sets }),
      twoPiece: twoPiece ?? "",
      metric: hidden.has("metric") ? "" : (metric ?? ""),
      mainStats:
        !hidden.has("mainStats") && main.some((value) => value !== "X")
          ? main.join("/")
          : "",
      requirements: [...demands, ...remarks].join("\n"),
      buildRequirements: demands.join("\n"),
      ...(remarks.length > 0 && { buildNotes: remarks.join("\n") }),
      speed: guideBuildSpeed(build),
    };
    const repeated = draft.builds.some(
      (other) =>
        other !== build && guideHeroKey(other.hero) === guideHeroKey(raw),
    );
    const title = repeated
      ? [raw, guideBuildSummary(build)].filter(Boolean).join(" · ")
      : raw;
    builds.push({
      entryId: "text-" + (build.buildId ?? entryId),
      title: title || "御魂配置",
      display,
      fingerprint: JSON.stringify([
        "text",
        sets,
        twoPiece,
        metric,
        main246,
        requirements,
        notes,
      ]),
    });
    return guideGroup(entryId, title || "御魂配置", {
      members: [display],
      textConfig: true,
    });
  });
  const skills = draft.onmyoji.map(({ name, skills, when }, index) =>
    guideGroup(keys.onmyoji[index], "阴阳师技能", {
      members: [
        {
          ...master(name || "阴阳师待定"),
          skills: hidden.has("skills") ? "" : skills.join(" + "),
          ...(!hidden.has("skills") && { skillLabels: skills }),
        },
      ],
      scene: when,
    }),
  );
  const unresolved = draft.unresolved.map((value, index) =>
    guideGroup(keys.unresolved[index], "待核实", { operation: value }),
  );

  function battles(
    resolve: (
      member: LinkedMember,
      position: string,
      ref?: TeamBuildRef,
      allowUnrecognized?: boolean,
    ) => LinkedMember,
  ) {
    return draft.matchups.flatMap((original, index) => {
      const matchKey = keys.matchups[index];
      const parts = new Map<Lineup, string>();
      const matchup = expandLineupMatchup(original, (lineup, change) => {
        parts.set(lineup, matchKey.changes[change]);
      });
      const { condition, operations } = matchup;
      const operation = operations.join("\n");
      const title =
        condition || (matchup.base.length ? "我方翻牌" : "通用打法");
      if (!matchup.base.length)
        return [guideGroup(matchKey.id, title, { operation })];
      const matchupAlias = shortGuideAlias(
        matchup.base.flatMap((lineup) =>
          lineup.picks.flatMap((picks) =>
            picks.map((name) => hero(name).asset.name),
          ),
        ),
        rules,
      );
      return matchup.base.map((lineup, row) => {
        const label =
          lineup.label ||
          (matchup.base.length > 1 ? `我方翻牌 ${row + 1}` : "");
        const group = guideGroup(matchKey.id, label || title, {
          partId: parts.get(lineup) ?? matchKey.base[row],
          matchupId: matchKey.id,
          scene: label && label !== condition ? condition : "",
          operation: row === 0 ? operation : "",
          memberSlots: [],
          alternatives: {},
        });
        const hands = lineup.picks.map((picks) =>
          picks.length ? picks : ["待定"],
        );
        function addHand(
          slot: number,
          picks: string[],
          lookup: ReturnType<typeof catalog>,
        ) {
          const candidates = picks.map((name, i) => {
            const member = lookup(name);
            if (!slot || name === "待定") return member;
            member.name = displayName(member.asset, matchupAlias);
            const ref = textRef(lineup.buildRefs?.[slot]?.[i]);
            const position = `「${group.title}」第 ${slot} 手 ${name}`;
            return resolve(
              member,
              position,
              ref,
              ref?.entryId.startsWith("text-"),
            );
          });
          const [primary, ...extra] = candidates;
          group.memberSlots!.push(slot);
          group.members.push(primary);
          if (extra.length) {
            group.alternatives![slot] = extra.map((member, i) => ({
              ...member,
              key: `candidate_${slot}_${i + 1}`,
            }));
          }
        }
        hands.forEach((picks, slot) => addHand(slot + 1, picks, hero));
        if (lineup.onmyoji.length) addHand(0, lineup.onmyoji, master);
        return group;
      });
    });
  }

  return { builds, configs, skills, unresolved, battles };
}
