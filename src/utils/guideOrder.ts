import type { DojoProject, TeamTransfer } from "@/types/dojo";
import type { LinkedRole } from "./linkedTeams";
import { BUILD_GROUP_SIZE, textBuildGroup } from "./guideLab/configGroups";

/** Sorting is stable for the candidates/rows belonging to the same entry. */
export function orderedGuideItems<T>(
  project: DojoProject,
  role: LinkedRole,
  items: readonly T[],
  id: (item: T) => string,
): T[] {
  const order = project.order?.[role];
  if (!order?.length) return [...items];
  const positions = new Map(order.map((key, i) => [key, i]));
  return [...items].sort(
    (a, b) =>
      (positions.get(id(a)) ?? order.length) -
      (positions.get(id(b)) ?? order.length),
  );
}

// Config boundaries, unlike the numbering printed on cards, survive a move of
// a partially filled group. A decoded team always keeps its own slot count.
export function configBlocks(project: DojoProject) {
  const teams = new Set(
    project.entries.filter((e) => e.role === "config").map((e) => e.id),
  );
  const starts = new Set(project.order?.starts);
  const groups: string[][] = [];
  let active: string[] | undefined;
  for (const id of project.order?.config ?? project.guide?.keys.builds ?? []) {
    if (teams.has(id)) {
      groups.push([id]);
      active = undefined;
    } else {
      if (!active || starts.has(id) || active.length >= BUILD_GROUP_SIZE) {
        active = [];
        groups.push(active);
      }
      active.push(id);
    }
  }
  return groups;
}

export function guideBuildGroup(
  project: DojoProject,
  id: string,
  fallbackIndex: number,
) {
  const teams = new Set(project.entries.map((e) => e.id));
  const index = configBlocks(project)
    .filter((block) => !teams.has(block[0]))
    .findIndex((block) => block.includes(id));
  return textBuildGroup(index < 0 ? fallbackIndex : index * BUILD_GROUP_SIZE);
}

function battleBlocks(project: DojoProject, ids: string[]) {
  const membership = new Map(
    project.entries.map((e) => [e.id, e.matchupId ?? e.id]),
  );
  const groups = new Map<string, string[]>();
  for (const id of ids) {
    const key = membership.get(id) ?? id;
    const rows = groups.get(key) ?? [];
    rows.push(id);
    groups.set(key, rows);
  }
  return [...groups.values()];
}

/** Reconcile additions/removals once, before publishing any canvas changes. */
export function withGuideOrder(project: DojoProject): DojoProject {
  if (project.layout !== "dojo") return project;
  const keys = project.guide?.keys;
  function sorted(role: LinkedRole, extra: string[]) {
    return orderedGuideItems(
      project,
      role,
      [
        ...project.entries.filter((e) => e.role === role).map((e) => e.id),
        ...extra,
      ],
      (id) => id,
    );
  }
  const battle = battleBlocks(
    project,
    sorted("battle", keys?.matchups.map((m) => m.id) ?? []),
  ).flat();
  const config = sorted("config", keys?.builds ?? []);
  const order = {
    battle,
    config,
    starts: project.order?.starts?.filter((id) => config.includes(id)),
  };
  return { ...project, order };
}

/** Move entire matchups or configuration groups, regardless of import format. */
export function reorderGuideBlock(
  project: DojoProject,
  request: TeamTransfer,
): DojoProject | undefined {
  const { entryId, anchorId, side } = request;
  if (
    !anchorId ||
    !side ||
    request.fromRoot !== request.toRoot ||
    project.layout !== "dojo"
  )
    return;
  const normalized = withGuideOrder(project);
  const order = normalized.order!;
  const role = order.config.includes(entryId) ? "config" : "battle";
  if (request.role && role !== request.role) return;
  const blocks =
    role === "config"
      ? configBlocks(normalized)
      : battleBlocks(normalized, order.battle);
  const from = blocks.findIndex((block) => block.includes(entryId));
  const to = blocks.findIndex((block) => block.includes(anchorId));
  if (from < 0 || to < 0) return;
  if (from === to) {
    if (role !== "battle" || entryId === anchorId) return;
    const rows = blocks[from];
    rows.splice(rows.indexOf(entryId), 1);
    rows.splice(
      rows.indexOf(anchorId) + (side === "after" ? 1 : 0),
      0,
      entryId,
    );
    return { ...project, order: { ...order, battle: blocks.flat() } };
  }
  const target = to + (side === "after" ? 1 : 0) - (from < to ? 1 : 0);
  if (from === target) return;
  blocks.splice(target, 0, ...blocks.splice(from, 1));
  const ids = blocks.flat();
  const starts =
    role === "config"
      ? blocks
          .filter((block) => project.guide?.keys.builds.includes(block[0]))
          .map((block) => block[0])
      : order.starts;
  return { ...project, order: { ...order, [role]: ids, starts } };
}
