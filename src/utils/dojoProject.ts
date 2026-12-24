import type { DojoEntry, DojoProject, DojoInput } from "@/types/dojo";
import {
  guideHeightLimit,
  guideNodeLimit,
  longDetailKeys,
  longDisplayDefaults,
  longSectionKeys,
  longTextKeys,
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
import { isOriginalDesign } from "@/configs/originals";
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
      return {
        ...dojoEntry(row),
        id: row.id,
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
    const longPageEdits =
      layout === "dojo" ? readLongPageEdits(p.longPageEdits) : undefined;
    return {
      ...emptyProject(),
      entries,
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
        isOriginalDesign(p.theme) ||
        (layout === "dojo" && isPvpTheme(p.theme)) ||
        (layout === "portrait" && p.theme === "")
          ? p.theme
          : fallbackTheme,
      title: cleanTeamText(p.title),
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
