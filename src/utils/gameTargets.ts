import type { GraphNode } from "@/ts/schema";
import type { DojoProject } from "@/types/dojo";
import type { GameTarget } from "@/types/gameWorkspace";
import { projectLinkedResult } from "./dojoGraph";
import { inlineSkills } from "./guideInlineAssets";
import { configBlocks, withGuideOrder } from "./guideOrder";
import { expandLineupMatchup } from "./guideLab/lineupEditor";

type Field = NonNullable<GameTarget["field"]>;
type SectionKind = "lineup" | "config" | "skill" | "regular";
type LayerRoute = {
  entryId: string;
  target: (key: string) => GameTarget | undefined;
  kind?: SectionKind;
};
type Match = { id: string; target: GameTarget };
type MemberLayers = {
  slot: number;
  ids: string[];
  names: string[];
  portraits: string[];
};
type Section = {
  kind: SectionKind;
  target: GameTarget;
  nodes: GraphNode[];
};

function sectionKey(kind: SectionKind, target: GameTarget) {
  return JSON.stringify([
    kind,
    target.entryId,
    kind === "lineup" ? target.lineupId : undefined,
    kind === "config" || kind === "skill" ? target.slot : undefined,
    kind === "skill" ? (target.candidate ?? 0) : undefined,
  ]);
}

function sectionTarget(kind: SectionKind, target: GameTarget): GameTarget {
  const { entryId, lineupId, slot, candidate } = target;
  if (kind === "config" || kind === "skill")
    return {
      entryId,
      ...(lineupId && { lineupId }),
      slot,
      candidate,
      field: kind === "config" ? "gear" : "skill",
    };
  return { entryId, lineupId, field: "lineup" };
}

const slotNumber = (slot: number | undefined): slot is number =>
  slot !== undefined && Number.isInteger(slot) && slot >= 0 && slot <= 6;

function pickField(key: string, slot: number): Field | undefined {
  if (/^(?:portrait|fallback|unknown)$/.test(key)) return "portrait";
  if (key === "name" || key === "master") return "name";
  if (/^buildBadge(?:Paper|Icon|Number)$/.test(key)) return "build";
  if (key === "detail") return slot === 0 ? "skill" : "build";
}

function configField(key: string): Field | undefined {
  if (key === "portrait" || key === "name") return key;
  if (/^(?:equipment|sets|twoPiece|soul|pair)(?:_|[A-Z]|$)/.test(key))
    return "gear";
  if (
    /^(?:metric|mainStats|requirements|notes|noteText|buildNotes|number|stats|extra)$/.test(
      key,
    )
  )
    return "build";
}

function skillField(key: string): Field | undefined {
  if (key === "portrait" || key === "name") return key;
  if (key === "scene") return "condition";
  if (/^(?:detail(?:_.*)?|skills|levels)$/.test(key)) return "skill";
}

function battleLayer(
  key: string,
  scope: GameTarget,
  slots: readonly number[],
  candidates: ReadonlyMap<string, number>,
  { text = false, label = false, multi = false, groupedNames = false } = {},
): GameTarget | undefined {
  const pick =
    /^(member_(\d+)|candidate_([0-6])_.+)_(portrait|fallback|unknown|name|detail|buildBadge(?:Paper|Icon|Number))$/.exec(
      key,
    );
  if (pick) {
    const slot =
      pick[2] === undefined ? Number(pick[3]) : slots[Number(pick[2])];
    if (!slotNumber(slot)) return;
    const candidate = pick[2] === undefined ? candidates.get(pick[1]) : 0;
    if (candidate === undefined) return;
    const field = pickField(pick[4], slot);
    // The horizontal strips keep a hand-level caption when its choices change.
    const aggregate = field === "name" && groupedNames;
    return { ...scope, slot, ...(aggregate ? {} : { candidate }), field };
  }
  const hand = /^(?:hand|emptyHand|emptyHandMark)_([0-6])$/.exec(key);
  if (hand && scope.lineupId && (!text || hand[1] !== "6"))
    return { ...scope, slot: Number(hand[1]), field: "lineup" };
  if (/^(?:scene|scene_label|matchup)$/.test(key))
    return {
      ...(text ? { entryId: scope.entryId } : scope),
      field: key === "matchup" ? "entry" : "condition",
    };
  if (/^(?:operation|operation_label)$/.test(key))
    return {
      ...(text ? { entryId: scope.entryId } : scope),
      field: "operations",
    };
  if (key === "heading")
    return text && !label && !multi
      ? { entryId: scope.entryId, field: "condition" }
      : { ...scope, field: text && !label ? "lineup" : "label" };
  if (key === "number" || key === "speed" || key === "speed_label")
    return { ...scope, field: "lineup" };
}

function regularLayer(
  node: GraphNode,
  entryId: string,
): GameTarget | undefined {
  const scope = { entryId, lineupId: entryId };
  const binding = node.properties.templateBinding;
  switch (binding?.kind) {
    case "member":
      if (slotNumber(binding.slot))
        return { ...scope, slot: binding.slot, candidate: 0, field: "lineup" };
      return;
    case "fixed": {
      const placement = node.properties.templateScope;
      if (
        (placement?.kind === "member" || placement?.kind === "resource") &&
        slotNumber(placement.slot)
      )
        return {
          ...scope,
          slot: placement.slot,
          candidate: 0,
          field: "lineup",
        };
      return;
    }
    case "asset":
      if (!slotNumber(binding.slot)) return;
      return {
        ...scope,
        slot: binding.slot,
        candidate: 0,
        field:
          binding.role === "main"
            ? "portrait"
            : binding.role === "yuhun"
              ? "gear"
              : "skill",
      };
    case "display":
    case "memberText":
      if (!slotNumber(binding.slot))
        return binding.field === "speedChain"
          ? { ...scope, field: "lineup" }
          : undefined;
      return {
        ...scope,
        slot: binding.slot,
        candidate: 0,
        field:
          binding.field === "name"
            ? "name"
            : binding.field === "skills"
              ? "skill"
              : binding.field === "sets"
                ? "gear"
                : "build",
      };
    case "text":
      return {
        ...scope,
        field: binding.field === "teamName" ? "label" : "operations",
      };
    case "guide": {
      if (binding.decoration) return;
      const field = {
        title: "label",
        operation: "operations",
        note: "operations",
        config: "build",
        build: "build",
        limits: "build",
        skill: "skill",
        speed: "lineup",
      }[binding.field] as Field | undefined;
      if (field)
        return {
          ...scope,
          ...(slotNumber(binding.slot) && { slot: binding.slot, candidate: 0 }),
          field,
        };
      break;
    }
  }

  // Some of the Dream Flight layout's code-backed text boxes predate bindings.
  const prefix = "regular_dream_" + entryId + "_page_";
  if (binding || !node.id.startsWith(prefix)) return;
  const key = node.id.slice(prefix.length);
  const member =
    /^(name|skills|sets|stats|metric|extra|soul)([1-6])(?:_\d+)?$/.exec(key);
  if (member) {
    const [, part, slot] = member;
    const field = part === "skills" ? "skill" : configField(part);
    if (field) return { ...scope, slot: Number(slot), candidate: 0, field };
  }
  if (/^master(?:Icon\d+)?$/.test(key))
    return { ...scope, slot: 0, candidate: 0, field: "skill" };
  if (key === "notes") return { ...scope, field: "operations" };
  if (key === "number" || key === "speed") return { ...scope, field: "lineup" };
}

export function createGameTargets(
  project: DojoProject,
  nodes: readonly GraphNode[],
) {
  const byNode = new Map<string, GameTarget>();
  const visible = new Map<string, Match[]>();
  const routes = new Map<string, LayerRoute>();
  const skillRoutes = new Map<string, GameTarget | undefined>();
  const inspectorTargets = new Map<string, GameTarget>();
  // A combined skill row can be browsed as a unit even when there is no
  // single lineup that the content editor could safely update.
  const sharedSkills = new Map<string, { row: string; field: Field }>();
  const relatedEntries = new Map<string, readonly string[]>();
  const codeMatchups = new Map<string, string[]>();
  const sections = new Map<string, Section>();
  const sectionsByNode = new Map<string, Section>();
  const sectionsByTarget = new WeakMap<GameTarget, Section | null>();
  const dojo = project.layout !== "portrait" && project.layout !== "cover";
  const regularIds = new Set(dojo ? [] : project.entries.map(({ id }) => id));
  const dreamPrefixes = Array.from(
    regularIds,
    (id) => ["regular_dream_" + id + "_page_", id] as const,
  ).sort(([a], [b]) => b.length - a.length);
  const nodesById = new Map(nodes.map((node) => [node.id, node]));
  const groupedNames =
    project.dojoLayout === "long" &&
    (project.longEdition === "article" ||
      nodes.some((node) => node.properties.meta?.matchupGuide));
  function route(
    prefix: string,
    entryId: string,
    target: LayerRoute["target"],
    kind?: SectionKind,
  ) {
    routes.set(prefix, { entryId, target, kind });
  }
  function associate(ids: readonly string[]) {
    for (const id of ids) relatedEntries.set(id, ids);
  }

  const guide = project.guide;
  if (dojo && guide) {
    const { draft, keys } = guide;
    draft.matchups.forEach((matchup, i) => {
      const key = keys.matchups[i];
      const entryId = key.id;
      const scope = { entryId };
      const lineupKeys = [...key.base];
      const { base } = matchup.changes.length
        ? expandLineupMatchup(matchup, (_, j) =>
            lineupKeys.push(key.changes[j]),
          )
        : matchup;
      const multi = base.length > 1;
      route("guide_" + entryId + "_battle_page_", entryId, (part) => {
        if (part === "match" || part === "matchDetail")
          return { ...scope, field: "condition" };
        if (part === "operations") return { ...scope, field: "operations" };
        if (part === "matchNo") return { ...scope, field: "entry" };
      });
      if (base.length === 0)
        route("dojo_" + entryId + "_battle_", entryId, (part) =>
          battleLayer(part, scope, [], new Map(), { text: true }),
        );
      base.forEach((lineup, j) => {
        const lineupId = lineupKeys[j];
        if (!lineupId) return;
        const row = { entryId, lineupId };
        const slots = lineup.picks.map((_, slot) => slot + 1);
        if (lineup.onmyoji.length) slots.push(0);
        const candidates = new Map<string, number>();
        const oldCandidates = new Map<string, number>();
        [...lineup.picks, lineup.onmyoji].forEach((picks, index) => {
          const slot = index === lineup.picks.length ? 0 : index + 1;
          const seen = new Map<string, number>();
          (slot && !picks.length ? ["待定"] : picks).forEach((name, k) => {
            if (k) candidates.set("candidate_" + slot + "_" + k, k);
            // The first artwork format used a deterministic code-point key.
            const code = Array.from(name, (char) =>
              char.codePointAt(0)!.toString(36),
            ).join("_");
            const occurrence = seen.get(name) ?? 0;
            seen.set(name, occurrence + 1);
            oldCandidates.set(
              "candidate_" + index + "_" + code + "_" + occurrence,
              k,
            );
          });
        });
        const modern = (part: string) =>
          battleLayer(part, row, slots, candidates, {
            text: true,
            label: !!lineup.label,
            multi,
            groupedNames,
          });
        route(
          "dojo_" + entryId + "_battle_" + lineupId + "_",
          entryId,
          modern,
          "lineup",
        );
        route(
          "guide_" + entryId + "_base_" + lineupId + "_page_",
          entryId,
          (part) => {
            if (part === "route") return { ...row, field: "label" };
            if (part === "buildRefs") return { ...row, field: "build" };
            const pick =
              /^(candidate_(\d+)_.+)_(portrait|fallback|name|master)$/.exec(
                part,
              );
            if (!pick) return;
            const index = Number(pick[2]);
            const slot = slots[index];
            const candidate = oldCandidates.get(pick[1]);
            if (!slotNumber(slot) || candidate === undefined) return;
            return {
              ...row,
              slot,
              ...(pick[3] === "master" ? {} : { candidate }),
              field: pickField(pick[3], slot),
            };
          },
          "lineup",
        );
      });
    });
    for (const id of keys.builds) {
      const target = (part: string) => {
        const field = part === "hero" ? "name" : configField(part);
        if (field) return { entryId: id, slot: 1, candidate: 0, field };
      };
      route("dojo_" + id + "_config_member_0_", id, target, "config");
      route("guide_" + id + "_builds_page_", id, target, "config");
    }
    for (const id of keys.onmyoji) {
      const target = (part: string) => {
        const field = skillField(part);
        if (field) return { entryId: id, slot: 0, candidate: 0, field };
      };
      route("dojo_" + id + "_skill_", id, target, "skill");
      route("guide_" + id + "_onmyoji_page_", id, target, "skill");
    }
  }

  if (dojo) {
    for (const ids of configBlocks(
      withGuideOrder({ ...project, layout: "dojo" }),
    ))
      associate(ids);
    for (const { id, matchupId, role } of project.entries) {
      if (role !== "battle") continue;
      const key = matchupId ?? id;
      const ids = codeMatchups.get(key) ?? [];
      ids.push(id);
      codeMatchups.set(key, ids);
    }
    for (const ids of codeMatchups.values()) associate(ids);

    if (project.entries.length) {
      // Display-row ordinals omit empty or disabled code slots. Read the
      // same projection as the layout so an ordinal never picks another slot.
      const gameIds = new Set(project.entries.map(({ id }) => id));
      const linked = projectLinkedResult(project);
      const groupedSkills = new Map<string, string>();
      for (const group of linked.battles) {
        const id = group.entryId;
        const masters = [
          group.members.find((member) => member.asset.library === "onmyoji"),
          ...(group.alternatives?.["0"] ?? []),
        ];
        masters.forEach((member, candidate) => {
          if (!member?.skills || !member.asset.assetId) return;
          const key = encodeURIComponent(
            JSON.stringify([member.asset.assetId, member.skills]),
          );
          const prefix = "dojo_long_page_skill_" + key + "_";
          const combination = JSON.stringify([
            member.asset.assetId,
            [...new Set(inlineSkills(member).map(({ key }) => key))].sort(),
          ]);
          const first = groupedSkills.get(combination);
          // The artwork owner is the first team on the paper. Also, multiple
          // sources with different skill levels can collapse into one row.
          if (first) skillRoutes.set(first, undefined);
          else groupedSkills.set(combination, prefix);
          const target: GameTarget | undefined =
            id && gameIds.has(id) && !first && !skillRoutes.has(prefix)
              ? {
                  entryId: id,
                  lineupId: id,
                  slot: 0,
                  candidate,
                  field: "skill",
                }
              : undefined;
          skillRoutes.set(prefix, target);
        });
        if (!id || !gameIds.has(id)) continue;
        const scope = { entryId: id, lineupId: id };
        const candidates = new Map(
          Object.values(group.alternatives ?? {}).flatMap((picks) =>
            picks.map(({ key }, i) => [key, i + 1] as const),
          ),
        );
        route(
          "dojo_" + id + "_battle_",
          id,
          (part) =>
            battleLayer(part, scope, group.memberSlots ?? [], candidates, {
              groupedNames,
            }),
          "lineup",
        );
      }
      const configs = [...linked.configs];
      for (const group of linked.battles) {
        const members = group.members.filter((member) => member.inlineBuild);
        if (members.length) configs.push({ ...group, members });
      }
      for (const group of configs) {
        const id = group.entryId;
        if (!id || !gameIds.has(id)) continue;
        route(
          "dojo_" + id + "_config_",
          id,
          (part) => {
            if (part === "empty") return { entryId: id, field: "entry" };
            const member = /^member_(\d+)_(.+)$/.exec(part);
            if (!member) return;
            const [, row, key] = member;
            const configKey = group.members[Number(row)]?.configKey;
            const slot = configKey?.startsWith(id + ":")
              ? Number(configKey.slice(id.length + 1))
              : undefined;
            const field = configField(key);
            if (field && slotNumber(slot))
              return { entryId: id, lineupId: id, slot, candidate: 0, field };
          },
          "config",
        );
      }
    }
  }

  function record(node: GraphNode, target: GameTarget, locate = true) {
    byNode.set(node.id, target);
    sectionsByTarget.set(target, null);
    if (!locate || node.properties.meta?.visible === false) return;
    const rows = visible.get(target.entryId) ?? [];
    rows.push({ id: node.id, target });
    visible.set(target.entryId, rows);
  }

  function recordSection(
    node: GraphNode,
    target: GameTarget,
    kind?: SectionKind,
  ) {
    if (!kind || (kind !== "regular" && target.slot === undefined)) return;
    const key = sectionKey(kind, target);
    let section = sections.get(key);
    if (!section) {
      section = {
        kind,
        target: sectionTarget(kind, target),
        nodes: [],
      };
      sections.set(key, section);
    }
    sectionsByNode.set(node.id, section);
    sectionsByTarget.set(target, section);
    const binding = node.properties.templateBinding;
    if (
      node.properties.meta?.visible === false ||
      binding?.kind === "member" ||
      binding?.kind === "fixed"
    )
      return;
    section.nodes.push(node);
  }

  for (const node of nodes) {
    const { meta, templateBinding } = node.properties;
    if (meta?.dojoShared) {
      const row = /^(dojo_long_page_skill_%5B.*?%5D_)(.+)$/.exec(node.id);
      const source = row && skillRoutes.get(row[1]);
      const field = row && (row[2] === "teams" ? "skill" : skillField(row[2]));
      if (row && source && field) {
        const target = { ...source, field } satisfies GameTarget;
        inspectorTargets.set(node.id, target);
        recordSection(node, target, "skill");
      } else if (row && field) {
        sharedSkills.set(node.id, { row: row[1], field });
      }
      continue;
    }
    if (!dojo) {
      const entryId =
        meta?.teamCardId ??
        /^(?:regular_|videoCover_)([^:]+):(?:portrait|cover|basic|custom):node:/.exec(
          node.id,
        )?.[1] ??
        dreamPrefixes.find(([prefix]) => node.id.startsWith(prefix))?.[1];
      const target =
        entryId && regularIds.has(entryId) && regularLayer(node, entryId);
      if (target) {
        const locate =
          templateBinding?.kind !== "member" &&
          templateBinding?.kind !== "fixed";
        record(node, target, locate);
        recordSection(node, target, "regular");
      }
      continue;
    }
    if (templateBinding?.kind === "assetName") continue;
    // Search only registered generated prefixes. A freehand layer with a
    // matching name or selected asset cannot acquire a game target.
    for (
      let offset = node.id.lastIndexOf("_");
      offset >= 0;
      offset = node.id.lastIndexOf("_", offset - 1)
    ) {
      const prefix = node.id.slice(0, offset + 1);
      const item = routes.get(prefix);
      if (item && (!meta?.dojoEntryId || item.entryId === meta.dojoEntryId)) {
        const part = node.id.slice(offset + 1);
        const target = item.target(part);
        if (target) {
          record(node, target);
          recordSection(node, target, item.kind);
          break;
        }
      }
      if (offset === 0) break;
    }
  }
  for (const node of nodes) {
    if (byNode.has(node.id) || node.properties.meta?.dojoShared) continue;
    const { meta, templateBinding } = node.properties;
    const ownerId =
      templateBinding?.kind === "assetName"
        ? templateBinding.ownerId
        : meta?.assetNameOwnerId;
    if (!ownerId) continue;
    const owner = nodesById.get(ownerId);
    const target = inspectorTargets.get(ownerId) ?? byNode.get(ownerId);
    const entryId = meta?.dojoEntryId ?? meta?.teamCardId;
    // A reciprocal resource label is an independent physical layer. Use
    // its owner's editor and section without making it another merge input.
    if (
      (target?.field === "gear" || target?.field === "skill") &&
      node.type === "textNode" &&
      owner?.properties.assetName?.labelNodeId === node.id &&
      (!entryId || entryId === target.entryId)
    ) {
      inspectorTargets.set(node.id, target);
      const section = sectionsByNode.get(ownerId);
      if (section) sectionsByNode.set(node.id, section);
      continue;
    }
    if (
      target?.field === "portrait" &&
      (!entryId || entryId === target.entryId) &&
      (templateBinding?.kind === "assetName" ||
        owner?.properties.assetName?.labelNodeId === node.id)
    ) {
      const name = { ...target, field: "name" } satisfies GameTarget;
      record(node, name);
      recordSection(node, name, sectionsByNode.get(ownerId)?.kind);
    }
  }

  // A caption in the long strip can cover several candidates. Other layouts
  // label each candidate separately. Never join by name, asset ID or proximity.
  // Build this view only for the inspector, not the two merge indexes.
  let members: Map<string, MemberLayers> | undefined;
  function memberLayers(id: string) {
    if (!members) {
      members = new Map();
      const groups = new Map<string, MemberLayers>();
      for (const [nodeId, item] of byNode) {
        if (!item.slot || (item.field !== "portrait" && item.field !== "name"))
          continue;
        const kind = sectionsByNode.get(nodeId)?.kind;
        if (kind !== "lineup" && kind !== "regular") continue;
        const node = nodesById.get(nodeId)!;
        if (node.properties.meta?.visible === false) continue;
        const key = JSON.stringify([
          item.entryId,
          item.lineupId,
          item.slot,
          kind === "lineup" && groupedNames ? undefined : item.candidate,
        ]);
        let group = groups.get(key);
        if (!group) {
          group = { slot: item.slot, ids: [], names: [], portraits: [] };
          groups.set(key, group);
        }
        group.ids.push(nodeId);
        if (item.field === "name") group.names.push(nodeId);
        else group.portraits.push(nodeId);
        members.set(nodeId, group);
      }
      // Without a visible shared caption each portrait is independently
      // selectable. Do not highlight the other choices in the same hand.
      for (const group of groups.values()) {
        if (group.names.length || group.portraits.length < 2) continue;
        for (const portrait of group.portraits)
          members.set(portrait, {
            slot: group.slot,
            ids: [portrait],
            portraits: [portrait],
            names: [],
          });
      }
    }
    return members.get(id);
  }

  const codeBattleIds = new Set(Array.from(codeMatchups.values()).flat());
  function resolveEntry({ entryId, lineupId }: GameTarget) {
    return lineupId &&
      codeBattleIds.has(entryId) &&
      relatedEntries.get(entryId)?.includes(lineupId)
      ? lineupId
      : entryId;
  }
  function entryRows(target: GameTarget) {
    return visible.get(resolveEntry(target)) ?? [];
  }
  const sameLine = (row: Match, target: GameTarget) =>
    target.lineupId === undefined || row.target.lineupId === target.lineupId;
  function anchor(rows: Match[], field: Field | undefined) {
    return (
      (field && rows.find((row) => row.target.field === field)) ||
      rows.find((row) => row.target.field === "portrait") ||
      rows.find(
        (row) =>
          row.target.field === "condition" || row.target.field === "label",
      ) ||
      rows[0]
    )?.id;
  }

  function findSection(target: GameTarget, nodeId?: string) {
    const resolved = { ...target, entryId: resolveEntry(target) };
    const source = nodeId && sectionsByNode.get(nodeId);
    if (
      source &&
      sectionKey(source.kind, source.target) ===
        sectionKey(source.kind, resolved)
    )
      return source;
    if (sectionsByTarget.has(target))
      return sectionsByTarget.get(target) ?? undefined;
    const lookup = (kind: SectionKind) =>
      sections.get(sectionKey(kind, resolved));
    if (!dojo) return lookup("regular");
    if (target.field === "lineup") return lookup("lineup");
    if (target.field === "skill") return lookup("skill") ?? lookup("lineup");
    if (target.field === "gear") return lookup("config") ?? lookup("lineup");
    if (
      target.field === "condition" ||
      target.field === "operations" ||
      target.field === "entry" ||
      target.field === "label"
    )
      return;
    return lookup("lineup") ?? lookup("config") ?? lookup("skill");
  }

  return {
    byNode: byNode as ReadonlyMap<string, GameTarget>,
    memberLayers,
    sharedSkillLayer: (id: string) => sharedSkills.get(id),
    // Only unambiguous, visible code-backed skills have a concrete editor.
    skillSources: Array.from(sections.values()).flatMap(
      ({ kind, target, nodes }) =>
        kind === "skill" && nodes.length && codeBattleIds.has(target.entryId)
          ? [target]
          : [],
    ),
    find(target: GameTarget): string | undefined {
      const entry = entryRows(target);
      const line = entry.filter((row) => sameLine(row, target));
      if (target.slot !== undefined) {
        const hand = line.filter((row) => row.target.slot === target.slot);
        const candidate = target.candidate ?? 0;
        const exact = hand.filter((row) => row.target.candidate === candidate);
        const primary = hand.filter((row) => row.target.candidate === 0);
        const best =
          anchor(exact, target.field) ??
          anchor(primary, target.field) ??
          anchor(hand, target.field);
        if (best) return best;
      }
      const shared = entry.filter((row) => row.target.lineupId === undefined);
      const common =
        target.field === "condition" || target.field === "operations"
          ? shared.find((row) => row.target.field === target.field)?.id
          : undefined;
      return (
        common ?? anchor(line, target.field) ?? anchor(entry, target.field)
      );
    },
    related(target: GameTarget): string[] {
      if (target.slot !== undefined || target.lineupId !== undefined)
        return entryRows(target)
          .filter(
            (row) =>
              sameLine(row, target) &&
              (target.slot === undefined || row.target.slot === target.slot),
          )
          .map(({ id }) => id);
      return (relatedEntries.get(target.entryId) ?? [target.entryId]).flatMap(
        (id) => visible.get(id)?.map((row) => row.id) ?? [],
      );
    },
    sectionTarget(nodeId: string): GameTarget | undefined {
      return inspectorTargets.get(nodeId) ?? byNode.get(nodeId);
    },
    sectionKind(target: GameTarget, nodeId?: string): SectionKind | undefined {
      return findSection(target, nodeId)?.kind;
    },
    section(target: GameTarget, nodeId?: string): string[] {
      return findSection(target, nodeId)?.nodes.map(({ id }) => id) ?? [];
    },
  };
}
