import type { GuideMatchup } from "./draftEditor";

type Lineup = GuideMatchup["base"][number];
type Change = GuideMatchup["changes"][number];

const hands = ["一", "二", "三", "四", "五"];
const handWarning = "手位待确认";
const maxLabelLength = 1_000;

const normalizeText = (value: string) =>
  value.normalize("NFKC").toLowerCase().replace(/\s/g, "");
const literal = (value: string) =>
  normalizeText(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const choicesPattern = (names: string[]) => names.map(literal).join("[/或、]");
const pickVerb = "(?:换成|换上|换为|改成|改为|补个|上个|补|选|上|翻|出|用|带)?";

function noteBody(note: string, when: string) {
  const ownSide = "(?:那我们|我们|我方|己方|自己|我)";
  const separator = /^(?:对方|对面|敌方)$/.test(when)
    ? `(?:[,，:]|(?=${ownSide}))`
    : "[,，:]?";
  const condition = when
    ? `(?:如果|若是|若|当)?${literal(when)}(?:的话)?${separator}`
    : "";
  const prefix = new RegExp(`^${condition}${ownSide}?(?:就|则|直接)?`);
  const text = normalizeText(note).replace(/[。.]$/, "");
  const match = prefix.exec(text);
  return match ? text.slice(match[0].length) : undefined;
}

function coversChoices(note: string, change: Change, onmyoji: string[]) {
  const body = noteBody(note, change.when);
  if (!body) return false;
  if (change.fullPicks) {
    if (change.fullPicks.some((names) => !names.length)) return false;
    const team = change.fullPicks.map(choicesPattern).join("\\+");
    const master = onmyoji.length ? `(?:\\+${choicesPattern(onmyoji)})?` : "";
    return new RegExp(`^${pickVerb}${team}${master}$`).test(body);
  }

  // Match the whole note and consume each indicated hand once. A trailing
  // tactic or extra suggestion keeps the original note in the explanation.
  const handsToMatch = Object.entries(change.pickOverrides).map(
    ([slot, names]) => {
      const hand = `(?:第)?[${slot}${hands[Number(slot) - 1]}](?:号位|手|位)?`;
      return new RegExp(`^${hand}${pickVerb}${choicesPattern(names)}`);
    },
  );
  let tail = body;
  while (handsToMatch.length) {
    const index = handsToMatch.findIndex((pattern) => pattern.test(tail));
    if (index < 0) return false;
    const [pattern] = handsToMatch.splice(index, 1);
    tail = tail.replace(pattern, "");
    if (handsToMatch.length) tail = tail.replace(/^[,，、+]/, "");
  }
  return tail.length === 0;
}

function hasUncertainNote(note: string, change: Change, names: string[]) {
  const body = noteBody(note, change.when);
  const firstChoice = new RegExp(
    `^(?:可以|考虑|优先|建议)?(?:第?[1-5一二三四五](?:号位|手|位)?)?${pickVerb}(?:${names.map(literal).join("|")})`,
  );
  return (
    body &&
    firstChoice.test(body) &&
    names.every((name) => body.includes(normalizeText(name)))
  );
}

function uncertainNote(parts: string[]) {
  return `${handWarning}：${parts.filter(Boolean).join("，")}`;
}

// Only a fully specified, identical expansion is redundant. Keep all author
// rows, candidate order, narrowing choices, and different copies of a hero.
function sameLineup(row: Lineup, other: Lineup) {
  return (
    row.picks.every(
      (names, index) =>
        names.length > 0 &&
        names.length === other.picks[index]?.length &&
        names.every(
          (name, i) =>
            name === other.picks[index][i] &&
            (row.buildRefs?.[index + 1]?.[i] ?? null) ===
              (other.buildRefs?.[index + 1]?.[i] ?? null),
        ),
    ) &&
    row.onmyoji.length === other.onmyoji.length &&
    row.onmyoji.every((name, i) => name === other.onmyoji[i])
  );
}

export function toLineupMatchup(matchup: GuideMatchup): GuideMatchup {
  return expandLineupMatchup(matchup);
}

export function expandLineupMatchup(
  matchup: GuideMatchup,
  onExpand?: (lineup: Lineup, changeIndex: number) => void,
): GuideMatchup {
  const base = matchup.base.map((lineup) => ({
    ...lineup,
    picks: lineup.picks.map((names) => [...names]),
    onmyoji: [...lineup.onmyoji],
    ...(lineup.buildRefs && {
      buildRefs: Object.fromEntries(
        Object.entries(lineup.buildRefs).map(([slot, refs]) => [
          slot,
          [...refs],
        ]),
      ),
    }),
  }));
  const redundantNotes = new Set<string>();
  const uncertainNotes = new Set<string>();
  const additionalNotes = new Set<string>();

  for (const [changeIndex, change] of matchup.changes.entries()) {
    const explicitlyLinked =
      change.baseRef === undefined ? undefined : matchup.base[change.baseRef];
    const original =
      explicitlyLinked ??
      (!change.fullPicks &&
      change.baseRef === undefined &&
      matchup.base.length === 1
        ? matchup.base[0]
        : undefined);
    const overrides = Object.entries(change.pickOverrides);
    const hasPicks = Boolean(
      change.fullPicks?.some((names) => names.length) || overrides.length,
    );
    const unplaced = change.unplaced ?? [];
    const hasBoundBuild = Object.values(change.buildRefs ?? {}).some((refs) =>
      refs.some(Boolean),
    );
    const canMakeLineup = hasPicks && (!change.inferredSlot || hasBoundBuild);

    if (canMakeLineup) {
      const buildRefs: NonNullable<Lineup["buildRefs"]> = {};
      const picks = hands.map((_, index) => {
        const slot = String(index + 1);
        const replacement = change.pickOverrides[slot];
        const names = change.fullPicks
          ? (change.fullPicks[index] ?? [])
          : (replacement ?? original?.picks[index] ?? []);
        const refs =
          change.fullPicks || replacement
            ? change.buildRefs?.[slot]
            : original?.buildRefs?.[slot];
        if (refs) buildRefs[slot] = [...refs];
        return [...names];
      });
      const warningLabel = change.when
        ? `${change.when}（${handWarning}）`
        : handWarning;
      const needsWarningNote =
        change.inferredSlot && warningLabel.length > maxLabelLength;
      const label =
        change.inferredSlot && !needsWarningNote ? warningLabel : change.when;
      const onmyoji = [...(original?.onmyoji ?? [])];
      const lineup = {
        ...(label && { label }),
        picks,
        onmyoji,
        ...(Object.keys(buildRefs).length && { buildRefs }),
      };
      if (!change.inferredSlot && !unplaced.length) {
        const duplicate = base.findIndex((row) => sameLineup(lineup, row));
        if (duplicate >= 0) {
          const notes = matchup.operations.filter(
            (note) => change.when && noteBody(note, change.when) !== undefined,
          );
          for (const note of notes) uncertainNotes.add(note);
          if (
            !notes.length &&
            change.when &&
            change.when !== "未说明条件" &&
            change.when !== base[duplicate].label
          )
            additionalNotes.add(
              change.when +
                "：使用" +
                (base[duplicate].label || "阵容 " + (duplicate + 1)),
            );
          continue;
        }
      }
      base.push(lineup);
      onExpand?.(lineup, changeIndex);
      const unplacedNotes = unplaced.length
        ? matchup.operations.filter((note) =>
            hasUncertainNote(note, change, unplaced),
          )
        : [];
      for (const note of unplacedNotes) uncertainNotes.add(note);
      if (needsWarningNote || (unplaced.length && !unplacedNotes.length)) {
        additionalNotes.add(
          uncertainNote([
            change.when,
            unplacedNotes.length ? "" : unplaced.join("/"),
          ]),
        );
      }
      if (!change.inferredSlot && !unplaced.length) {
        for (const note of matchup.operations) {
          if (coversChoices(note, change, onmyoji)) redundantNotes.add(note);
        }
      }
      continue;
    }

    const uncertainPicks = hands.flatMap((hand, index) => {
      const names =
        change.fullPicks?.[index] ?? change.pickOverrides[String(index + 1)];
      return names?.length ? [{ hand, names }] : [];
    });
    const names = [
      ...uncertainPicks.flatMap(({ names }) => names),
      ...unplaced,
    ];
    if (names.length) {
      const originalNotes = matchup.operations.filter((note) =>
        hasUncertainNote(note, change, names),
      );
      if (originalNotes.length) {
        for (const note of originalNotes) uncertainNotes.add(note);
      } else {
        const details = uncertainPicks.map(
          ({ hand, names }) => `${hand}手候选 ${names.join("/")}`,
        );
        additionalNotes.add(
          uncertainNote([change.when, ...details, unplaced.join("/")]),
        );
      }
    } else if (change.when) {
      additionalNotes.add(change.when);
    }
  }

  const operations = matchup.operations.filter(
    (note) => !redundantNotes.has(note) || uncertainNotes.has(note),
  );
  return {
    ...matchup,
    base,
    changes: [],
    operations: [
      ...operations,
      ...[...additionalNotes].filter((note) => !operations.includes(note)),
    ],
  };
}
