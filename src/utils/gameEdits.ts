import type { DojoProject } from "@/types/dojo";
import type {
  GameBuildChoice,
  GameEdit,
  GameLineupView,
  GamePick,
  GameTarget,
  GameUpdate,
} from "@/types/gameWorkspace";
import { isAssetCatalogLoaded } from "@/configs/assetCatalog";
import { dojoBuildChoices, textBuildSuits } from "./buildChoices";
import {
  buildIdFromRef,
  formationCatalog,
  refFromBuildId,
} from "./formationBuildRef";
import { orderedGuideItems } from "./guideOrder";
import { guideBuildSpeed } from "./guideLab/buildSummary";
import { guideHeroKey, parseGuideDraft } from "./guideLab/draft";
import {
  guideEditorAssets,
  guideEditorPortrait,
  setGuideBuildRefs,
  type GuideMatchup,
} from "./guideLab/draftEditor";
import { expandLineupMatchup } from "./guideLab/lineupEditor";
import { hasLinkedBuild, type DojoAlternative } from "./linkedTeams";
import {
  applyTeamEntryDraft,
  createTeamEntryDraft,
  entryConfigEnabled,
  entryTarget,
  hasMemberEquipment,
  newDojoEntry,
  type TeamEntrySource,
  replaceTeamEntryMember,
  setTeamBuildRef,
  setTeamEntryConfig,
  teamEntryDraftChanged,
  teamEntryDraftError,
  type TeamEntryDraft,
} from "./teamEntryEdit";
import {
  cleanTeamText,
  createTeamCodePortraitResolver,
  resolveTeamCodeFormation,
} from "./teamCodeProjection";

type TextLineup = GuideMatchup["base"][number];
type TextPick = { name: string; key: string | null };
type BuildChoice = GameBuildChoice & { entryId: string; textIndex?: number };
type Assets = ReturnType<typeof guideEditorAssets>;

const sameJson = (left: unknown, right: unknown) =>
  JSON.stringify(left) === JSON.stringify(right);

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

function editPicks<T>(
  picks: T[],
  index: number,
  edit: Extract<GameEdit, { type: "replace" }>,
  replacement: (change: Extract<GameEdit, { type: "replace" }>) => T,
  same: (first: T, second: T) => boolean,
): { picks: T[]; index: number } | undefined {
  const next = picks.slice();
  if (
    !Number.isInteger(index) ||
    index < 0 ||
    index >= Math.max(1, picks.length)
  ) {
    throw new Error("候选位置已变化，请重新选中候选。");
  }
  const pick = replacement(edit);
  if (picks[index] && same(picks[index], pick)) return;
  if (picks.some((other) => same(other, pick)))
    throw new Error("本手已有相同成员和配装，请选择其他候选。");
  next.splice(index, 1, pick);
  return { picks: next, index };
}

function sameBuildHero(name: string, build: GameBuildChoice, heroId?: number) {
  return (
    guideHeroKey(name) === guideHeroKey(build.name) ||
    (heroId !== undefined && heroId === build.heroId)
  );
}

function selectedBuild(
  project: DojoProject,
  slot: number,
  name: string,
  key?: string,
) {
  if (key === undefined) return;
  if (slot === 0) throw new Error("阴阳师手位不能引用御魂配装。");
  const builds = choices(project, guideEditorAssets());
  const build = builds[uniqueIndex(builds, (item) => item.key === key)];
  if (!build) throw new Error("该御魂配装已变化，请重新选择。");
  if (!sameBuildHero(name, build, formationCatalog().heroId(name)))
    throw new Error("御魂配装与本手选择的式神不匹配。");
  return build;
}

function saveTextProject(
  project: DojoProject,
  context: NonNullable<ReturnType<typeof textMatchup>>,
  matchup: GuideMatchup,
  keys: string[],
  target: GameTarget,
  build?: BuildChoice,
): GameUpdate {
  const { guide, matchIndex } = context;
  const matchups = guide.draft.matchups.slice();
  matchups[matchIndex] = matchup;
  const builds =
    withTextBuildId(project, build)?.draft.builds ?? guide.draft.builds;
  const draft = { ...guide.draft, matchups, builds };
  const validated = parseGuideDraft(draft, {
    projectRefs: true,
    expandedLineups: true,
    preserveMasterRows: true,
  });
  // Validate the complete draft and keep the exact objects for unrelated rows.
  matchups[matchIndex] = validated.matchups[matchIndex];
  const matchKeys = guide.keys.matchups.slice();
  matchKeys[matchIndex] = {
    ...matchKeys[matchIndex],
    base: keys,
    changes: matchup.changes.length ? matchKeys[matchIndex].changes : [],
  };
  return {
    project: {
      ...project,
      guide: { ...guide, draft, keys: { ...guide.keys, matchups: matchKeys } },
    },
    target,
  };
}

function withTextBuildId(project: DojoProject, build?: BuildChoice) {
  const guide = project.guide;
  if (!guide || build?.textIndex === undefined) return guide;
  const builds = guide.draft.builds.slice();
  const row = builds[build.textIndex];
  if (row.buildId) return guide;
  builds[build.textIndex] = { ...row, buildId: build.key };
  return { ...guide, draft: { ...guide.draft, builds } };
}

function editTextMatchup(
  project: DojoProject,
  target: GameTarget,
  edit: GameEdit,
  context: NonNullable<ReturnType<typeof textMatchup>>,
): GameUpdate {
  const { matchup, index, keys } = context;
  const current = matchup.base[index];
  const base = matchup.base.slice();
  const next = { ...matchup, base };
  const lineupTarget = { ...target, lineupId: keys[index] };
  if (edit.type === "text" && edit.field !== "label") {
    const value = edit.value.trim();
    if (edit.field === "condition") {
      if (value === matchup.condition) return { project, target };
      next.condition = value;
    } else {
      const lines = value
        .split(/\r?\n/u)
        .map((line) => line.trim())
        .filter(Boolean);
      if (sameJson(lines, matchup.operations)) return { project, target };
      next.operations = lines;
    }
    return saveTextProject(project, context, next, keys, lineupTarget);
  }
  if (!current) throw new Error("找不到要编辑的阵容。");
  if (edit.type === "text") {
    const label = edit.value.trim();
    if (label === (current.label ?? "")) return { project, target };
    base[index] = { ...current, label };
    return saveTextProject(project, context, next, keys, lineupTarget);
  }
  const slot = target.slot;
  if (
    slot === undefined ||
    !Number.isInteger(slot) ||
    slot < 0 ||
    slot > current.picks.length
  )
    throw new Error("找不到要编辑的手位。");
  const row: TextLineup = { ...current, picks: current.picks.slice() };
  if (current.buildRefs) row.buildRefs = { ...current.buildRefs };
  base[index] = row;
  function write(hand: number, picks: TextPick[]) {
    if (hand === 0) row.onmyoji = picks.map(({ name }) => name);
    else {
      row.picks[hand - 1] = picks.map(({ name }) => name);
      setGuideBuildRefs(
        row,
        hand,
        picks.map(({ key }) => key),
      );
    }
  }
  const old = textHand(current, slot);
  let build: BuildChoice | undefined;
  const change = editPicks(
    old,
    target.candidate ?? 0,
    edit,
    ({ name: requested, buildKey }) => {
      const name = requested.trim();
      if (!name) throw new Error("请选择式神或阴阳师。");
      build = selectedBuild(project, slot, name, buildKey);
      const key = build
        ? (build.textIndex === undefined ? "code:" : "") + build.key
        : null;
      return { name: build?.name ?? name, key };
    },
    (a, b) => guideHeroKey(a.name) === guideHeroKey(b.name) && a.key === b.key,
  );
  if (!change) return { project, target };
  write(slot, change.picks);
  return saveTextProject(
    project,
    context,
    next,
    keys,
    { ...lineupTarget, candidate: change.index },
    build,
  );
}

function codeMemberId(name: string, slot: number, build?: BuildChoice) {
  if (build?.heroId) return build.heroId;
  if (slot) {
    const id = formationCatalog().heroId(name);
    if (id) return id;
  } else {
    const matches = guideEditorAssets().masters.filter(
      (master) => guideHeroKey(master.name) === guideHeroKey(name),
    );
    if (matches.length === 1) {
      const id = Number(matches[0].id);
      if (Number.isSafeInteger(id) && id > 0) return id;
    }
  }
  throw new Error(
    slot ? "找不到该式神，请从目录选择。" : "找不到该阴阳师，请从目录选择。",
  );
}

function writeCodeHand(
  draft: TeamEntryDraft,
  slot: number,
  before: DojoAlternative[],
  next: DojoAlternative[],
  config: boolean,
) {
  const [primary, ...other] = next;
  if (primary !== before[0]) {
    // A candidate owns its existing reference, including automatic matching.
    // Do not let a previous first pick's native target take precedence.
    if (slot > 0 && primary && before.includes(primary, 1))
      replaceTeamEntryMember(draft.source, slot, null);
    replaceTeamEntryMember(draft.source, slot, primary?.id ?? null, config);
    if (primary?.buildRef && entryConfigEnabled(draft.source, slot))
      setTeamEntryConfig(draft.source, slot, false);
    setTeamBuildRef(draft, slot, primary?.buildRef);
    if (slot === 0 && primary?.skills)
      draft.source.formation.members[0].skills = primary.skills;
  }
  if (other.length || draft.alternatives?.[slot]) {
    const alternatives = { ...draft.alternatives };
    if (other.length) alternatives[slot] = other;
    else delete alternatives[slot];
    draft.alternatives = Object.keys(alternatives).length
      ? alternatives
      : undefined;
  }
}

function updateCodeReferences(
  project: DojoProject,
  remap: (key: string) => string,
): DojoProject {
  const entries = project.entries.map((entry) => {
    function update(ref: NonNullable<DojoAlternative["buildRef"]>) {
      const old = buildIdFromRef(ref)!;
      const key = remap(old);
      return key === old ? ref : refFromBuildId(key)!;
    }
    let next = entry;
    for (const [slot, old] of Object.entries(entry.buildRefs ?? {})) {
      const ref = update(old);
      if (ref !== old)
        next = { ...next, buildRefs: { ...next.buildRefs, [slot]: ref } };
    }
    for (const [slot, old] of Object.entries(entry.alternatives ?? {})) {
      const picks = old.map((pick) => {
        const ref = pick.buildRef && update(pick.buildRef);
        return ref === pick.buildRef ? pick : { ...pick, buildRef: ref };
      });
      if (picks.some((pick, i) => pick !== old[i]))
        next = {
          ...next,
          alternatives: { ...next.alternatives, [slot]: picks },
        };
    }
    return next;
  });
  const guide = project.guide;
  const matchups = guide?.draft.matchups.map((matchup) => {
    function update<T extends Pick<TextLineup, "buildRefs">>(row: T): T {
      let next = row;
      for (const [slot, old] of Object.entries(row.buildRefs ?? {})) {
        const refs = old.map((ref) =>
          ref?.startsWith("code:") ? "code:" + remap(ref.slice(5)) : ref,
        );
        if (refs.some((ref, i) => ref !== old[i]))
          next = { ...next, buildRefs: { ...next.buildRefs, [slot]: refs } };
      }
      return next;
    }
    const base = matchup.base.map(update);
    const changes = matchup.changes.map(update);
    return base.some((line, i) => line !== matchup.base[i]) ||
      changes.some((line, i) => line !== matchup.changes[i])
      ? { ...matchup, base, changes }
      : matchup;
  });
  return {
    ...project,
    entries,
    ...(guide &&
    matchups?.some((matchup, i) => matchup !== guide.draft.matchups[i])
      ? { guide: { ...guide, draft: { ...guide.draft, matchups } } }
      : {}),
  };
}

// Promote just the displaced member, never the original team or its QR.
function retainEquipment(source: TeamEntrySource, slot: number, title: string) {
  const entry = newDojoEntry("config", title);
  const saved = entry.source as TeamEntrySource;
  const member = source.formation.members[slot];
  saved.formation.members[1] = { ...member, index: 1 };
  const target = entryTarget(source, slot);
  if (target) saved.editableTargets = [{ ...target, entityIndex: 1 }];
  setTeamEntryConfig(saved, 1, true);
  return { ...entry, explicitOnly: true as const };
}

function editCode(
  project: DojoProject,
  target: GameTarget,
  edit: GameEdit,
  context: NonNullable<ReturnType<typeof entryContext>>,
): GameUpdate {
  const { entry, isBattle } = context;
  const lineupTarget = { ...target, entryId: entry.id, lineupId: entry.id };
  if (edit.type === "text") {
    const value = cleanTeamText(edit.value);
    const draft = createTeamEntryDraft(entry);
    if (
      project.layout !== "dojo" &&
      edit.field === "operations" &&
      draft.operation === undefined
    ) {
      if (value === draft.source.formation.teamDescription)
        return { project, target };
      draft.source.formation.teamDescription = value;
    } else {
      const field =
        edit.field === "label"
          ? "title"
          : edit.field === "condition"
            ? "scene"
            : "operation";
      const current =
        draft[field] ??
        (field === "operation" ? draft.source.formation.teamDescription : "");
      if (value === current) return { project, target };
      draft[field] = value;
    }
    const saved = applyTeamEntryDraft(entry, draft);
    if (sameJson(saved, entry)) return { project, target };
    return {
      project: {
        ...project,
        entries: project.entries.map((row) => (row === entry ? saved : row)),
      },
      target: lineupTarget,
    };
  }
  const draft = createTeamEntryDraft(entry);
  const { source } = draft;
  const slot = target.slot;
  if (
    slot === undefined ||
    !Number.isInteger(slot) ||
    slot < 0 ||
    slot >= source.slotCount ||
    !source.formation.members[slot]
  )
    throw new Error("找不到要编辑的手位。");
  const config = project.layout === "dojo" && entry.role === "config";
  let build: BuildChoice | undefined;
  const old = codeHand(draft, slot);
  const change = editPicks(
    old,
    target.candidate ?? 0,
    edit,
    ({ name: requested, buildKey }) => {
      const name = requested.trim();
      if (!isBattle && buildKey !== undefined)
        throw new Error("此阵容的御魂配装请在手位内编辑。");
      build = selectedBuild(project, slot, name, buildKey);
      return {
        id: codeMemberId(name, slot, build),
        buildRef: refFromBuildId(build?.key),
      };
    },
    (a, b) =>
      a.id === b.id &&
      buildIdFromRef(a.buildRef) === buildIdFromRef(b.buildRef),
  );
  if (!change) return { project, target };
  const battlePrimary = isBattle && slot > 0 && !target.candidate;
  const retained =
    battlePrimary && hasMemberEquipment(source, slot)
      ? retainEquipment(source, slot, entry.title || "御魂配置")
      : undefined;
  // Starting from an empty slot also clears inline data when only the reference changes.
  if (battlePrimary) replaceTeamEntryMember(source, slot, null);
  writeCodeHand(draft, slot, old, change.picks, config);
  const nextTarget = { ...lineupTarget, candidate: change.index };
  const error = teamEntryDraftError(entry, draft);
  if (error) throw new Error(error);
  if (config && old[0]?.id !== change.picks[0]?.id) {
    const removed = entry.id + ":" + slot;
    updateCodeReferences(project, (key) => {
      if (key === removed)
        throw new Error("本手配装仍在其他阵容中使用，请先更改引用。");
      return key;
    });
  }
  if (!teamEntryDraftChanged(entry, draft)) return { project, target };
  if (
    config
      ? !hasLinkedBuild(source)
      : isBattle &&
        !source.formation.members.slice(1).some(({ occupied }) => occupied)
  )
    throw new Error(
      config ? "请为至少一位式神启用御魂配置。" : "请至少选择一位式神。",
    );
  const edited = applyTeamEntryDraft(entry, draft);
  const entries = project.entries.map((row) => (row === entry ? edited : row));
  if (retained) entries.push(retained);
  const next: DojoProject = {
    ...project,
    entries,
    ...(build?.textIndex !== undefined
      ? { guide: withTextBuildId(project, build) }
      : {}),
  };
  return { project: next, target: nextTarget };
}

export function applyGameEdit(
  project: DojoProject,
  target: GameTarget,
  edit: GameEdit,
): GameUpdate {
  const text = textMatchup(project, target);
  const code = entryContext(project, target);
  if (text && !code) return editTextMatchup(project, target, edit, text);
  if (code && !text) return editCode(project, target, edit, code);
  throw new Error("找不到唯一的阵容，请重新选中条目。");
}
