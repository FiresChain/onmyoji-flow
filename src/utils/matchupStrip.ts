import {
  bodyWidth,
  inset,
  oneLineSize,
  textHeight,
  type Page,
} from "./linkedTeamLayout";
import type { LinkedTeamTheme } from "./linkedTeamArt";
import type { LinkedGroup, LinkedMember } from "./linkedTeams";

const heroKey = (member: LinkedMember) =>
  member.asset.assetId || member.asset.id || member.name;

// Only multiple builds of the same hero need a pointer beside the portrait.
// Resolve after the user has ordered the groups, never from a name or a speed.
export function buildNumbers(configs: LinkedGroup[]) {
  const numbers = new Map<string, number>();
  const heroes = new Set<string>();
  const repeated = new Set<string>();
  configs
    .flatMap((group) => group.members)
    .forEach((member, i) => {
      const hero = heroKey(member);
      if (heroes.has(hero)) repeated.add(hero);
      heroes.add(hero);
      if (member.configKey) numbers.set(member.configKey, i + 1);
    });
  return (member: LinkedMember) =>
    member.configKey && repeated.has(heroKey(member))
      ? numbers.get(member.configKey)
      : undefined;
}

// Keep candidate names together at a line break whenever possible.
function pickLabel(names: string[], width: number) {
  const joined = names.join(" / ");
  const size = oneLineSize(joined, width, 25, 16);
  if (size >= 21) return { text: joined, font: size };
  if (names.length === 1) {
    const chars = Array.from(joined);
    if (size >= 19 || chars.length <= 3) return { text: joined, font: size };
    const ref = joined.lastIndexOf(" #");
    if (ref > 0)
      return {
        text: joined.slice(0, ref) + "\n" + joined.slice(ref + 1),
        font: 21,
      };
    const mid = Math.ceil(chars.length / 2);
    return {
      text: chars.slice(0, mid).join("") + "\n" + chars.slice(mid).join(""),
      font: 22,
    };
  }
  const lines = names.slice(0, 1);
  for (const name of names.slice(1)) {
    const last = lines.length - 1;
    const next = lines[last] + " / " + name;
    if (oneLineSize(next, width, 22, 16) >= 20) lines[last] = next;
    else lines.push(name);
  }
  const font = Math.min(
    ...lines.map((line) => oneLineSize(line, width, 22, 19)),
  );
  return { text: lines.join("\n"), font };
}

export function matchupStrip(
  c: Page,
  theme: LinkedTeamTheme,
  top: number,
  group: LinkedGroup,
  showNames: boolean,
  numberOf: ReturnType<typeof buildNumbers>,
) {
  if (!group.members.length) return top;
  const hands = group.members.map((primary, index) => {
    const master = primary.asset.library === "onmyoji";
    const slot = group.memberSlots?.[index];
    const key = "member_" + index;
    const picks = [
      { ...primary, key },
      ...(slot == null ? [] : (group.alternatives?.[slot] ?? [])),
    ];
    const weight =
      picks.length === 1 && showNames && primary.name.length >= 6
        ? 1.22
        : 1 + 0.56 * Math.min(4, picks.length - 1);
    return { picks, master, weight };
  });
  // Game codes put the master first. Preserve shikigami order and node keys.
  hands.sort((a, b) => Number(a.master) - Number(b.master));
  const unit = bodyWidth / hands.reduce((sum, h) => sum + h.weight, 0);
  const size = Math.min(108, Math.floor(unit - 12));
  let left = inset;
  let bottom = top;
  for (const { picks, master, weight } of hands) {
    const w = unit * weight;
    const center = left + w / 2;
    if (master && left > inset) {
      c.box(
        "masterRule",
        "阴阳师分隔线",
        [left - 1, top + 10, 2, size - 20],
        theme.line,
      );
    }
    // Share a hand horizontally. More than five options wrap inside that hand.
    let y = top;
    for (let offset = 0; offset < picks.length; offset += 5) {
      const row = picks.slice(offset, offset + 5);
      const step =
        row.length === 1
          ? 0
          : Math.min(size * 0.8, (w - size - 12) / (row.length - 1));
      const labels: string[] = [];
      row.forEach((member, i) => {
        const cx = center + (i - (row.length - 1) / 2) * step;
        if (member.missingPortrait) {
          c.box(
            member.key + "_fallback",
            "待确认头像",
            [cx - size / 2, y, size, size],
            theme.tint,
            { radius: size / 2 },
          );
          c.text(
            member.key + "_unknown",
            "待确认",
            [cx - size / 2, y, size, size],
            "?",
            32,
            { align: "center", color: theme.accent },
          );
        } else {
          c.portrait(member.key + "_portrait", member, [
            cx - size / 2,
            y,
            size,
            size,
          ]);
        }
        const number = numberOf(member);
        const name =
          showNames || master || member.missingPortrait ? member.name : "";
        labels.push(
          [name, number ? "#" + String(number).padStart(2, "0") : ""]
            .filter(Boolean)
            .join(" "),
        );
      });
      y += size + 4;
      if (labels.some(Boolean)) {
        const { text: name, font } = pickLabel(
          labels.map((v) => v || "—"),
          w,
        );
        const h = textHeight(name, w, font);
        c.text(row[0].key + "_name", "成员姓名", [left, y, w, h], name, font, {
          align: "center",
          weight: 660,
          color: master ? theme.accent : theme.ink,
        });
        y += h;
      }
      y += 10;
    }
    bottom = Math.max(bottom, y);
    left += w;
  }
  return bottom;
}
