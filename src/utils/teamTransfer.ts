import { withGuideOrder, reorderGuideBlock } from "./guideOrder";
import type { DojoProject, TeamTransfer } from "@/types/dojo";
import {
  detectLinkedRole,
  hasDojoAlternatives,
  hasLinkedBuild,
  type TeamBuildRef,
} from "./linkedTeams";

// The stored order is shared by the two dojo lists. Only change the order
// visible in the target list; do not reshuffle the other group.
export function planTeamTransfer(
  source: DojoProject,
  target: DojoProject,
  request: TeamTransfer,
) {
  const { fromRoot, toRoot, entryId, anchorId, side } = request;
  const sameRoot = fromRoot === toRoot;
  const entry = source.entries.find((e) => e.id === entryId);
  if (!entry) throw new Error("找不到要移动的阵容");
  if (sameRoot && anchorId === entryId) return;
  const dojo = target.layout === "dojo";
  const anchor = anchorId
    ? target.entries.find((e) => e.id === anchorId)
    : undefined;
  if (anchorId && !anchor) throw new Error("目标位置已改变，请重新拖动");
  const role = dojo
    ? (request.role ??
      anchor?.role ??
      (source.layout === "dojo" ? entry.role : detectLinkedRole(entry.source)))
    : entry.role;
  if (dojo && anchor && anchor.role !== role)
    throw new Error("目标分组已改变，请重新拖动");
  if ((!dojo || role === "config") && hasDojoAlternatives(entry))
    throw new Error("包含翻牌候选的阵容只能移入 PVP 画布的翻牌分组");
  if (dojo && role === "config" && !hasLinkedBuild(entry.source))
    throw new Error("这套阵容没有开启配装，只能放入翻牌码");
  const remaining = source.entries.filter((e) => e.id !== entryId);
  const entries = sameRoot ? [...remaining] : [...target.entries];
  const entryIds = new Set(entries.map((e) => e.id));
  if (!sameRoot && target.guide) {
    for (const [i, build] of target.guide.draft.builds.entries()) {
      entryIds.add("text-" + (build.buildId ?? target.guide.keys.builds[i]));
    }
  }
  // A different canvas may contain a copy of this project with the same IDs.
  const referencedIds = sameRoot
    ? []
    : entries.flatMap((e) => [
        ...Object.values(e.buildRefs ?? {}).map((ref) => ref.entryId),
        ...Object.values(e.alternatives ?? {}).flatMap((picks) =>
          picks.flatMap(({ buildRef }) => (buildRef ? [buildRef.entryId] : [])),
        ),
      ]);
  const id =
    entryIds.has(entryId) || referencedIds.includes(entryId)
      ? crypto.randomUUID()
      : entryId;
  const moving = { ...entry, id, role };
  if (!sameRoot || role !== "battle") delete moving.matchupId;
  if (!sameRoot) {
    const invalidIds = new Map<string, string>();
    function keepMissing(ref: TeamBuildRef) {
      if (!entryIds.has(ref.entryId)) return ref;
      const missingId = invalidIds.get(ref.entryId) ?? crypto.randomUUID();
      invalidIds.set(ref.entryId, missingId);
      return { ...ref, entryId: missingId };
    }
    if (moving.buildRefs)
      moving.buildRefs = Object.fromEntries(
        Object.entries(moving.buildRefs).map(([slot, ref]) => [
          slot,
          keepMissing(ref),
        ]),
      );
    if (moving.alternatives)
      moving.alternatives = Object.fromEntries(
        Object.entries(moving.alternatives).map(([slot, picks]) => [
          slot,
          picks.map((pick) =>
            pick.buildRef
              ? { ...pick, buildRef: keepMissing(pick.buildRef) }
              : pick,
          ),
        ]),
      );
  }
  const group = entries.filter((e) => !dojo || e.role === role);
  const position = anchor
    ? group.indexOf(anchor) + (side === "before" ? 0 : 1)
    : group.length;
  if (sameRoot && role === entry.role) {
    const oldIndex = source.entries
      .filter((e) => !dojo || e.role === role)
      .indexOf(entry);
    if (oldIndex === position) return;
  }
  const index = group[position]
    ? entries.indexOf(group[position])
    : group.length
      ? entries.indexOf(group[group.length - 1]) + 1
      : entries.length;
  entries.splice(index, 0, moving);
  let destination = { ...target, entries };
  if (dojo && target.order) {
    // Newly inserted or reassigned teams keep the destination's mixed order.
    const current = target.order[role].filter((key) => key !== id);
    const next = withGuideOrder({
      ...destination,
      order: { ...target.order, [role]: [...current, id] },
    });
    destination = anchorId
      ? (reorderGuideBlock(next, {
          ...request,
          fromRoot: toRoot,
          entryId: id,
          role,
          side: side ?? "after",
        }) ?? next)
      : next;
  }
  return {
    source: sameRoot
      ? destination
      : {
          ...source,
          entries: remaining,
          origin: remaining.length || source.guide ? source.origin : undefined,
        },
    destination,
    moving,
  };
}
