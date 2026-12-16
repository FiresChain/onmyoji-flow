import type { GraphDocument } from "@/ts/schema";
import type { DojoEntry, DojoProject } from "@/types/dojo";
import { createDojoLongPage } from "./dojoLongLayout";
import { createLinkedPages } from "./linkedTeamLayout";
import { linkTeams, type LinkedGroup, type LinkedResult } from "./linkedTeams";

export function hasGroupedLongConfigs(graph: GraphDocument): boolean {
  return graph.nodes.some(({ id }) =>
    /^dojo_[\w-]+_config_(?:titleBand|heading|empty|tableHeading(?:_\w+)?)$/.test(
      id,
    ),
  );
}

export function buildDojoGraph(
  project: DojoProject,
  qrImages?: ReadonlyMap<string, string>,
  { legacyGroupedConfigs }: { legacyGroupedConfigs?: boolean } = {},
): { graph: GraphDocument; result: LinkedResult } {
  const result = linkTeams(
    project.entries.map((entry) => ({ ...entry, code: "" })),
    project.presentation,
  );
  // linkTeams preserves the input order within each role.
  const groups = { battle: result.battles, config: result.configs };
  const next = { battle: 0, config: 0 };
  const entries = new Map<LinkedGroup, DojoEntry>();
  const images = new Map<LinkedGroup, { url: string; modules?: number }>();
  for (const entry of project.entries) {
    const group = groups[entry.role][next[entry.role]++];
    entries.set(group, entry);
    const image = project.showQr && qrImages?.get(entry.id);
    if (image) images.set(group, { url: image, modules: entry.qrModules });
  }

  const continuous = project.dojoLayout === "long";
  const assemble = continuous ? createDojoLongPage : createLinkedPages;
  const pages = assemble(result, {
    theme: project.theme,
    title: project.title,
    note: project.note,
    showNames: project.showNames,
    showSpeed: project.showSpeed,
    showEmptyConfigs: true,
    legacyGroupedConfigs,
    qrImages: images,
    placeNode({ node, group, key, shared }) {
      const { id } = entries.get(group)!;
      // One global heading and paper survive sorting or moving the first team.
      node.id = continuous && shared ? `dojo_long_${key}` : `dojo_${id}_${key}`;
      const appendix =
        continuous && (key.endsWith("_teamQr") || key.endsWith("_qrCaption"));
      node.properties.meta = {
        ...node.properties.meta,
        dojoEntryId: id,
        ...(shared || appendix ? { dojoShared: true } : {}),
      };
    },
  });

  const graph: GraphDocument = { nodes: [], edges: [] };
  let top = 0;
  for (const page of pages) {
    for (const node of page.nodes) {
      node.y = node.y! + top;
      graph.nodes.push(node);
    }
    top += page.nodes[0].properties.style.height;
  }
  return { graph, result };
}
