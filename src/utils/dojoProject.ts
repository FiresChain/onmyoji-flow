import type { DojoEntry, DojoProject, DojoInput } from "@/types/dojo";
import { validatePresentation } from "@/utils/guidePresentation";
import {
  cleanTeamText,
  resolveTeamCodeFormation,
} from "@/utils/teamCodeProjection";
import { validateTeamTemplate } from "./teamTemplate";
import { DEFAULT_TEAM_TEMPLATE_ID } from "@/configs/teamTemplates";
import { readTeamTemplateLibrary } from "./teamTemplateStorage";
import { isOriginalDesign } from "@/configs/originals";
import type { LinkedRole } from "./linkedTeams";
import { detectLinkedRole } from "./linkedTeams";

const emptyProject = (): DojoProject => ({
  version: 1,
  entries: [],
  theme: "builtin-sakura",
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
});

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
function displaySource(raw: Record<string, unknown>) {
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
  resolveTeamCodeFormation(source);
  return source;
}
export function dojoEntry(input: Omit<DojoInput, "code">): DojoEntry {
  const source = displaySource(input.source);
  const role: LinkedRole = input.role ?? detectLinkedRole(source);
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
  };
}

// Legacy and malformed optional project data must not invalidate the drawing.
export function restoreDojo(input: unknown): DojoProject | undefined {
  const p = input as DojoProject;
  if (p?.version !== 1 || !Array.isArray(p.entries)) return;
  try {
    const layout = p.layout ?? "dojo";
    if (!["portrait", "cover", "dojo"].includes(layout)) return;
    const ids = new Set<string>();
    const entries = p.entries.map((row) => {
      if (
        typeof row.id !== "string" ||
        !/^[a-zA-Z0-9_-]{1,96}$/.test(row.id) ||
        ids.has(row.id) ||
        !["config", "battle"].includes(row.role)
      )
        throw Error();
      ids.add(row.id);
      return {
        ...dojoEntry(row),
        id: row.id,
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
    return {
      ...emptyProject(),
      entries,
      layout,
      ...(layout === "dojo"
        ? { dojoLayout: p.dojoLayout === "long" ? "long" : "pages" }
        : {}),
      ...(p.customTemplate
        ? { customTemplate: validateTeamTemplate(p.customTemplate) }
        : {}),
      origin,
      theme:
        isOriginalDesign(p.theme) || (layout === "portrait" && p.theme === "")
          ? p.theme
          : layout === "dojo"
            ? "builtin-sakura"
            : DEFAULT_TEAM_TEMPLATE_ID,
      title: cleanTeamText(p.title),
      note: cleanTeamText(p.note),
      presentation: validatePresentation(p.presentation ?? {}),
      showNames: p.showNames !== false,
      showSpeed: p.showSpeed !== false,
      showQr: p.showQr === true,
    };
  } catch {
    return;
  }
}
