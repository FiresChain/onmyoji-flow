import type { GraphNode } from "@/ts/schema";
import type { DojoProject } from "@/types/dojo";
import type { GameLineupView, GameTarget } from "@/types/gameWorkspace";
import type { GameConfigRow } from "./gameConfigs";
import { readContentText } from "./contentText";
import type { createGameTargets } from "./gameTargets";
import { contentTextSource } from "./guideContentText";

type Index = ReturnType<typeof createGameTargets>;

function layerName(
  node: GraphNode,
  target: GameTarget | undefined,
  shared: boolean,
) {
  const text = node.type === "textNode";
  switch (target?.field) {
    case "gear":
      return text ? "御魂文字" : "御魂图标";
    case "skill":
      if (node.properties.selectedAsset?.library === "onmyoji")
        return "阴阳师头像";
      return text ? "技能文字" : "技能图标";
    case "name":
      return shared
        ? "共用名称"
        : target.slot === 0
          ? "阴阳师名称"
          : "式神名称";
    case "portrait":
      return target.slot === 0 ? "阴阳师头像" : "式神头像";
    case "operations":
      return "操作说明";
    case "condition":
      return "适用条件";
    case "label":
      return "阵容名称";
  }
  return (
    node.properties.meta?.name ||
    (text
      ? "文字"
      : node.type === "imageNode"
        ? "图片"
        : node.type === "assetSelector"
          ? "素材"
          : "图形")
  );
}

// Number repeated names in this lineup only. Layer identity still comes
// from the original slot and candidate, never from this display label.
function memberLabel(view: GameLineupView, slot: number, candidate?: number) {
  const hand = view.hands[slot] ?? [];
  if (candidate === undefined && hand.length > 1) return "全部候选";
  const member = hand[candidate ?? 0];
  if (!member?.name) return slot === 0 ? "阴阳师" : "待定";
  const matches = view.hands.flat().filter((pick) => pick.name === member.name);
  return matches.length > 1
    ? member.name + " " + (matches.indexOf(member) + 1)
    : member.name;
}

// The selected node owns the pixels. Only the existing edit target owns the
// binding. Never resolve an address from a displayed (possibly local) name.
export function describeLayerBinding(
  project: DojoProject,
  node: GraphNode,
  index: Index | undefined,
  view: GameLineupView | undefined,
  config?: GameConfigRow,
) {
  const target = index?.sectionTarget(node.id);
  const copy = contentTextSource(project, node);
  const hands =
    target?.slot === undefined ? [] : (view?.hands[target.slot] ?? []);
  const shared = target?.candidate === undefined && hands.length > 1;
  const label = copy?.label || layerName(node, target, shared);
  const text =
    node.type === "textNode"
      ? readContentText(node.properties.text).trim()
      : node.properties.selectedAsset?.name;
  const value = text && text.length <= 16 && text !== label ? text : undefined;
  const layer = { id: node.id, label, value, type: node.type };
  if (node.properties.meta?.independentContent === true)
    return { ...layer, path: [] };
  if (copy && !config)
    return { ...layer, path: [project.title || "攻略", copy.label] };
  if (!target || !view || node.properties.templateBinding?.kind === "fixed")
    return { ...layer, path: [] };
  const { slot, field, candidate } = target;
  const scope = index?.sectionKind(target, node.id);
  const line = view.lines.find((row) => row.id === target.lineupId);
  const team = line?.label || view.label || view.condition || "阵容";
  if (slot === undefined) {
    const group =
      scope === "lineup" && !target.lineupId ? view.condition || "本局" : team;
    return { ...layer, path: [group, field === "lineup" ? "阵容" : label] };
  }
  let owner = team;
  if (
    scope === "config" &&
    config?.target.entryId === target.entryId &&
    config.position !== undefined
  )
    owner = "御魂配置 " + config.position;
  else if (scope === "skill" && view.kind === "text") owner = "阴阳师技能";
  return { ...layer, path: [owner, memberLabel(view, slot, candidate)] };
}
