import type { GraphDocument, GraphNode } from "@/ts/schema";
import type { DojoProject } from "@/types/dojo";
import type { GameEditContext, GameTarget } from "@/types/gameWorkspace";
import { rekeyGraph, sameValue } from "./dojoMerge";
import { createGameTargets } from "./gameTargets";
import { readDojoAlternatives } from "./linkedTeams";
import { readContentText, replaceContentText } from "./contentText";

const targetKey = ({ entryId, lineupId, slot, candidate, field }: GameTarget) =>
  JSON.stringify([entryId, lineupId, slot, candidate, field]);

function textField(field: GameTarget["field"]) {
  return field === "label" || field === "condition" || field === "operations";
}

function movedReferenceLayers(
  previous: DojoProject,
  next: DojoProject,
  { target, edit }: GameEditContext,
) {
  const moves = new Map<string, string>();
  const pin =
    edit.type === "equipment" &&
    previous.guide?.keys.matchups.some(({ id }) => id === target.entryId);
  if (!pin) return moves;
  const entries = new Map(next.entries.map((entry) => [entry.id, entry]));
  for (const entry of previous.entries) {
    if (entry.role !== "battle" || !entry.alternatives) continue;
    const updated = entries.get(entry.id);
    if (updated?.role !== "battle") continue;
    const existing = readDojoAlternatives(
      entry.alternatives,
      entry.source,
      entry.buildRefs,
    );
    const changed = readDojoAlternatives(
      updated.alternatives,
      updated.source,
      updated.buildRefs,
    );
    for (const [hand, candidates] of Object.entries(existing ?? {})) {
      candidates.forEach((candidate, index) => {
        const before = candidate.buildRef;
        const counterpart = changed?.[hand]?.[index];
        const after = counterpart?.buildRef;
        if (!after || candidate.id !== counterpart.id) return;
        const prefix = `dojo_${entry.id}_battle_candidate_${hand}_${candidate.id}_`;
        const destination = `${prefix}ref_${after.entryId}_${after.slot}`;
        if (!before) moves.set(prefix + "auto", destination);
      });
    }
  }
  return moves;
}

function artworkDestination(layer: GameTarget, { target }: GameEditContext) {
  if (layer.entryId !== target.entryId) return;
  if (textField(layer.field)) return layer;
  if (layer.lineupId === target.lineupId && layer.slot === target.slot)
    return layer;
}

// A single candidate may also own a name, badge, or several skills and souls.
// Match their template roles (or generated suffixes) within the exact target.
function layerRole(node: GraphNode) {
  const binding = node.properties.templateBinding;
  switch (binding?.kind) {
    case "asset":
      return `${binding.kind}:${binding.role}:${binding.index}`;
    case "memberText":
    case "display":
    case "guide":
    case "text":
      return `${binding.kind}:${binding.field}`;
    case "assetName":
    case "member":
      return binding.kind;
  }
  const dream = /_page_([a-zA-Z]+)\d+(?:_(\d+))?$/.exec(node.id);
  if (dream) return dream[1] + ":" + (dream[2] ?? "");
  const suffix = /_(?:label|icon)_\d+$|_[a-zA-Z]+$/.exec(node.id);
  return suffix?.[0] ?? node.properties.meta?.name;
}

function isExplicitTextEdit(
  layer: GameTarget,
  { target, edit }: GameEditContext,
) {
  return (
    edit.type === "text" &&
    layer.field === edit.field &&
    (layer.lineupId === undefined || layer.lineupId === target.lineupId)
  );
}

function conflict(node: GraphNode): never {
  const name = node.properties.meta?.name || "未命名图层";
  throw new Error(
    `「${name}」的画布内容已手动修改，无法安全同步这次内容编辑。已保留原画布。`,
  );
}

function syncLayerContent(
  previous: GraphNode,
  live: GraphNode,
  proposal: GraphNode,
  explicitTextEdit: boolean,
  preserveName: boolean,
) {
  const before = previous.properties;
  const next = proposal.properties;
  const assetIdentity = ({ selectedAsset }: GraphNode["properties"]) => [
    selectedAsset?.assetId,
    selectedAsset?.avatar,
    selectedAsset?.name,
  ];
  if (!sameValue(assetIdentity(before), assetIdentity(next))) {
    const active = assetIdentity(live.properties);
    if (
      !sameValue(assetIdentity(before), active) &&
      !sameValue(assetIdentity(next), active)
    )
      conflict(live);
    live = {
      ...live,
      properties: { ...live.properties, selectedAsset: next.selectedAsset },
    };
  }

  const current = live.properties;
  if (!before.text || !current.text || !next.text) return live;
  if (sameValue(before.text, current.text) || sameValue(before.text, next.text))
    return live;
  const oldText = readContentText(before.text);
  const editedText = readContentText(current.text);
  const newText = readContentText(next.text);
  if (oldText === newText || editedText === newText) return live;
  // A deliberately overridden caption is display-only. The three-way
  // merge retains it until the author chooses to follow the member again.
  if (preserveName && editedText !== oldText) return live;
  if (!explicitTextEdit && editedText !== oldText) conflict(live);
  return {
    ...live,
    properties: { ...current, text: replaceContentText(current.text, newText) },
  };
}

export function prepareGameArtwork(
  previousProject: DojoProject,
  nextProject: DojoProject,
  previous: GraphDocument,
  live: GraphDocument,
  proposal: GraphDocument,
  context: GameEditContext,
): { previous: GraphDocument; live: GraphDocument } {
  const before = createGameTargets(previousProject, previous.nodes).byNode;
  const after = createGameTargets(nextProject, proposal.nodes).byNode;
  const groups = new Map<string, GraphNode[]>();
  for (const node of proposal.nodes) {
    const target = after.get(node.id);
    if (!target || target.entryId !== context.target.entryId) continue;
    const key = targetKey(target);
    const group = groups.get(key) ?? [];
    group.push(node);
    groups.set(key, group);
  }

  const ids = new Set(
    [previous, live, proposal].flatMap(({ nodes, edges }) =>
      [...nodes, ...edges].map(({ id }) => id),
    ),
  );
  const proposed = new Map(proposal.nodes.map((node) => [node.id, node]));
  const referenceMoves = movedReferenceLayers(
    previousProject,
    nextProject,
    context,
  );
  const keys = new Map<string, string>();
  type Source = { node: GraphNode; target: GameTarget };
  const sources = new Map<string, Source[]>();
  const pairs = new Map<string, { former: Source; next: GraphNode }>();
  const unmatched: string[] = [];
  for (const node of previous.nodes) {
    const target = before.get(node.id);
    if (!target) continue;
    const fieldIndex = node.id.lastIndexOf("_");
    const reference = referenceMoves.get(node.id.slice(0, fieldIndex));
    if (reference) {
      const id = reference + node.id.slice(fieldIndex);
      const nextNode = proposed.get(id);
      const nextTarget = after.get(id);
      if (
        nextNode?.type === node.type &&
        nextTarget &&
        targetKey(target) === targetKey(nextTarget)
      ) {
        keys.set(node.id, id);
        pairs.set(node.id, { former: { node, target }, next: nextNode });
      } else unmatched.push(node.id);
      continue;
    }
    const destination = artworkDestination(target, context);
    if (destination === undefined) continue;
    const key = targetKey(destination);
    const parts = sources.get(key) ?? [];
    parts.push({ node, target });
    sources.set(key, parts);
  }

  for (const [key, parts] of sources) {
    const available = new Map(
      (groups.get(key) ?? []).map((node) => [node.id, node]),
    );
    function pair(former: Source, next: GraphNode) {
      const id = former.node.id;
      pairs.set(id, { former, next });
      available.delete(next.id);
      if (id !== next.id) keys.set(id, next.id);
    }
    // Reserve unchanged IDs before considering any other compatible layer.
    for (const former of parts) {
      const next = available.get(former.node.id);
      if (next?.type === former.node.type) pair(former, next);
    }
    const remaining = parts.filter(({ node }) => !pairs.has(node.id));
    for (const former of remaining) {
      const { node, target } = former;
      if (pairs.has(node.id)) continue;
      const role = layerRole(node);
      const compatible = [...available.values()].filter(
        (next) => next.type === node.type,
      );
      const byRole = compatible.filter((next) => layerRole(next) === role);
      const competing = remaining.some(
        (other) =>
          other !== former &&
          other.node.type === node.type &&
          layerRole(other.node) === role,
      );
      // A condition can switch from the row title to a separate text box.
      const bodyText = (layer: GraphNode) =>
        layer.properties.text && !layer.id.endsWith("_label");
      const body =
        textField(target.field) && bodyText(node)
          ? compatible.filter(bodyText)
          : [];
      const next =
        !competing && byRole.length === 1
          ? byRole[0]
          : body.length === 1
            ? body[0]
            : undefined;
      if (next) pair(former, next);
      else unmatched.push(node.id);
    }
  }

  for (const id of unmatched) {
    if (!proposed.has(id)) continue;
    // The old layer may be edited or connected even if its slot is reused.
    // Leave it for the ordinary removed-layer checks under an unused ID.
    let retired = id + "_retired";
    while (ids.has(retired)) retired += "_";
    ids.add(retired);
    keys.set(id, retired);
  }
  const updated = live.nodes.map((node) => {
    const pair = pairs.get(node.id);
    if (!pair || node.properties.meta?.independentContent === true) return node;
    // Only a deliberate choice on the selected icon supersedes local artwork.
    // Keep its geometry and style. Neighbouring overrides retain the usual guard.
    if (
      context.edit.type === "equipment" &&
      context.edit.assetNodeId === node.id &&
      node.type === "assetSelector" &&
      pair.next.properties.selectedAsset?.library === "yuhun"
    ) {
      return {
        ...node,
        properties: {
          ...node.properties,
          assetLibrary: "yuhun" as const,
          selectedAsset: pair.next.properties.selectedAsset,
        },
      };
    }
    return syncLayerContent(
      pair.former.node,
      node,
      pair.next,
      isExplicitTextEdit(pair.former.target, context),
      context.edit.type === "replace" &&
        pair.former.target.field === "name" &&
        !!pair.former.target.slot,
    );
  });
  return {
    previous: rekeyGraph(previous, keys),
    live: rekeyGraph({ ...live, nodes: updated }, keys),
  };
}
