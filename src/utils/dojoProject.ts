import type {
  DojoEntry,
  DojoProject,
  DojoInput,
  MatchupLayout,
} from "@/types/dojo";
import type { GameTarget } from "@/types/gameWorkspace";
import {
  guideHeightLimit,
  regularSwitches,
  type RegularGuideSettings,
  guideNodeLimit,
  longDetailKeys,
  longDisplayDefaults,
  longSectionKeys,
  longTextKeys,
  matchupOperationFontLimit,
  matchupOperationTones,
} from "@/types/dojo";
import {
  restoreGuideProject,
  type GuideProject,
} from "./guideLab/guideProject";
import { validatePresentation } from "@/utils/guidePresentation";
import {
  cleanTeamText,
  resolveTeamCodeFormation,
} from "@/utils/teamCodeProjection";
import { validateTeamTemplate } from "./teamTemplate";
import { DEFAULT_TEAM_TEMPLATE_ID } from "@/configs/teamTemplates";
import { defaultPvpTheme, isPvpTheme } from "@/configs/pvpThemes";
import { readTeamTemplateLibrary } from "./teamTemplateStorage";
import { readLongPageEdits } from "./longPageEdits";
import { isOriginalDesign, isRegularTheme } from "@/configs/originals";
import type { LinkedRole, TeamBuildRef } from "./linkedTeams";
import {
  detectLinkedRole,
  linkedEntryIdPattern,
  readDojoAlternatives,
  readTeamBuildRef,
} from "./linkedTeams";

const emptyProject = (): Omit<DojoProject, "theme"> => ({
  version: 1,
  entries: [],
  title: "",
  note: "",
  presentation: { mode: "suggested", names: "full" },
  showNames: true,
  showSpeed: true,
  showQr: false,
});

export const emptyDojo = (): DojoProject => ({
  ...emptyProject(),
  layout: "dojo",
  dojoLayout: "long",
  longEdition: "article",
  theme: defaultPvpTheme,
});

export function projectFromGuide(guide: GuideProject): DojoProject {
  return {
    ...emptyDojo(),
    title: guide.draft.title,
    theme: guide.theme,
    guide,
  };
}

export function hasProjectContent(project?: DojoProject) {
  return !!(project?.entries.length || project?.guide);
}

/** Only the article layout has a stable group for each matchup. */
export function gameMatchupLayoutId(
  project: DojoProject,
  target?: GameTarget,
): string | undefined {
  if (
    !target ||
    project.layout !== "dojo" ||
    project.dojoLayout !== "long" ||
    project.longEdition !== "article"
  )
    return;

  const matches = project.guide?.keys.matchups ?? [];
  const text = matches.find(({ id }) => id === target.entryId);
  const team = project.entries.find(({ id }) => id === target.entryId);
  const battles = project.entries.filter(({ role }) => role === "battle");
  if (text) {
    if (
      team ||
      battles.some(({ id, matchupId }) => (matchupId ?? id) === text.id) ||
      (target.lineupId &&
        !text.base.includes(target.lineupId) &&
        !text.changes.includes(target.lineupId))
    )
      return;
    return text.id;
  }
  if (!team || team.role !== "battle") return;
  const groupId = team.matchupId ?? team.id;
  if (
    matches.some(({ id }) => id === groupId) ||
    (target.lineupId &&
      !battles.some(
        ({ id, matchupId }) =>
          id === target.lineupId && (matchupId ?? id) === groupId,
      ))
  )
    return;
  return groupId;
}

function readMatchupLayouts(input: unknown) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return;
  const rows = Object.entries(input).flatMap(([id, raw]) => {
    if (
      !linkedEntryIdPattern.test(id) ||
      !raw ||
      typeof raw !== "object" ||
      Array.isArray(raw)
    )
      return [];
    const {
      spacing,
      showNames,
      showBadges,
      operationFontDelta,
      operationTone,
    } = raw as MatchupLayout;
    const result: MatchupLayout = {
      ...(spacing === "tight" || spacing === "wide" ? { spacing } : {}),
      ...(typeof showNames === "boolean" ? { showNames } : {}),
      ...(typeof showBadges === "boolean" ? { showBadges } : {}),
      ...(Number.isInteger(operationFontDelta) &&
      operationFontDelta !== 0 &&
      Math.abs(operationFontDelta) <= matchupOperationFontLimit
        ? { operationFontDelta }
        : {}),
      ...(Object.prototype.hasOwnProperty.call(
        matchupOperationTones,
        operationTone,
      )
        ? { operationTone }
        : {}),
    };
    return Object.keys(result).length ? [[id, result] as const] : [];
  });
  if (rows.length) return Object.fromEntries(rows.slice(0, guideNodeLimit));
}

export function emptyRegular(): DojoProject {
  const project: DojoProject = {
    ...emptyProject(),
    layout: "portrait",
    theme: DEFAULT_TEAM_TEMPLATE_ID,
    showQr: true,
  };
  try {
    const { defaultId, templates } = readTeamTemplateLibrary();
    const custom = templates.find((t) => t.id === defaultId);
    if (custom) {
      project.customTemplate = custom;
      project.presentation = custom.presentation ?? {};
      project.showQr =
        custom.graph.nodes.some(
          (n) => n.properties.templateBinding?.kind === "teamQr",
        ) && !custom.presentation?.rules?.hidden?.includes("qr");
    } else {
      project.theme = defaultId;
      if (!defaultId) project.showQr = false;
    }
  } catch {
    // A malformed local template library must not block opening a blank drawing.
  }
  return project;
}

// Restrict persistence to the public fields consumed by the formation projection.
// Do not retain File, the #TA# payload, transport metadata, or a server envelope.
const fields = [
  "version",
  "teamDescription",
  "members",
  "index",
  "kind",
  "occupied",
  "id",
  "skills",
  "level",
  "yuhunSetGroups",
  "twoPieceEffectIds",
  "shikigamiId",
  "yuhunConfigEnabled",
  "entityIndex",
  "metricId",
  "targetScore",
  "suitRequirements",
  "suitId",
  "effectId",
  "count",
  "name",
  "mainStats",
  "2",
  "4",
  "6",
  "ranges",
  "stat",
  "min",
  "max",
  "percentage",
  "highestStat",
  "extraAttributes",
  "attackPercent",
  "attack",
  "crit",
  "critDamage",
  "sixStarOnly",
  "maxLevelOnly",
  "scope",
  "excludeOccupied",
];
export function displaySource(raw: Record<string, unknown>, validate = true) {
  const { teamName, slotCount, formation, entities, editableTargets } = raw;
  const source = JSON.parse(
    JSON.stringify(
      { teamName, slotCount, formation, entities, editableTargets },
      [
        "teamName",
        "slotCount",
        "formation",
        "entities",
        "editableTargets",
        ...fields,
      ],
    ),
  );
  if (validate) resolveTeamCodeFormation(source);
  return source;
}

function displayBuildRefs(input: unknown, slotCount: number) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return;
  const refs: Record<string, TeamBuildRef> = {};
  for (let index = 1; index < slotCount; index++) {
    const key = String(index);
    const ref = readTeamBuildRef((input as Record<string, unknown>)[key]);
    if (ref) refs[key] = ref;
  }
  // Keep a well-formed reference even if its source is no longer in the dojo.
  return Object.keys(refs).length ? refs : undefined;
}

export function dojoEntry(input: Omit<DojoInput, "code">): DojoEntry {
  const source = displaySource(input.source);
  const buildRefs = displayBuildRefs(input.buildRefs, source.slotCount);
  const alternatives = readDojoAlternatives(
    input.alternatives,
    source,
    buildRefs,
  );
  const role: LinkedRole =
    input.role ?? (alternatives ? "battle" : detectLinkedRole(source));
  return {
    id: crypto.randomUUID(),
    role,
    source,
    title:
      cleanTeamText(input.title) ||
      cleanTeamText(source.teamName) ||
      "未命名阵容",
    ...(input.filename ? { filename: cleanTeamText(input.filename) } : {}),
    ...(input.scene ? { scene: cleanTeamText(input.scene) } : {}),
    ...(input.speed ? { speed: cleanTeamText(input.speed) } : {}),
    ...(typeof input.operation === "string"
      ? { operation: cleanTeamText(input.operation) }
      : {}),
    ...(buildRefs ? { buildRefs } : {}),
    ...(alternatives ? { alternatives, edited: true } : {}),
    ...(typeof input.matchupId === "string" &&
    linkedEntryIdPattern.test(input.matchupId)
      ? { matchupId: input.matchupId }
      : {}),
  };
}

function restoreColumnNotes(row: DojoEntry) {
  const notes: NonNullable<DojoEntry["columnNotes"]> = {};
  if (!row.columnNotes || row.edited) return;
  for (let slot = 1; slot <= 6; slot++) {
    const item = row.columnNotes[slot];
    if (!item || !Number.isSafeInteger(item.heroId) || item.heroId <= 0)
      continue;
    const note = { heroId: item.heroId } as typeof item;
    for (const key of [
      "name",
      "skills",
      "sets",
      "mainStats",
      "metric",
    ] as const) {
      const value = cleanTeamText(item[key]);
      if (value) note[key] = value;
    }
    notes[slot] = note;
  }
  if (Object.keys(notes).length) return notes;
}

function restoreRegular(value: DojoProject["regular"]) {
  if (!value || typeof value !== "object") return;
  const result: RegularGuideSettings = {};
  for (const key of ["prefaceText", "footerText"] as const) {
    const text = cleanTeamText(value[key]);
    if (text) result[key] = text;
  }
  for (const key of regularSwitches)
    if (typeof value[key] === "boolean") result[key] = value[key];
  if (
    value.master === "auto" ||
    value.master === "icons" ||
    value.master === "both" ||
    value.master === "text" ||
    value.master === "hidden"
  )
    result.master = value.master;
  if (value.qrPosition === "right" || value.qrPosition === "below")
    result.qrPosition = value.qrPosition;
  if (typeof value.coverUrl === "string" && value.coverUrl)
    result.coverUrl = value.coverUrl;
  const a = value.authorContent;
  if (
    a &&
    typeof a.name === "string" &&
    typeof a.bio === "string" &&
    typeof a.avatar === "string"
  )
    result.authorContent = { name: a.name, bio: a.bio, avatar: a.avatar };
  return Object.keys(result).length ? result : undefined;
}

// Legacy and malformed optional project data must not invalidate the drawing.
export function restoreDojo(input: unknown): DojoProject | undefined {
  const p = input as DojoProject;
  if (p?.version !== 1 || !Array.isArray(p.entries)) return;
  try {
    const layout = p.layout ?? "dojo";
    if (!["portrait", "cover", "dojo"].includes(layout)) return;
    const pending = layout === "dojo" ? p.pendingLongContent : undefined;
    const author = pending?.author;
    const pendingLongContent = {
      ...(typeof pending?.cover === "string" &&
        pending.cover && { cover: pending.cover }),
      ...(author &&
        typeof author.name === "string" &&
        typeof author.bio === "string" &&
        typeof author.avatar === "string" && {
          author: { name: author.name, bio: author.bio, avatar: author.avatar },
        }),
    };
    const sections =
      layout === "dojo"
        ? longSectionKeys.filter(
            (key) => typeof p.longSections?.[key] === "boolean",
          )
        : [];
    const details =
      layout === "dojo"
        ? longDetailKeys.filter(
            (key) => typeof p.longDetails?.[key] === "boolean",
          )
        : [];
    const display = Object.keys(longDisplayDefaults).flatMap((key) => {
      const mode = p.longDisplay?.[key as keyof typeof longDisplayDefaults];
      return mode === "both" || mode === "icons" || mode === "text"
        ? [[key, mode]]
        : [];
    });
    const bodyHeights =
      layout === "dojo" &&
      p.longBodyHeights &&
      typeof p.longBodyHeights === "object"
        ? Object.entries(p.longBodyHeights)
            .filter(
              ([id, h]) =>
                id.length <= 2048 &&
                /^dojo_[\w%.-]+$/.test(id) &&
                Number.isFinite(h) &&
                h >= 0 &&
                h <= guideHeightLimit,
            )
            .slice(0, guideNodeLimit)
        : [];
    const heights =
      layout === "dojo"
        ? longTextKeys.flatMap((key) => {
            const height = p.longTextHeights?.[key];
            return typeof height === "number" &&
              Number.isFinite(height) &&
              height > 0 &&
              height <= guideHeightLimit
              ? [[key, Math.ceil(height)]]
              : [];
          })
        : [];
    const guide = layout === "dojo" ? restoreGuideProject(p.guide) : undefined;
    const ids = new Set<string>(
      guide
        ? [
            ...guide.keys.matchups.map((m) => m.id),
            ...guide.keys.builds,
            ...guide.keys.onmyoji,
            ...guide.keys.unresolved,
          ]
        : [],
    );
    const entries = p.entries.map((row) => {
      if (
        typeof row.id !== "string" ||
        !linkedEntryIdPattern.test(row.id) ||
        ids.has(row.id) ||
        !["config", "battle"].includes(row.role)
      )
        throw Error();
      ids.add(row.id);
      const columnNotes = layout !== "dojo" && restoreColumnNotes(row);
      return {
        ...dojoEntry(row),
        ...(columnNotes && { columnNotes }),
        id: row.id,
        ...(row.role === "config" && row.explicitOnly === true
          ? { explicitOnly: true as const }
          : {}),
        ...(row.edited === true ? { edited: true as const } : {}),
        ...(typeof row.qrModules === "number" &&
        row.qrModules >= 29 &&
        row.qrModules <= 185 &&
        row.qrModules % 4 === 1
          ? { qrModules: row.qrModules }
          : {}),
        ...(typeof row.fingerprint === "string" &&
        /^[a-f0-9]{64}$/.test(row.fingerprint)
          ? { fingerprint: row.fingerprint }
          : {}),
      };
    });
    const origin =
      p.origin && Number.isFinite(p.origin.x) && Number.isFinite(p.origin.y)
        ? { x: p.origin.x, y: p.origin.y }
        : undefined;
    // Keep the historical cover for saved projects without a valid PVP theme.
    const fallbackTheme =
      layout === "dojo" ? "builtin-sakura" : DEFAULT_TEAM_TEMPLATE_ID;
    const regular = layout === "dojo" ? undefined : restoreRegular(p.regular);
    const longPageEdits =
      layout === "dojo" ? readLongPageEdits(p.longPageEdits) : undefined;
    const matchupLayouts =
      layout === "dojo" && p.longEdition === "article"
        ? readMatchupLayouts(p.matchupLayouts)
        : undefined;
    return {
      ...emptyProject(),
      entries,
      ...(regular && { regular }),
      ...(guide && { guide }),
      layout,
      ...(layout === "dojo"
        ? { dojoLayout: p.dojoLayout === "long" ? "long" : "pages" }
        : {}),
      ...(p.customTemplate
        ? { customTemplate: validateTeamTemplate(p.customTemplate) }
        : {}),
      origin,
      theme:
        (layout === "dojo"
          ? isOriginalDesign(p.theme)
          : isRegularTheme(p.theme)) ||
        (layout === "dojo" && isPvpTheme(p.theme)) ||
        (layout === "portrait" && p.theme === "")
          ? p.theme
          : fallbackTheme,
      title: cleanTeamText(p.title),
      ...(layout !== "dojo" &&
        cleanTeamText(p.byline) && { byline: cleanTeamText(p.byline) }),
      note: cleanTeamText(p.note),
      presentation: validatePresentation(p.presentation ?? {}),
      showNames: p.showNames !== false,
      showSpeed: p.showSpeed !== false,
      showQr: p.showQr === true,
      ...(Object.keys(pendingLongContent).length && { pendingLongContent }),
      ...(layout === "dojo" &&
        p.longEdition === "article" && { longEdition: "article" as const }),
      ...(layout === "dojo" &&
        display.length && { longDisplay: Object.fromEntries(display) }),
      ...(details.length && {
        longDetails: Object.fromEntries(
          details.map((key) => [key, p.longDetails![key]]),
        ),
      }),
      ...(sections.length && {
        longSections: Object.fromEntries(
          sections.map((key) => [key, p.longSections![key]]),
        ),
      }),
      ...(matchupLayouts && { matchupLayouts }),
      ...(bodyHeights.length && {
        longBodyHeights: Object.fromEntries(bodyHeights),
      }),
      ...(heights.length && { longTextHeights: Object.fromEntries(heights) }),
      ...(longPageEdits && { longPageEdits }),
      ...(sections.includes("preface") &&
        Number.isFinite(p.prefaceHeight) &&
        p.prefaceHeight! > 0 &&
        p.prefaceHeight! <= guideHeightLimit && {
          prefaceHeight: p.prefaceHeight,
        }),
    };
  } catch {
    return;
  }
}
