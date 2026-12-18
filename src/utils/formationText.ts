import type { BuildWording, FormationBuild } from "@/types/formationBuild";
import type { FormationCatalog } from "./formationBuildRef";
import {
  effectIdFor,
  effectLabel,
  formationMainPositions as positions,
  mainStatFor,
  mainStatLabel,
  metricIdFor,
  metricLabel,
} from "./formationDictionary";
import {
  formatGuideRange,
  readGuideMetricFloor,
  readGuideRange,
} from "./guideLab/buildFields";
import type { GuideDraft } from "./guideLab/draft";

type DraftBuild = GuideDraft["builds"][number];
type Requirement = DraftBuild["requirements"][number];
type RequirementWording = NonNullable<BuildWording["requirements"]>[number];
type Range = NonNullable<FormationBuild["ranges"]>[number];

const suitSlots = [
  [4, "sets"],
  [2, "twoPiece"],
] as const;
const statAliases: Record<string, string> = {
  暴击率: "暴击",
  暴伤: "暴击伤害",
  爆伤: "暴击伤害",
  命中: "效果命中",
  抵抗: "效果抵抗",
};

function readRange(text: string): Range | undefined {
  const range = readGuideRange(
    text
      .trim()
      .replace(/^(暴击率|暴伤|爆伤|命中|抵抗)/, (alias) => statAliases[alias]),
  );
  if (!range) return;
  const { stat, percentage, min, max } = range;
  if (min !== "" && max !== "" && min > max) return;
  return {
    stat,
    percentage,
    ...(min !== "" && { min }),
    ...(max !== "" && { max }),
  };
}

function rangeText({ stat, percentage, min, max }: Range) {
  return formatGuideRange({
    stat,
    percentage,
    min: min ?? "",
    max: max ?? "",
  });
}

const floorText = (value: number) => `指标下限 ≥ ${value}`;

function parsedRequirement({ value, kind }: Requirement) {
  if (kind && kind !== "hard") return;
  const floor = readGuideMetricFloor(value);
  if (floor !== null) return { key: "floor", floor };
  const range = readRange(value);
  if (range) return { key: range.stat, range };
}

function setRequirements(
  input: Requirement[],
  build: FormationBuild,
  wording: BuildWording,
) {
  const parsed = input.map(parsedRequirement);
  const counts = new Map<string, number>();
  for (const item of parsed) {
    if (item) counts.set(item.key, (counts.get(item.key) ?? 0) + 1);
  }
  if (!input.length) return;

  // A repeated condition may be an alternate threshold. Its relationship
  // to the other condition isn't explicit, so retain both as written.
  const order = input.map<RequirementWording>((item, index) => {
    const condition = parsed[index];
    if (!condition || counts.get(condition.key) !== 1) return { ...item };
    const kind = item.kind === "" ? { kind: "" as const } : {};
    if ("floor" in condition) {
      build.targetScore = condition.floor;
      return {
        floor: true,
        ...kind,
        ...(item.value !== floorText(condition.floor) && { value: item.value }),
      };
    }
    (build.ranges ??= []).push(condition.range);
    return {
      range: condition.range.stat,
      ...kind,
      ...(item.value !== rangeText(condition.range) && { value: item.value }),
    };
  });
  if (
    order.some(
      (item, index) =>
        "value" in item || "kind" in item || ("floor" in item && index !== 0),
    )
  ) {
    wording.requirements = order;
  }
}

function setSuits(
  draft: DraftBuild,
  catalog: FormationCatalog,
  build: FormationBuild,
  wording: BuildWording,
) {
  for (const [count, field] of suitSlots) {
    const text = draft[field];
    if (!text) {
      if (count === 2 && text === "") wording.twoPiece = text;
      continue;
    }
    const tokens = text.split(/[/／、]|或/).map((token) => token.trim());
    const suitIds = tokens.map((token) => catalog.suitId(token, count));
    const effectId = count === 2 ? effectIdFor(text) : undefined;
    if (suitIds.every((id) => id !== undefined) && effectId === undefined) {
      const names = suitIds.map(
        (id, index) => catalog.suitName(id) ?? tokens[index],
      );
      const suits = suitIds.map((suitId, index) => ({
        suitId,
        name: names[index],
      }));
      if (suits.length === 1) {
        (build.suitRequirements ??= []).push({ ...suits[0], count });
      } else {
        (build.suitChoices ??= []).push({ count, suits });
      }
      if (text !== names.join("或")) {
        (wording.suitAliases ??= {})[count] = { suitIds, text };
      }
    } else if (effectId !== undefined && suitIds[0] === undefined) {
      const name = effectLabel(effectId) ?? text;
      (build.suitRequirements ??= []).push({ effectId, count, name });
      if (text !== name) wording.twoPieceEffect = text;
    } else {
      wording[field] = text;
    }
  }
}

export function normalizeTextBuild(
  draft: DraftBuild,
  key: string,
  catalog: FormationCatalog,
): FormationBuild {
  const metricId = metricIdFor(draft.metric);
  const build: FormationBuild = {
    id: draft.buildId ?? key,
    shikigamiId: catalog.heroId(draft.hero) ?? null,
    yuhunConfigEnabled: true,
    metricId,
  };
  const wording: BuildWording = {};
  if (draft.buildId !== undefined) wording.explicitId = true;
  if (
    draft.metric != null &&
    (metricId === null ||
      metricId === 0 ||
      draft.metric !== metricLabel(metricId))
  ) {
    wording.metric = draft.metric;
  }

  setSuits(draft, catalog, build, wording);
  for (const [index, position] of positions.entries()) {
    const choices = draft.main246[index];
    if (!choices) continue;
    const keys = choices.map((value) => mainStatFor(position, value));
    const unique = [...new Set(keys)];
    if (keys.length && keys.every((value) => value !== undefined)) {
      (build.mainStats ??= {})[position] = unique;
    }
    if (
      !keys.length ||
      keys.some(
        (value, i) => !value || mainStatLabel(position, value) !== choices[i],
      ) ||
      unique.length !== keys.length
    ) {
      (wording.mainStats ??= {})[position] = [...choices];
    }
  }
  if (draft.notes.length) build.notes = [...draft.notes];
  setRequirements(draft.requirements, build, wording);
  if (Object.keys(wording).length) build.wording = wording;
  return build;
}

function originalMainStats(
  position: (typeof positions)[number],
  stored: string[] | undefined,
  original: string[] | undefined,
) {
  if (original) {
    const mapped = [
      ...new Set(original.map((value) => mainStatFor(position, value))),
    ];
    if (
      mapped.includes(undefined)
        ? stored === undefined
        : mapped.length === (stored?.length ?? 0) &&
          mapped.every((value, i) => value === stored?.[i])
    ) {
      return [...original];
    }
  }
  return stored?.length
    ? stored.map((value) => mainStatLabel(position, value) ?? value)
    : null;
}

function originalSuit(
  build: FormationBuild,
  count: 2 | 4,
  catalog?: FormationCatalog,
) {
  const wording = build.wording;
  const items =
    build.suitRequirements?.filter((item) => item.count === count) ?? [];
  const alternatives = build.suitChoices?.find(
    (choice) => choice.count === count,
  );
  if (alternatives?.suits.length && !items.length) {
    return suitChoicesText(
      alternatives.suits,
      wording?.suitAliases?.[count],
      catalog,
    );
  }
  if (!items.length) return count === 4 ? wording?.sets : wording?.twoPiece;
  return items
    .map(({ suitId, effectId, name }) => {
      if (suitId !== undefined) {
        return suitChoicesText(
          [{ suitId, name }],
          wording?.suitAliases?.[count],
          catalog,
        );
      }
      if (effectId !== undefined) {
        const alias = wording?.twoPieceEffect;
        if (count === 2 && alias && effectIdFor(alias) === effectId)
          return alias;
        return effectLabel(effectId) ?? name ?? `效果#${effectId}`;
      }
      return name ?? "";
    })
    .filter(Boolean)
    .join("＋");
}

function suitChoicesText(
  suits: { suitId: number; name?: string }[],
  alias?: NonNullable<BuildWording["suitAliases"]>[2],
  catalog?: FormationCatalog,
) {
  if (
    alias?.suitIds.length === suits.length &&
    alias.suitIds.every((id, i) => id === suits[i].suitId)
  ) {
    return alias.text;
  }
  return suits
    .map(
      ({ suitId, name }) =>
        catalog?.suitName(suitId) ?? name ?? `御魂#${suitId}`,
    )
    .join("或");
}

function sameRange(left: Range | undefined, right: Range) {
  return (
    left?.stat === right.stat &&
    left.percentage === right.percentage &&
    left.min === right.min &&
    left.max === right.max
  );
}

function originalRequirements(build: FormationBuild) {
  const requirements: Requirement[] = [];
  const ranges = new Map(build.ranges?.map((range) => [range.stat, range]));
  let floor = build.targetScore;

  function addCondition(value: string, kind = "hard") {
    if (value) requirements.push({ kind, value });
  }

  for (const item of build.wording?.requirements ?? []) {
    if ("floor" in item) {
      if (floor == null) continue;
      addCondition(
        item.value && readGuideMetricFloor(item.value) === floor
          ? item.value
          : floorText(floor),
        item.kind,
      );
      floor = undefined;
    } else if ("range" in item) {
      const range = ranges.get(item.range);
      if (!range) continue;
      addCondition(
        item.value && sameRange(readRange(item.value), range)
          ? item.value
          : rangeText(range),
        item.kind,
      );
      ranges.delete(item.range);
    } else {
      requirements.push({ ...item });
    }
  }
  if (floor != null) addCondition(floorText(floor));
  for (const range of ranges.values()) addCondition(rangeText(range));
  return requirements;
}

export function draftFromBuild(
  build: FormationBuild,
  name: string,
  key: string,
  catalog?: FormationCatalog,
): DraftBuild {
  const metric = build.wording?.metric;
  return {
    ...(build.id !== key || build.wording?.explicitId
      ? { buildId: build.id }
      : {}),
    hero: name,
    sets: originalSuit(build, 4, catalog) ?? "",
    main246: positions.map((position) =>
      originalMainStats(
        position,
        build.mainStats?.[position],
        build.wording?.mainStats?.[position],
      ),
    ),
    twoPiece: originalSuit(build, 2, catalog) ?? null,
    metric:
      metric !== undefined && metricIdFor(metric) === build.metricId
        ? metric
        : build.metricId
          ? (metricLabel(build.metricId) ?? null)
          : null,
    requirements: originalRequirements(build),
    notes: [...(build.notes ?? [])],
  };
}
