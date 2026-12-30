import {
  createBuiltinTeamTemplates,
  DEFAULT_TEAM_TEMPLATE_ID,
} from "@/configs/teamTemplates";
import type { GraphDocument, GraphEdge, GraphNode } from "@/ts/schema";
import type { DojoEntry, DojoProject } from "@/types/dojo";
import type { TeamTemplateData } from "@/types/teamTemplate";
import { textHeight } from "./linkedTeamLayout";
import { guideMemberNames } from "./guideSummary";
import { bounds, forEachPoint } from "./teamCardLayout";
import {
  cleanTeamText,
  projectTeamCodeFormation,
  resolveTeamCodeFormation,
} from "./teamCodeProjection";
import { instantiateTeamTemplate, validateTemplateGraph } from "./teamTemplate";
import { createTeamVideoCover } from "./teamVideoCover";
import { isRegularLongContent } from "./longContent";
import { buildRegularGuide } from "./dreamFlightLayout";

type RoutedEdge = GraphEdge & {
  sourceAnchorId?: string;
  targetAnchorId?: string;
};

const key = (...parts: (string | number | undefined)[]) =>
  parts.map((part) => encodeURIComponent(part ?? "")).join(":");

function bindingKey(node: GraphNode, nodes: Map<string, GraphNode>): string {
  const b = node.properties.templateBinding;
  switch (b?.kind) {
    case "asset":
      return key(b.kind, b.slot, b.role, b.index);
    case "assetName":
      return key(b.kind, bindingKey(nodes.get(b.ownerId)!, nodes));
    case "display":
    case "memberText":
      return key(b.kind, b.field, b.slot);
    case "guide":
      return key(b.kind, b.variant, b.field, b.slot, b.decoration ? 1 : 0);
    case "text":
      return key(b.kind, b.field);
    case "member":
      return key(b.kind, b.slot);
    case "team":
    case "teamQr":
      return b.kind;
    default:
      return "";
  }
}

function placeCard(
  graph: GraphDocument,
  id: string,
  top: number,
  layout: string,
  design: string,
  origins: ReadonlyMap<string, string>,
) {
  const box = bounds(graph);
  if (!box) throw new Error("阵容卡片没有可展示的内容");
  const dx = -box.left;
  const dy = top - box.top;
  const move = (point: { x: number; y: number }) => {
    point.x += dx;
    point.y += dy;
  };
  const nodes = new Map(graph.nodes.map((node) => [node.id, node]));
  const counts = new Map<string, number>();
  const unique = (base: string) => {
    const count = counts.get(base) ?? 0;
    counts.set(base, count + 1);
    return `${base}:${count}`;
  };
  const ids = new Map(
    graph.nodes.map((node) => {
      const { id: oldId, type, properties } = node;
      const binding = bindingKey(node, nodes);
      const origin = origins.get(oldId);
      const paper = oldId.startsWith("videoCover_");
      // Built-in designs share bound fields across themes. Fixed decorations
      // follow their original template node, including repeated copies.
      const authored =
        origin && key(design, origin, JSON.stringify(properties.templateScope));
      const identity =
        (layout === "custom" && key(authored, binding)) ||
        binding ||
        (layout === "cover"
          ? type === "imageNode"
            ? "art"
            : properties.meta?.name
          : properties.meta?.name === "底纸"
            ? "paper"
            : authored);
      const prefix = paper ? "videoCover_" : "regular_";
      return [oldId, prefix + unique(key(id, layout, "node", type, identity))];
    }),
  );
  for (const node of graph.nodes) {
    node.id = ids.get(node.id)!;
    node.x! += dx;
    node.y! += dy;
    forEachPoint(node, move);
    const p = node.properties;
    p.meta = { ...p.meta, teamCardId: id };
    if (node.children)
      node.children = node.children.map((child) => ids.get(child)!);
    if (p.children) p.children = p.children.map((child) => ids.get(child)!);
    if (p.meta.groupId) p.meta.groupId = ids.get(p.meta.groupId);
    if (p.meta.assetNameOwnerId)
      p.meta.assetNameOwnerId = ids.get(p.meta.assetNameOwnerId);
    if (p.assetName?.labelNodeId)
      p.assetName.labelNodeId = ids.get(p.assetName.labelNodeId);
    if (p.templateBinding?.kind === "assetName")
      p.templateBinding.ownerId = ids.get(p.templateBinding.ownerId)!;
  }
  for (const edge of graph.edges as RoutedEdge[]) {
    for (const [end, anchor] of [
      ["sourceNodeId", "sourceAnchorId"],
      ["targetNodeId", "targetAnchorId"],
    ] as const) {
      const old = edge[end];
      edge[end] = ids.get(old)!;
      const original = [old, origins.get(old)].find(
        (candidate) => candidate && edge[anchor]?.startsWith(candidate),
      );
      if (original)
        edge[anchor] = edge[end] + edge[anchor]!.slice(original.length);
    }
    edge.id =
      "regular_" +
      unique(
        key(
          id,
          layout,
          "edge",
          edge.type,
          edge.sourceNodeId,
          edge.targetNodeId,
        ),
      );
    forEachPoint(edge, move);
  }
  return box.bottom + dy;
}

function basicGraph(entry: DojoEntry, data: TeamTemplateData) {
  const graph = projectTeamCodeFormation({
    ...entry.source,
    teamName: data.teamName,
  }).fileList[0].graphRawData as GraphDocument;
  const slots = data.members.flatMap((member, slot) =>
    member.main ? [slot] : [],
  );
  let slot = 0;
  let index = 0;
  for (const node of graph.nodes) {
    const p = node.properties;
    if (node.type === "textNode") {
      p.templateBinding = {
        kind: "text",
        field: node === graph.nodes[0] ? "teamName" : "teamDescription",
      };
    } else if (p.assetLibrary === "onmyoji" || p.assetLibrary === "shikigami") {
      slot = slots.shift()!;
      index = 0;
      p.templateBinding = { kind: "asset", role: "main", slot, index };
    } else {
      p.templateBinding = {
        kind: "asset",
        role: slot === 0 ? "skill" : "yuhun",
        slot,
        index: index++,
      };
    }
  }
  return graph;
}

function coverGraph(project: DojoProject, data: TeamTemplateData) {
  const { names, mode, rules } = project.presentation;
  const labels = guideMemberNames(
    data,
    names ?? "full",
    mode === "original" ? undefined : rules,
  );
  const graph = createTeamVideoCover(
    {
      ...data,
      members: data.members.map((member, slot) =>
        member.main
          ? { ...member, main: { ...member.main, name: labels[slot] } }
          : member,
      ),
    },
    { theme: project.theme, subtitle: project.note },
  );
  const byId = new Map(graph.nodes.map((node) => [node.id, node]));
  for (const node of graph.nodes) {
    const p = node.properties;
    const binding = p.templateBinding;
    if (binding?.kind !== "asset" || !p.assetName) continue;
    const original = data.members[binding.slot].main;
    p.selectedAsset = original;
    p.assetName.lastSyncedAssetName = original?.name ?? "";
    if (!project.showNames && binding.slot) {
      p.assetName.visible = false;
      byId.get(p.assetName.labelNodeId!)!.properties.meta!.visible = false;
    }
  }
  return graph;
}

function applyBuiltinVisibility(
  graph: GraphDocument,
  project: DojoProject,
  data: TeamTemplateData,
) {
  const hasQr = graph.nodes.some(
    ({ properties: p }) =>
      p.templateBinding?.kind === "teamQr" && p.meta?.visible,
  );
  for (const { properties: p } of graph.nodes) {
    const b = p.templateBinding;
    const name = p.meta?.name ?? "";
    // Legacy cards have fixed text boxes. Fit authored lines without moving
    // the artwork or the rows below them.
    const authored =
      b?.kind === "display" && b.field === "speedChain" && data.speedChain
        ? (b.prefix ?? "") + data.speedChain + (b.suffix ?? "")
        : b?.kind === "text" && b.field === "teamDescription"
          ? data.teamDescription
          : "";
    const { textStyle, width, height } = p.style;
    if (authored && textStyle?.fontSize && width && height) {
      let size = textStyle.fontSize;
      while (size > 14 && textHeight(authored, width, size) > height) size--;
      textStyle.fontSize = size;
    }
    const nameHidden =
      !project.showNames &&
      b?.kind === "display" &&
      b.field === "name" &&
      b.slot > 0;
    const speedHidden =
      !project.showSpeed &&
      ((b?.kind === "display" &&
        (b.field === "speedChain" || b.field === "speed")) ||
        /^(?:配速|海蓝配速|行序|行动条)/.test(name));
    const qrHidden =
      !hasQr &&
      (/^(?:二维码|扫码|码角标|导入方法|导入白纸净边|导入入口|原码辉光|识别讯号|折扇穗与邮戳)/.test(
        name,
      ) ||
        (!data.teamDescription &&
          b?.kind === "text" &&
          b.field === "teamDescription" &&
          /(?:扫码|二维码|识别导入|识别本图)/.test(b.emptyText ?? "")));
    if (nameHidden || speedHidden || qrHidden)
      p.meta = { ...p.meta, visible: false };
  }
}

export function showsRegularQr(project: DojoProject) {
  if (!project.showQr || project.presentation.rules?.hidden?.includes("qr"))
    return false;
  if (isRegularLongContent(project)) return true;
  if (project.layout === "cover") return false;
  return project.customTemplate
    ? project.customTemplate.graph.nodes.some(
        (node) => node.properties.templateBinding?.kind === "teamQr",
      )
    : !!project.theme;
}

export function buildRegularGraph(
  project: DojoProject,
  qrImages: ReadonlyMap<string, string>,
  live?: GraphDocument,
  mode: "layout" | "baseline" = "layout",
): GraphDocument {
  if (isRegularLongContent(project)) {
    const pages = buildRegularGuide(project, qrImages, live, mode);
    for (const entry of project.entries) {
      validateTemplateGraph({
        nodes: pages.nodes.filter(
          (n) => n.properties.meta?.teamCardId === entry.id,
        ),
        edges: [],
      });
    }
    return pages;
  }
  const graph: GraphDocument = { nodes: [], edges: [] };
  const templates = new Map<
    number,
    ReturnType<typeof createBuiltinTeamTemplates>
  >();
  let top = 0;
  const showQr = showsRegularQr(project);
  for (const entry of project.entries) {
    const formation = resolveTeamCodeFormation(entry.source);
    const data: TeamTemplateData = {
      ...formation,
      members: formation.members.map((member, slot) => {
        const note = entry.columnNotes?.[slot];
        if (
          entry.edited ||
          !note ||
          !member.main ||
          note.heroId !== Number(member.main.id)
        )
          return member;
        const { name, skills, sets, mainStats, metric } = note;
        return {
          ...member,
          main:
            name && project.presentation.names !== "short"
              ? { ...member.main, name }
              : member.main,
          fields: {
            ...member.fields,
            ...(skills && { skills }),
            ...(sets && { sets }),
            ...(mainStats && { mainStats }),
            ...(metric && { metric }),
          },
        };
      }),
      speedChain: entry.speed?.trim(),
      teamDescription: entry.operation ?? formation.teamDescription,
      teamName: cleanTeamText(entry.title) || formation.teamName,
      teamCode: "",
      teamQr: showQr ? qrImages.get(entry.id) : undefined,
    };
    const origins = new Map<string, string>();
    let layout = "portrait";
    let design = project.theme;
    let card: GraphDocument;
    if (project.layout === "cover") {
      layout = "cover";
      card = coverGraph(project, data);
    } else if (!project.customTemplate && design === "") {
      layout = "basic";
      card = basicGraph(entry, data);
    } else {
      const custom = project.customTemplate;
      let template = custom;
      if (custom) layout = "custom";
      else {
        const slots = data.members.length === 7 ? 7 : 6;
        let builtins = templates.get(slots);
        if (!builtins) {
          builtins = createBuiltinTeamTemplates(slots);
          templates.set(slots, builtins);
        }
        template =
          builtins.find((item) => item.id === design) ??
          builtins.find((item) => item.id === DEFAULT_TEAM_TEMPLATE_ID)!;
      }
      design = template!.id;
      card = instantiateTeamTemplate(
        template!,
        data,
        undefined,
        project.presentation,
        origins,
      ).graph;
      for (const node of card.nodes) {
        if (node.properties.groupMeta)
          node.properties.groupMeta.ruleEnabled = false;
      }
      if (!custom) applyBuiltinVisibility(card, project, data);
    }
    top = placeCard(card, entry.id, top, layout, design, origins) + 24;
    validateTemplateGraph(card);
    graph.nodes.push(...card.nodes);
    graph.edges.push(...card.edges);
  }
  return graph;
}
