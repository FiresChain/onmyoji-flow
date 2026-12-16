import type { DojoProject, TeamTransfer } from "@/types/dojo";
import { detectLinkedRole, hasLinkedBuild } from "./linkedTeams";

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
  if (dojo && role === "config" && !hasLinkedBuild(entry.source))
    throw new Error("这套阵容没有开启配装，只能放入翻牌码");
  const remaining = source.entries.filter((e) => e.id !== entryId);
  const entries = sameRoot ? [...remaining] : [...target.entries];
  const id = entries.some((e) => e.id === entryId)
    ? crypto.randomUUID()
    : entryId;
  const moving = { ...entry, id, role };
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
  const destination = { ...target, entries };
  return {
    source: sameRoot
      ? destination
      : {
          ...source,
          entries: remaining,
          origin: remaining.length ? source.origin : undefined,
        },
    destination,
    moving,
  };
}
