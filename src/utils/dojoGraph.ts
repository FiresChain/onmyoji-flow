import type { LegacyBuildRows } from "./guideAppendixRows";
import type { PvpEdition } from "./linkedTeamArt";
import type { GraphDocument } from "@/ts/schema";
import {
  guideHeightLimit,
  guideNodeLimit,
  type DojoEntry,
  type DojoProject,
} from "@/types/dojo";
import { createDojoLongPage } from "./dojoLongLayout";
import { withGuideOrder, orderedGuideItems, configBlocks } from "./guideOrder";
import { projectTextGuide } from "./dojoTextProjection";
import { createLinkedPages } from "./linkedTeamLayout";
import {
  linkTeamSources,
  type LinkedGroup,
  type LinkedResult,
} from "./linkedTeams";

export function hasGroupedLongConfigs(graph: GraphDocument): boolean {
  return graph.nodes.some(({ id }) =>
    /^dojo_[\w-]+_config_(?:titleBand|heading|empty|tableHeading(?:_\w+)?)$/.test(
      id,
    ),
  );
}

export function hasLegacyGuidePreface(graph: GraphDocument): boolean {
  return graph.nodes.some(({ id }) =>
    /^dojo_[\w-]+_page_(?:noticePaper|noticeSeal|noticeHeading|noticeText|corners)$/.test(
      id,
    ),
  );
}

export function hasLegacyGuideDetails(graph: GraphDocument) {
  return graph.nodes.some(
    (node) =>
      node.id.startsWith("linkedPaper_") &&
      node.id.includes("dojo_") &&
      !node.properties.meta?.compactGuide,
  );
}

export function hasLegacyConfigPages(
  project: DojoProject,
  graph: GraphDocument,
) {
  if (project.dojoLayout === "long" || !project.guide?.keys.builds.length)
    return false;
  const ids = new Set(
    graph.nodes
      .filter((node) => node.id.startsWith("linkedPaper_dojo_"))
      .map((node) => node.properties.meta?.dojoEntryId),
  );
  if (!ids.size) return false;
  const builds = project.guide.keys.builds;
  const starts = new Set(
    configBlocks(withGuideOrder(project)).map((block) => block[0]),
  );
  // Older pages fit six rows and could start the first text group inside an
  // imported team's page. Never infer a layout change from unrelated raw nodes.
  return (
    builds.some((id) => !starts.has(id) && ids.has(id)) ||
    (!ids.has(builds[0]) &&
      project.entries.some(
        (entry) => entry.role === "config" && ids.has(entry.id),
      ))
  );
}

export function projectLinkedResult(project: DojoProject): LinkedResult {
  const text =
    project.guide && projectTextGuide(project.guide, project.presentation);
  const { result, resolveTextBuild } = linkTeamSources(
    project.entries.map((entry) => ({ ...entry, code: "" })),
    project.presentation,
    text?.builds,
  );
  if (text) {
    result.configs.push(...text.configs);
    result.battles.push(...text.battles(resolveTextBuild));
    result.skills = text.skills;
    result.unresolved = text.unresolved;
  }
  const ordered = withGuideOrder(project);
  const id = (group: LinkedGroup) => group.entryId ?? "";
  result.battles = orderedGuideItems(ordered, "battle", result.battles, id);
  result.configs = orderedGuideItems(ordered, "config", result.configs, id);
  const starts = new Set(configBlocks(ordered).map((block) => block[0]));
  for (const group of result.configs) {
    if (group.textConfig && starts.has(id(group))) group.startsGroup = true;
  }
  return result;
}

export function buildDojoGraph(
  project: DojoProject,
  qrImages?: ReadonlyMap<string, string>,
  {
    legacyGroupedConfigs,
    pvpEdition,
    legacyLongLayout,
    legacyBuildRows,
    legacyGuidePreface,
    legacyDetails,
    legacyConfigPages,
    prefaceText,
    retainedCaptions,
  }: {
    legacyGroupedConfigs?: boolean;
    pvpEdition?: PvpEdition;
    legacyLongLayout?: boolean;
    legacyBuildRows?: LegacyBuildRows;
    legacyGuidePreface?: boolean;
    legacyDetails?: boolean;
    legacyConfigPages?: boolean;
    prefaceText?: string;
    retainedCaptions?: ReadonlySet<string>;
  } = {},
): { graph: GraphDocument; result: LinkedResult } {
  const result = projectLinkedResult(project);
  const entries = new Map<string, DojoEntry>(
    project.entries.map((entry) => [entry.id, entry]),
  );
  const continuous = project.dojoLayout === "long";
  const images = new Map<LinkedGroup, { url: string; modules?: number }>();
  for (const group of [...result.battles, ...result.configs]) {
    const entry = entries.get(group.entryId!);
    if (!entry || entry.edited || group.alternatives) continue;
    const url = project.showQr ? qrImages?.get(entry.id) : undefined;
    // A hidden appendix can keep its authored captions and positions without
    // embedding its codes in the saved artwork.
    if (
      url ||
      (continuous && !project.showQr && retainedCaptions?.has(entry.id))
    )
      images.set(group, { url: url ?? "", modules: entry.qrModules });
  }

  const elementId = (group: LinkedGroup, key: string, shared: boolean) => {
    const id = group.entryId;
    // One global heading and paper survive sorting or moving the first team.
    const part =
      group.partId && key.startsWith("battle_")
        ? key.replace("battle_", `battle_${group.partId}_`)
        : group.partId && shared
          ? `${group.partId}_${key}`
          : key;
    return continuous && shared ? `dojo_long_${key}` : `dojo_${id}_${part}`;
  };
  const assemble = continuous ? createDojoLongPage : createLinkedPages;
  const options: Parameters<typeof createDojoLongPage>[1] = {
    pvpEdition,
    legacyLongLayout,
    legacyBuildRows,
    theme: project.theme,
    title: project.title || "阵容攻略",
    legacyNote: legacyGuidePreface ? project.note : undefined,
    legacyDetails,
    legacyConfigPages,
    showNames: project.showNames,
    showSpeed: project.showSpeed,
    showCodes: project.showQr,
    keepLineupLayers: continuous,
    showEmptyConfigs: true,
    legacyGroupedConfigs,
    longEdition: project.longEdition,
    longDisplay: project.longDisplay,
    longSections: project.longSections,
    longDetails: project.longDetails,
    prefaceHeight: project.prefaceHeight,
    longTextHeights: project.longTextHeights,
    prefaceText,
    qrImages: images,
    measureTextHeight: continuous
      ? (group, key, shared) => {
          const id = elementId(group, key, shared);
          return project.longBodyHeights?.[id];
        }
      : undefined,
    placeNode({ node, group, key, shared }) {
      const id = group.entryId;
      node.id = elementId(group, key, shared);
      const appendix =
        continuous && (key.endsWith("_teamQr") || key.endsWith("_qrCaption"));
      node.properties.meta = {
        ...node.properties.meta,
        dojoEntryId: id,
        ...(key === "page_paper" && !legacyDetails
          ? { compactGuide: true as const }
          : {}),
        ...(shared || appendix ? { dojoShared: true } : {}),
      };
    },
  };
  const pages = assemble(result, options);

  const graph: GraphDocument = { nodes: [], edges: [] };
  let top = 0;
  for (const page of pages) {
    if (
      project.guide &&
      (page.nodes[0].properties.style.height > guideHeightLimit ||
        page.nodes.length > guideNodeLimit)
    )
      throw new RangeError("攻略内容过长，请拆成多张画布后生成。");
    for (const node of page.nodes) {
      node.y = node.y! + top;
      graph.nodes.push(node);
    }
    top += page.nodes[0].properties.style.height;
  }
  return { graph, result };
}
