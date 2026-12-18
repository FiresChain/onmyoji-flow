import type { DojoEntry } from "@/types/dojo";
import type { TeamBuildRef } from "./linkedTeams";
import {
  entryConfigEnabled,
  entryTarget,
  type TeamEntrySource,
} from "./teamEntryEdit";
import { resolveTeamCodeFormation } from "./teamCodeProjection";
import { speedMembers } from "./guideSpeed";

export type BuildChoice = {
  key: string;
  name: string;
  avatar?: string;
  suitAvatar?: string;
  position?: number;
  summary: string;
};
export type GuideConfigChoice = BuildChoice & {
  rarity?: string;
  master?: boolean;
  empty?: boolean;
  group: { id: string; title: string; imported?: boolean; edited?: boolean };
};

export type DojoBuildChoice = BuildChoice & {
  heroId: number;
  ref: TeamBuildRef;
};

export function dojoBuildChoices(
  entries: Pick<DojoEntry, "id" | "role" | "source" | "title">[],
): DojoBuildChoice[] {
  return entries.flatMap((entry) => {
    if (entry.role !== "config") return [];
    const source = entry.source as TeamEntrySource;
    const team = resolveTeamCodeFormation(source);
    const speeds = speedMembers({ ...team, teamCode: "" }, (name) => name);
    return team.members.flatMap((member, slot) => {
      const heroId = source.formation.members[slot].id;
      if (!heroId || !member.main || !entryConfigEnabled(source, slot))
        return [];
      const target = entryTarget(source, slot);
      if (!target?.yuhunConfigEnabled) return [];
      const speed = speeds.find((item) => item.slot === slot);
      const score =
        target.metricId === 7 && Number.isFinite(target.targetScore)
          ? (target.targetScore ?? 0)
          : 0;
      const lower = Math.max(
        score,
        speed && !speed.defaultLower ? (speed.min ?? 0) : 0,
      );
      const sets = member.fields?.sets
        ?.split("\n")
        .filter((name) => !name.endsWith("两件套"))
        .join(" / ");
      return [
        {
          key: entry.id + ":" + slot,
          heroId,
          ref: { entryId: entry.id, slot },
          name: member.main.name,
          avatar: member.main.avatar,
          suitAvatar: member.yuhun.find((suit) => suit.name === sets)?.avatar,
          summary: [lower > 0 ? "速度 ≥" + lower : "", sets]
            .filter(Boolean)
            .join(" · "),
        },
      ];
    });
  });
}
