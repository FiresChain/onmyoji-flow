import {
  entryConfigEnabled,
  replaceTeamEntryMember,
  setTeamBuildRef,
  setTeamEntryConfig,
  type TeamEntryDraft,
} from "./teamEntryEdit";
import { MAX_DOJO_ALTERNATIVES, type DojoAlternative } from "./linkedTeams";
import type { GuideMatchup, DraftOption } from "./guideLab/draftEditor";

export type CandidateEdit = { index: number; value: DojoAlternative | null };

function choices(draft: TeamEntryDraft, slot: number) {
  const first = draft.source.formation.members[slot];
  if (!first?.occupied || !first.id) return [];
  const primary: DojoAlternative = {
    id: first.id,
    buildRef: draft.buildRefs?.[slot],
  };
  return [primary, ...(draft.alternatives?.[slot] ?? [])];
}

// The code's native member remains the first pick. Additional candidates never
// overwrite its skills or targets unless the user replaces/removes that member.
export function editCandidate(
  draft: TeamEntryDraft,
  slot: number,
  { index, value }: CandidateEdit,
) {
  if (!Number.isInteger(slot) || slot < 0 || slot >= draft.source.slotCount)
    return;
  const picks = choices(draft, slot);
  if (index < 0 || index > picks.length || (!value && index === picks.length))
    return;
  if (value) {
    if (
      index > MAX_DOJO_ALTERNATIVES ||
      !Number.isSafeInteger(value.id) ||
      value.id <= 0
    )
      return;
    if (
      picks.some(
        (other, i) =>
          i !== index &&
          other.id === value.id &&
          other.buildRef?.entryId === value.buildRef?.entryId &&
          other.buildRef?.slot === value.buildRef?.slot,
      )
    )
      return;
    if (slot === 0 && picks[index]?.id === value.id) return;
    picks.splice(index, 1, value);
  } else picks.splice(index, 1);
  const [primary, ...extra] = picks;
  if (index === 0) {
    replaceTeamEntryMember(draft.source, slot, primary?.id ?? null);
    if (primary?.buildRef && entryConfigEnabled(draft.source, slot))
      setTeamEntryConfig(draft.source, slot, false);
    setTeamBuildRef(draft, slot, primary?.buildRef);
    if (!slot && primary?.skills)
      draft.source.formation.members[0].skills = primary.skills;
  }
  const next = { ...draft.alternatives };
  if (extra.length) next[slot] = extra;
  else delete next[slot];
  draft.alternatives = Object.keys(next).length ? next : undefined;
}

export function dojoMatchup(
  drafts: TeamEntryDraft[],
  heroes: DraftOption[],
  masters: DraftOption[],
): GuideMatchup {
  const names = new Map(
    [...heroes, ...masters].map((a) => [a.library + ":" + a.id, a.name]),
  );
  const base = drafts.map((draft) => {
    const refs: NonNullable<GuideMatchup["base"][number]["buildRefs"]> = {};
    function hand(slot: number) {
      const group = choices(draft, slot);
      if (group.some((p) => p.buildRef))
        refs[slot] = group.map((p) =>
          p.buildRef ? p.buildRef.entryId + ":" + p.buildRef.slot : null,
        );
      const library = slot ? "shikigami" : "onmyoji";
      return group.map(
        (p) =>
          names.get(library + ":" + p.id) ||
          (slot ? "式神" : "阴阳师") + "#" + p.id,
      );
    }
    return {
      get label() {
        return draft.title;
      },
      set label(value: string) {
        draft.title = value;
      },
      picks: Array.from({ length: draft.source.slotCount - 1 }, (_, i) =>
        hand(i + 1),
      ),
      onmyoji: hand(0),
      buildRefs: refs,
    };
  });
  return {
    base,
    changes: [],
    get condition() {
      return drafts[0]?.scene ?? "";
    },
    set condition(value: string) {
      for (const draft of drafts) draft.scene = value;
    },
    get operations() {
      return (drafts[0]?.operation ?? "").split("\n");
    },
    set operations(lines: string[]) {
      for (const draft of drafts) draft.operation = lines.join("\n");
    },
  };
}
