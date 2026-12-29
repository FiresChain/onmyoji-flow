import type { GraphNode } from "@/ts/schema";
import type { DojoProject } from "@/types/dojo";
import type { GameTarget } from "@/types/gameWorkspace";
import type { createGameTargets } from "./gameTargets";
import { readContentText } from "./contentText";

type Index = ReturnType<typeof createGameTargets>;
type GroupKind = "team" | "hand" | "member" | "gear" | "skill" | "folder";
export type LayerRow = {
  key: string;
  label: string;
  detail?: string;
  avatar?: string;
  kind: GroupKind | "text" | "image" | "shape";
  /** Only leaves are physical layers. A branch may also have a navigation target. */
  nodeId?: string;
  anchor?: string;
  hidden?: boolean;
  field?: GameTarget["field"];
  children?: LayerRow[];
};

function words(node: GraphNode) {
  const p = node.properties;
  const name = p.selectedAsset?.name;
  const text =
    typeof name === "string" && name
      ? name
      : typeof p.text?.content === "string"
        ? readContentText(p.text)
        : "";
  return text.trim().replace(/\s+/g, " ");
}
function leaf(node: GraphNode): LayerRow {
  const { meta, selectedAsset } = node.properties;
  const kind =
    node.type === "textNode"
      ? "text"
      : node.type === "assetSelector" || node.type === "imageNode"
        ? "image"
        : "shape";
  return {
    key: "node:" + node.id,
    nodeId: node.id,
    label:
      meta?.name ||
      selectedAsset?.name ||
      { text: "文字", image: "图片", shape: "图形" }[kind],
    kind,
    hidden: meta?.visible === false,
  };
}

// Project the saved drawing into a tree. Membership comes from the same
// bindings as canvas clicks. Display strings never participate in identity.
export function gameLayerTree(
  project: DojoProject,
  nodes: readonly GraphNode[],
  index?: Index,
) {
  const physical = nodes.filter((n) => n.type !== "dynamic-group");
  const isFree = (node: GraphNode) => {
    const meta = node.properties.meta;
    return !meta?.teamCardId && !meta?.dojoEntryId && !meta?.dojoShared;
  };
  const flat = physical
    .slice()
    .reverse()
    .sort((a, b) => Number(isFree(b)) - Number(isFree(a)))
    .map(leaf);
  // During a tab switch the drawing can reach the tree one tick before its
  // bindings. Never expand a fallback folder for that transient state.
  if (!flat.length || (!index && (project.entries.length || project.guide)))
    return { tree: flat, flat };
  const roots: LayerRow[] = [];
  let custom: LayerRow | undefined;
  const groups = new Map<string, LayerRow>();
  const ranks = new Map<string, number>();
  const byId = new Map(physical.map((n) => [n.id, n]));
  const entries = new Map(project.entries.map((e) => [e.id, e]));
  const guide = project.guide;
  const matches = new Map(
    guide?.keys.matchups.map((keys, i) => [
      keys.id,
      { keys, match: guide.draft.matchups[i] },
    ]),
  );
  const order = new Map(
    (project.order?.battle ?? project.entries.map((e) => e.id)).map((id, i) => [
      id,
      i,
    ]),
  );
  const configOrder = new Map(project.order?.config.map((id, i) => [id, i]));
  const afterTeams = order.size + matches.size + entries.size;
  const copies = new Map<string, number>();
  for (const e of project.entries) {
    if (e.role === "battle") {
      const key = e.matchupId ?? e.id;
      copies.set(key, (copies.get(key) ?? 0) + 1);
    }
  }
  function branch(
    parent: LayerRow | undefined,
    id: string | number,
    kind: GroupKind,
    label: string,
    rank = 0,
  ) {
    const key = (parent?.key ?? "root") + "/" + kind + ":" + JSON.stringify(id);
    let item = groups.get(key);
    if (!item) {
      item = { key, label, kind, children: [] };
      (parent?.children ?? roots).push(item);
      groups.set(key, item);
      ranks.set(key, rank);
    }
    return item;
  }
  function append(parent: LayerRow, row: LayerRow, rank = 0) {
    parent.children!.push(row);
    ranks.set(row.key, rank);
  }
  function team(t: GameTarget) {
    const { entryId, lineupId } = t;
    const text = matches.get(entryId);
    const e = entries.get(entryId);
    const matchup =
      project.layout === "dojo" ? (e?.matchupId ?? entryId) : entryId;
    const multi = text
      ? text.keys.base.length + text.keys.changes.length > 1
      : project.layout === "dojo" && (copies.get(matchup) ?? 0) > 1;
    const position = order.get(entryId) ?? 0;
    const label =
      text?.match.condition ||
      (multi && e?.scene) ||
      e?.title ||
      "阵容 " + (position + 1);
    const root = branch(undefined, matchup, "team", label, position);
    if (!lineupId) return root;
    const i = text
      ? [...text.keys.base, ...text.keys.changes].indexOf(lineupId)
      : position;
    const name = text?.match.base[i]?.label || e?.title;
    if (multi)
      return branch(root, lineupId, "team", name || "阵容 " + (i + 1), i);
    if (name && name !== label) root.detail = name;
    return root;
  }
  function member(parent: LayerRow, id: string | number, rank: number) {
    return branch(parent, id, "member", "", rank);
  }
  function addField(
    parent: LayerRow,
    node: GraphNode,
    field: GameTarget["field"],
  ) {
    const row = leaf(node);
    const value = words(node);
    row.field = field;
    if (field === "portrait") {
      const asset = node.properties.selectedAsset;
      if (!row.hidden && (!parent.anchor || asset)) parent.anchor = node.id;
      parent.avatar ||= asset?.avatar;
      parent.label = asset?.name || parent.label;
      row.label = "头像";
      append(parent, row, 0);
    } else if (field === "name") {
      parent.label ||= value;
      row.label = "名称";
      row.detail = value;
      append(parent, row, 1);
    } else if (field === "skill" || field === "gear" || field === "build") {
      const skill = field === "skill";
      const resource = branch(
        parent,
        skill ? "skill" : "gear",
        skill ? "skill" : "gear",
        skill ? "技能" : "御魂",
        skill ? 2 : 3,
      );
      const icon = row.kind === "image";
      if (icon) {
        row.label = "图标";
        row.detail = value || node.properties.meta?.name;
      } else if (row.kind === "text") {
        if (field !== "build" || node.id.endsWith("_detail"))
          row.label = "文字";
        row.detail = value;
      }
      if (!row.hidden && (!resource.anchor || (icon && !resource.avatar))) {
        resource.anchor = node.id;
        if (icon) resource.avatar = node.properties.selectedAsset?.avatar;
      }
      if (
        !skill &&
        value &&
        (node.properties.selectedAsset?.library === "yuhun" ||
          node.id.endsWith("_sets") ||
          node.id.endsWith("_detail"))
      )
        parent.detail ||= value;
      append(resource, row, icon ? 0 : row.kind === "text" ? 1 : 2);
    } else append(parent, row, 4);
  }

  for (const node of physical) {
    const p = node.properties,
      meta = p.meta;
    const shared = index?.sharedSkillLayer(node.id);
    if (shared) {
      const skills = branch(
        undefined,
        "skill",
        "folder",
        "阴阳师技能",
        afterTeams + 1,
      );
      const group = member(skills, shared.row, 0);
      group.detail = "共用";
      addField(group, node, shared.field);
      continue;
    }
    const binding = p.templateBinding;
    const labelOwner =
      binding?.kind === "assetName" ? binding.ownerId : meta?.assetNameOwnerId;
    const owner = labelOwner && byId.get(labelOwner);
    const t = index?.sectionTarget(node.id);
    // Freehand asset/name pairs can also be organized without assigning
    // them to a team. An unrelated copy of a label has no reciprocal link.
    if (!t) {
      const asset = node.type === "assetSelector" ? node : owner;
      const partner = asset?.properties.assetName?.labelNodeId;
      const caption = partner && byId.get(partner);
      if (
        asset &&
        caption &&
        (node === asset || node === caption) &&
        caption.properties.meta?.assetNameOwnerId === asset.id &&
        !index?.sectionTarget(asset.id) &&
        !index?.sectionTarget(caption.id) &&
        !asset.properties.meta?.teamCardId &&
        !asset.properties.meta?.dojoEntryId
      ) {
        const pair = branch(
          undefined,
          asset.id,
          "member",
          asset.properties.selectedAsset?.name ||
            asset.properties.meta?.name ||
            "素材",
          afterTeams + 4,
        );
        pair.anchor = asset.id;
        pair.avatar = asset.properties.selectedAsset?.avatar;
        const row = leaf(node);
        row.label =
          node === caption
            ? "名称"
            : asset.properties.assetLibrary === "shikigami"
              ? "头像"
              : "图标";
        if (node === caption) row.detail = words(node);
        append(pair, row, node === caption ? 1 : 0);
        continue;
      }
    }
    if (t) {
      const kind = index?.sectionKind(t, node.id);
      if (t.slot !== undefined && (kind === "config" || kind === "skill")) {
        const skill = kind === "skill";
        const collection = branch(
          undefined,
          kind,
          "folder",
          skill ? "阴阳师技能" : "御魂配置",
          skill ? afterTeams + 1 : afterTeams,
        );
        const order = configOrder.get(t.entryId) ?? configOrder.size;
        const group = member(
          collection,
          JSON.stringify([t.entryId, t.lineupId, t.slot, t.candidate]),
          order * 10 + t.slot,
        );
        addField(group, node, t.field);
        continue;
      }
      const lineup = team(t);
      if (t.slot === undefined) {
        const row = leaf(node);
        if (!node.id.endsWith("_label")) {
          if (t.field === "label") row.label = "阵容名称";
          if (t.field === "condition") row.label = "适用条件";
          if (t.field === "operations") row.label = "操作说明";
          if (t.field === "label" || t.field === "condition")
            row.detail = words(node);
        }
        append(lineup, row, 30);
        continue;
      }
      const slot = t.slot;
      const hand = branch(
        lineup,
        slot,
        "hand",
        slot ? "第 " + slot + " 手" : "阴阳师",
        slot || 8,
      );
      if (
        t.candidate === undefined &&
        (t.field === "name" || t.field === "lineup")
      ) {
        const row = leaf(node);
        if (t.field === "name") {
          row.field = t.field;
          row.label = "共用名称";
          row.detail = words(node);
        }
        append(hand, row, 50);
      } else {
        const n = t.candidate ?? 0;
        const pick = member(hand, n, n);
        // Dream Flight's combined caster line has a caster icon followed by
        // skill icons and a single text layer. Keep its actual binding intact.
        const caster = !slot && p.selectedAsset?.library === "onmyoji";
        addField(pick, node, caster ? "portrait" : t.field);
      }
      continue;
    }

    const row = leaf(node);
    const entryId = meta?.dojoEntryId ?? meta?.teamCardId;
    if (binding?.kind === "teamQr") {
      const qr = branch(undefined, "qr", "folder", "阵容码", afterTeams + 2);
      row.label = entries.get(entryId ?? "")?.title || row.label;
      append(qr, row);
    } else if (
      !entryId &&
      !meta?.dojoShared &&
      !meta?.longSection &&
      !node.id.startsWith("regular_dream_shared_") &&
      !node.id.startsWith("linkedPaper_")
    ) {
      custom ??= branch(
        undefined,
        "custom",
        "folder",
        "自由图层",
        afterTeams + 4,
      );
      append(custom, row);
    } else if (
      node.type === "textNode" ||
      meta?.longSection === "author" ||
      meta?.longSection === "cover"
    ) {
      append(
        branch(undefined, "copy", "folder", "标题与说明", afterTeams + 3),
        row,
      );
    } else {
      append(
        branch(undefined, "art", "folder", "背景与装饰", afterTeams + 5),
        row,
      );
    }
  }

  function finish(rows: LayerRow[], parent?: LayerRow) {
    rows.sort((a, b) => (ranks.get(a.key) ?? 0) - (ranks.get(b.key) ?? 0));
    for (const row of rows) {
      if (!row.children) continue;
      const children = row.children;
      finish(children, row);
      if (row.kind === "hand") {
        const picks = children.filter((c) => c.kind === "member");
        if (picks.length === 1) {
          const [pick] = picks;
          const rest = children.filter((c) => c !== pick);
          for (const label of rest)
            if (label.field === "name") label.label = "名称";
          const layers = pick.children!;
          const end = layers.findIndex(
            (c) => c.kind === "skill" || c.kind === "gear",
          );
          layers.splice(end < 0 ? layers.length : end, 0, ...rest);
          const name =
            pick.label || rest.find((c) => c.field === "name")?.detail;
          if (name) {
            row.detail = row.label;
            row.label = name;
          }
          row.kind = "member";
          row.avatar = pick.avatar;
          row.anchor = pick.anchor;
          row.children = layers;
        } else if (picks.length) {
          row.detail = picks.length + " 位";
          picks.forEach((pick, i) => {
            pick.label ||= "待定";
            pick.detail ||= i ? "候选 " + (i + 1) : "首选";
          });
        }
      }
      if (row.kind === "member") {
        if (parent?.kind !== "hand") row.label ||= "待定";
        row.anchor ||= row.children.find((c) => c.nodeId && !c.hidden)?.nodeId;
      }
      row.hidden = row.children.every((c) => c.hidden);
    }
  }
  finish(roots);
  return {
    tree: roots.length === 1 && roots[0] === custom ? flat : roots,
    flat,
  };
}
