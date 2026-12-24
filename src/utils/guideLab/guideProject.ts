import { BUILD_GROUP_SIZE } from "./configGroups";
import { isOriginalDesign } from "@/configs/originals";
import { defaultPvpTheme, isPvpTheme } from "@/configs/pvpThemes";
import type { GraphDocument } from "@/ts/schema";
import {
  guideHeroKey,
  mergeGuideMasters,
  parseGuideDraft,
  type GuideDraft,
} from "./draft";
import { guideBuildSummary } from "./buildSummary";
import { buildGuideGraph } from "./guideGraph";

export type GuideProject = {
  version: 1;
  id: string;
  draft: GuideDraft;
  theme: string;
  keys: {
    matchups: { id: string; base: string[]; changes: string[] }[];
    builds: string[];
    onmyoji: string[];
    unresolved: string[];
  };
};

export type GuideEntry = {
  id: string;
  title: string;
  role: "battle" | "config";
  focusItem: { kind: "matchup" | "build" | "onmyoji"; index: number };
};

type GuideEntryKeys = { matchups?: string[]; builds?: string[] };
const guideIdPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const guideTheme = (value: unknown, fallback: string) =>
  typeof value === "string" && (isOriginalDesign(value) || isPvpTheme(value))
    ? value
    : fallback;
const newId = () => crypto.randomUUID();

function reconcileKeys<T>(
  rows: T[],
  previous: T[],
  ids: string[],
  label: (row: T) => string = () => "",
  identity: (row: T) => string | undefined = () => undefined,
): string[] {
  const old = previous.map((row) => JSON.stringify(row));
  const unused = new Set(previous.keys());
  const identities = rows.map(identity);
  const oldIdentities = previous.map(identity);
  const keys = identities.map((id) => {
    if (id === undefined) return;
    const index = oldIdentities.indexOf(id);
    if (unused.delete(index)) return ids[index];
  });
  const canReuse = (next: number, prior: number) =>
    !identities[next] ||
    !oldIdentities[prior] ||
    identities[next] === oldIdentities[prior];
  rows.forEach((row, next) => {
    if (keys[next]) return;
    const fingerprint = JSON.stringify(row);
    const index = [...unused].find((i) => old[i] === fingerprint);
    if (index === undefined) return;
    unused.delete(index);
    keys[next] = ids[index];
  });
  // Changed rows keep their identity when their label is unambiguous.
  const labels = rows.map(label);
  rows.forEach((_, index) => {
    const name = labels[index];
    if (keys[index] || !name) return;
    const candidates = [...unused].filter(
      (i) => canReuse(index, i) && label(previous[i]) === name,
    );
    if (
      candidates.length !== 1 ||
      labels.some((other, i) => i !== index && other === name && !keys[i])
    )
      return;
    const [i] = candidates;
    keys[index] = ids[i];
    unused.delete(i);
  });
  return keys.map((id, index) => {
    if (id) return id;
    // In-place renames are only inferred when no rows were added or removed.
    if (
      rows.length === previous.length &&
      unused.has(index) &&
      canReuse(index, index)
    ) {
      return ids[index];
    }
    return newId();
  });
}

export function createGuideProject(
  input: GuideDraft,
  theme: string,
  previous?: GuideProject,
  entryKeys?: GuideEntryKeys,
): GuideProject {
  const draft = parseGuideDraft(input, {
    projectRefs: true,
    expandedLineups: !!previous,
  });
  const old = previous?.draft;
  const keys = previous?.keys;
  const matchupIds =
    entryKeys?.matchups ??
    reconcileKeys(
      draft.matchups,
      old?.matchups ?? [],
      keys?.matchups.map(({ id }) => id) ?? [],
      ({ condition }) => condition,
    );
  const project: GuideProject = {
    version: 1,
    id: previous?.id ?? newId(),
    draft,
    theme: guideTheme(theme, previous?.theme ?? defaultPvpTheme),
    keys: {
      matchups: draft.matchups.map(({ base, changes }, index) => {
        const id = matchupIds[index];
        const prior =
          keys?.matchups.findIndex((match) => match.id === id) ?? -1;
        const match = old?.matchups[prior];
        const parts = keys?.matchups[prior];
        return {
          id,
          base: reconcileKeys(
            base,
            match?.base ?? [],
            parts?.base ?? [],
            (row) => row.label ?? "",
          ),
          changes: reconcileKeys(
            changes,
            match?.changes ?? [],
            parts?.changes ?? [],
            ({ when }) => when,
          ),
        };
      }),
      builds:
        entryKeys?.builds ??
        reconcileKeys(
          draft.builds,
          old?.builds ?? [],
          keys?.builds ?? [],
          ({ hero }) => guideHeroKey(hero),
          ({ buildId }) => buildId,
        ),
      onmyoji: reconcileKeys(
        draft.onmyoji,
        old?.onmyoji ?? [],
        keys?.onmyoji ?? [],
        ({ name }) => name,
      ),
      unresolved: reconcileKeys(
        draft.unresolved,
        old?.unresolved ?? [],
        keys?.unresolved ?? [],
      ),
    },
  };
  if (entryKeys) {
    const saved = project.keys;
    const ids = [
      project.id,
      ...saved.matchups.flatMap(({ id, base, changes }) => [
        id,
        ...base,
        ...changes,
      ]),
      ...saved.builds,
      ...saved.onmyoji,
      ...saved.unresolved,
    ];
    if (
      matchupIds.length !== draft.matchups.length ||
      saved.builds.length !== draft.builds.length ||
      ids.some((id) => typeof id !== "string" || !guideIdPattern.test(id)) ||
      new Set(ids).size !== ids.length
    ) {
      throw new Error("攻略条目标识无效");
    }
  }
  return project;
}

const field = (input: unknown, key: string | number): unknown =>
  input && typeof input === "object"
    ? Object.getOwnPropertyDescriptor(input, key)?.value
    : undefined;

export function restoreGuideProject(
  input: unknown,
  { expandedLineups = false } = {},
): GuideProject | undefined {
  try {
    if (field(input, "version") !== 1) return;
    const draft = parseGuideDraft(field(input, "draft"), {
      projectRefs: true,
      preserveMasterRows: true,
      expandedLineups,
    });
    const masters = mergeGuideMasters(draft.onmyoji);
    const originalCount = draft.onmyoji.length;
    draft.onmyoji = masters.rows;
    const keys = field(input, "keys");
    const ids = new Set<string>();
    function readId(value: unknown): string {
      if (
        typeof value !== "string" ||
        !guideIdPattern.test(value) ||
        ids.has(value)
      )
        throw new Error("攻略条目标识无效");
      ids.add(value);
      return value;
    }
    function readList<T>(
      value: unknown,
      length: number,
      read: (item: unknown, index: number) => T,
    ): T[] {
      if (!Array.isArray(value) || value.length !== length)
        throw new Error("攻略条目标识和内容不匹配");
      return Array.from({ length }, (_, i) => read(field(value, i), i));
    }
    return {
      version: 1,
      id: readId(field(input, "id")),
      draft,
      theme: guideTheme(field(input, "theme"), "builtin-sakura"),
      keys: {
        matchups: readList(
          field(keys, "matchups"),
          draft.matchups.length,
          (row, index) => ({
            id: readId(field(row, "id")),
            base: readList(
              field(row, "base"),
              draft.matchups[index].base.length,
              readId,
            ),
            changes: readList(
              field(row, "changes"),
              draft.matchups[index].changes.length,
              readId,
            ),
          }),
        ),
        builds: readList(field(keys, "builds"), draft.builds.length, readId),
        onmyoji: readList(field(keys, "onmyoji"), originalCount, readId).filter(
          (_, index) => masters.indices.includes(index),
        ),
        unresolved: readList(
          field(keys, "unresolved"),
          draft.unresolved.length,
          readId,
        ),
      },
    };
  } catch {
    return undefined;
  }
}

export function guideEntries({ draft, keys }: GuideProject): GuideEntry[] {
  return [
    ...draft.matchups.map(
      ({ condition }, index): GuideEntry => ({
        id: keys.matchups[index].id,
        title: condition || `对局 ${index + 1}`,
        role: "battle",
        focusItem: { kind: "matchup", index },
      }),
    ),
    ...draft.builds.map(
      (build, index): GuideEntry => ({
        id: keys.builds[index],
        title:
          build.hero &&
          draft.builds.some(
            (other) =>
              other !== build &&
              guideHeroKey(other.hero) === guideHeroKey(build.hero),
          )
            ? [build.hero, guideBuildSummary(build)].filter(Boolean).join(" · ")
            : build.hero || `御魂配置 ${index + 1}`,
        role: "config",
        focusItem: { kind: "build", index },
      }),
    ),
    ...draft.onmyoji.map(
      ({ name }, index): GuideEntry => ({
        id: keys.onmyoji[index],
        title: name || `阴阳师技能 ${index + 1}`,
        role: "config",
        focusItem: { kind: "onmyoji", index },
      }),
    ),
  ];
}

// Reorder each item and its stable canvas keys together. Matching by label
// would lose the distinction between two otherwise identical builds.
export function reorderGuideEntry(
  guide: GuideProject,
  entryId: string,
  anchorId: string,
  side: "before" | "after",
  buildGroup = false,
): GuideProject | undefined {
  const fields = ["matchups", "builds", "onmyoji"] as const;
  for (const field of fields) {
    const ids = guide.keys[field].map((key) =>
      typeof key === "string" ? key : key.id,
    );
    const index = ids.indexOf(entryId);
    if (index < 0) continue;
    const anchor = ids.indexOf(anchorId);
    if (anchor < 0 || anchor === index) return;
    const size = buildGroup ? BUILD_GROUP_SIZE : 1;
    if (buildGroup && (field !== "builds" || index % size || anchor % size))
      return;
    const length = Math.min(size, ids.length - index);
    const boundary =
      side === "after" ? Math.min(anchor + size, ids.length) : anchor;
    const target = boundary - (index < anchor ? length : 0);
    if (target === index) return;
    function moved<T>(items: readonly T[]) {
      const next = items.slice();
      const block = next.splice(index, length);
      next.splice(target, 0, ...block);
      return next;
    }
    // The field is shared between keys and draft, but their element types differ.
    const draft = { ...guide.draft };
    const keys = { ...guide.keys };
    if (field === "matchups") {
      draft.matchups = moved(draft.matchups);
      keys.matchups = moved(keys.matchups);
    } else {
      keys[field] = moved(keys[field]);
      if (field === "builds") draft.builds = moved(draft.builds);
      else draft.onmyoji = moved(draft.onmyoji);
    }
    return { ...guide, draft, keys };
  }
}

export function buildGuideProjectGraph(project: GuideProject): GraphDocument {
  return buildGuideGraph(project.draft, project.theme, project);
}
