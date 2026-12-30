import {
  bodyWidth,
  inset,
  oneLineSize,
  textHeight,
  type Page,
} from "./linkedTeamLayout";
import type { LinkedTeamTheme } from "./linkedTeamArt";
import type { LinkedGroup, LinkedMember } from "./linkedTeams";
import type { MatchupLayout } from "@/types/dojo";
import { soulAsset } from "./guideInlineAssets";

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

type PickBandRow = { first: number; last: number; y: number };
type PickBandHand = {
  fixed: boolean;
  right: number;
  rows: PickBandRow[];
};

// Track image centers so a longer name never makes an isolated hand's backing
// wider or taller. The ornament keeps its frame and existing layer key.
function pickBands(
  c: Page,
  theme: LinkedTeamTheme,
  top: number,
  height: number,
  end: number,
  size: number,
  hands: PickBandHand[],
) {
  if (!theme.pvp || end <= inset) return;
  const originY = top - 4;
  if (theme.pvp.legacy) {
    const w = end - inset;
    const h = height + 8;
    const split =
      (hands.filter((hand) => hand.fixed).pop()?.right ?? inset) - inset;
    const options =
      split < w
        ? `<path d="M${split + 7} 0H${w}L${w - 12} ${h}H${split - 5}Z" fill="${theme.pvp.gold}" opacity=".16"/><path d="M${w - 5} 0l-6 42" stroke="${theme.pvp.gold}" stroke-width="3"/>`
        : "";
    c.ornament(
      "pickBands",
      "翻牌分组底色",
      [inset, originY, w, h],
      `<path d="M12 0H${split}L${split - 12} ${h}H0Z" fill="${theme.tint}" opacity=".80"/>${options}`,
      -15,
    );
    return;
  }
  const fixed: PickBandRow[] = [];
  const paths: string[] = [];
  const ribbon = (rows: PickBandRow[]) => {
    if (!rows.length) return;
    const points = rows
      .flatMap(({ first, last, y }) => [
        `${first - inset} ${y - originY}`,
        `${last - inset} ${y - originY}`,
      ])
      .join(" L");
    paths.push(
      `<path d="M${points}" stroke="${theme.accent}" stroke-opacity=".13" stroke-width="${size * 0.82}" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`,
    );
  };

  for (const hand of hands) {
    const [first, ...extra] = hand.rows;
    if (hand.fixed) {
      fixed.push(first);
      for (const row of extra) ribbon([row]);
      continue;
    }
    const left =
      Math.min(...hand.rows.map((row) => row.first)) - size / 2 - inset;
    const right =
      Math.min(
        hand.right,
        Math.max(...hand.rows.map((row) => row.last)) + size / 2 + 9,
      ) - inset;
    const y = first.y - size / 2 - originY;
    const bottom = hand.rows[hand.rows.length - 1].y + size / 2 - originY;
    const gold = theme.pvp.gold;
    paths.push(
      `<path d="M${left + 12} ${y}H${right - 8}L${right - 20} ${bottom}H${left}Z" fill="${gold}" opacity=".15"/>`,
      `<path d="M${right} ${y}l-7 ${Math.min(42, size * 0.4)}" stroke="${gold}" stroke-opacity=".8" stroke-width="2.4"/>`,
    );
  }
  ribbon(fixed);
  c.ornament(
    "pickBands",
    "翻牌分组底色",
    [inset, originY, end - inset, height + 8],
    paths.join(""),
    -15,
  );
}

export function matchupStrip(
  c: Page,
  theme: LinkedTeamTheme,
  top: number,
  group: LinkedGroup,
  showNames: boolean,
  numberOf: ReturnType<typeof buildNumbers>,
  keepLayers = false,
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
  let end = inset;
  const bands: PickBandHand[] = [];
  for (const [i, { picks, master, weight }] of hands.entries()) {
    const w = unit * weight;
    if (!master) end = left + w;
    const center = left + w / 2;
    const band = { fixed: i < 4, right: left + w, rows: [] as PickBandRow[] };
    if (theme.pvp && !master) bands.push(band);
    if (master && left > inset) {
      c.box(
        "masterRule",
        "阴阳师分隔线",
        [left - 1, top + 10, 2, size - 20],
        theme.pvp ? "transparent" : theme.line,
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
      if (theme.pvp && !master) {
        const spread = ((row.length - 1) / 2) * step;
        band.rows.push({
          first: center - spread,
          last: center + spread,
          y: y + size / 2,
        });
      }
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
      const visible = labels.some(Boolean);
      if (visible || keepLayers) {
        const { text: name, font } = pickLabel(
          visible
            ? labels.map((v) => v || "—")
            : row.map((member) => member.name),
          w,
        );
        const labelKey = row[0].key + "_name";
        const h = c.fitText(labelKey, textHeight(name, w, font));
        c.withVisibility(visible, () =>
          c.text(labelKey, "成员姓名", [left, y, w, h], name, font, {
            align: "center",
            weight: 660,
            color: master ? theme.accent : theme.ink,
          }),
        );
        if (visible) y += h;
      }
      y += 10;
    }
    bottom = Math.max(bottom, y);
    left += w;
  }
  pickBands(c, theme, top, bottom - top - 10, end, size, bands);
  return bottom;
}

type GuidePick = LinkedMember & { key: string };

const lastHand = 6;
const masterSlot = 0;
const portraitAdvance = 0.73;
const columnGap = 16;
const masterGap = 20;
const rowGap = 10;

function guideHands(group: LinkedGroup) {
  const hands = new Map<number, GuidePick[]>();
  let nextHand = 1;
  group.members.forEach((primary, index) => {
    const slot = group.memberSlots?.[index];
    const master = primary.asset.library === "onmyoji";
    const hand = master ? masterSlot : slot || nextHand;
    if (!master) nextHand = hand + 1;
    hands.set(hand, [
      { ...primary, key: "member_" + index },
      ...(slot == null ? [] : (group.alternatives?.[slot] ?? [])),
    ]);
  });
  return hands;
}

function guidePickRows(picks: GuidePick[]) {
  const count = Math.ceil(picks.length / 3);
  const perRow = Math.floor(picks.length / count);
  const larger = picks.length % count;
  let offset = 0;
  return Array.from({ length: count }, (_, index) => {
    const end = offset + perRow + Number(index < larger);
    const row = picks.slice(offset, end);
    offset = end;
    return row;
  });
}

type GuideBadge = { number: number; asset?: ReturnType<typeof soulAsset> };

function guideBadges(configs: LinkedGroup[], legacy: boolean) {
  const byHero = new Map<string, Map<string, GuideBadge>>();
  configs
    .flatMap((group) => group.members)
    .forEach((member, index) => {
      if (!member.configKey || member.asset.library === "onmyoji") return;
      const hero = heroKey(member);
      const builds = byHero.get(hero) ?? new Map();
      if (!builds.has(member.configKey))
        builds.set(member.configKey, {
          number: index + 1,
          asset: soulAsset(member.soulNames ?? member.sets, false, legacy),
        });
      byHero.set(hero, builds);
    });
  const badges = new Map<string, GuideBadge>();
  for (const builds of byHero.values()) {
    if (builds.size < 2) continue;
    const iconCounts = new Map<string, number>();
    for (const { asset } of builds.values()) {
      if (asset)
        iconCounts.set(asset.assetId, (iconCounts.get(asset.assetId) ?? 0) + 1);
    }
    for (const [key, { number, asset }] of builds) {
      badges.set(key, {
        number,
        asset: asset && iconCounts.get(asset.assetId) === 1 ? asset : undefined,
      });
    }
  }
  return badges;
}

export function createGuideStrip(
  battles: LinkedGroup[],
  configs: LinkedGroup[],
  showNames: boolean,
  showBadges: boolean,
  keepLayers: boolean,
  legacy = false,
) {
  const lineups = new Map(battles.map((group) => [group, guideHands(group)]));
  const handCount = [...lineups.values()].some((hands) => hands.has(lastHand))
    ? lastHand
    : lastHand - 1;
  const slots = [
    ...Array.from({ length: handCount }, (_, index) => index + 1),
    masterSlot,
  ];
  const spans = slots.map((slot) => {
    const max = Math.max(
      1,
      ...[...lineups.values()].map((hands) => hands.get(slot)?.length ?? 0),
    );
    const rowLength = Math.min(3, max === 4 ? 2 : max);
    return 1 + (rowLength - 1) * portraitAdvance;
  });
  const available = bodyWidth - columnGap * slots.length - masterGap;
  const units = spans.reduce((total, span) => total + span, 0);
  const size = Math.min(108, Math.floor(available / units));
  const spacing = (available - size * units) / slots.length + columnGap;
  let left = inset;
  const columns = slots.map((slot, index) => {
    if (slot === masterSlot) left += masterGap;
    const width = spans[index] * size + spacing;
    const column = { slot, width, left, center: left + width / 2 };
    left += width;
    return column;
  });
  let badges =
    showBadges || keepLayers ? guideBadges(configs, legacy) : undefined;

  return (
    c: Page,
    theme: LinkedTeamTheme,
    top: number,
    group: LinkedGroup,
    layout?: MatchupLayout,
  ) => {
    if (!group.members.length) return top;
    const namesVisible = layout?.showNames ?? showNames;
    const badgesVisible = layout?.showBadges ?? showBadges;
    if (badgesVisible && !badges) badges = guideBadges(configs, legacy);
    const gap =
      layout?.spacing === "tight"
        ? 6
        : layout?.spacing === "wide"
          ? 18
          : rowGap;
    const hands = lineups.get(group) ?? guideHands(group);
    const stacks = columns.map((column) => {
      const picks = hands.get(column.slot) ?? [];
      const rows = guidePickRows(picks).map((row, index) => {
        const displayedNames = row
          .filter((member) => namesVisible || member.missingPortrait)
          .map((member) => member.name);
        const visible = displayedNames.length > 0;
        const label = pickLabel(
          visible ? displayedNames : row.map((member) => member.name),
          column.width,
        );
        // Keep the saved label ID for each row that existed in the old strip.
        const key = (picks[index * 5] ?? row[0]).key + "_name";
        const height =
          visible || keepLayers
            ? c.fitText(key, textHeight(label.text, column.width, label.font))
            : 0;
        return { row, label, key, height, visible };
      });
      const height = rows.length
        ? rows.reduce(
            (total, row) => total + size + gap + (row.visible ? row.height : 0),
            -gap,
          )
        : size;
      return { ...column, rows, height };
    });
    const height = Math.max(...stacks.map((stack) => stack.height));
    const bands: PickBandHand[] = [];

    for (const stack of stacks) {
      const master = stack.slot === masterSlot;
      let y = top + (height - stack.height) / 2;
      const band = {
        fixed: stack.slot <= 4,
        right: stack.left + stack.width,
        rows: [] as PickBandRow[],
      };
      if (theme.pvp && !master) bands.push(band);
      if (master) {
        c.box(
          "masterRule",
          "阴阳师分隔线",
          [stack.left - masterGap / 2 - 1, top + 6, 2, height - 12],
          theme.pvp ? "transparent" : theme.line,
        );
      }
      if (!stack.rows.length) {
        if (theme.pvp && !master)
          band.rows.push({
            first: stack.center,
            last: stack.center,
            y: y + size / 2,
          });
        const rect: [number, number, number, number] = [
          stack.center - size / 2,
          y,
          size,
          size,
        ];
        c.box(
          "emptyHand_" + stack.slot,
          master ? "空阴阳师位" : "空手位",
          rect,
          theme.tint,
          { radius: size / 2 },
        );
        c.text("emptyHandMark_" + stack.slot, "空位标记", rect, "—", 22, {
          align: "center",
          color: theme.accent,
        });
        continue;
      }
      for (const {
        row,
        key,
        label,
        height: labelHeight,
        visible,
      } of stack.rows) {
        if (theme.pvp && !master) {
          const spread = ((row.length - 1) / 2) * size * portraitAdvance;
          band.rows.push({
            first: stack.center - spread,
            last: stack.center + spread,
            y: y + size / 2,
          });
        }
        row.forEach((member, index) => {
          const center =
            stack.center +
            (index - (row.length - 1) / 2) * size * portraitAdvance;
          const rect: [number, number, number, number] = [
            center - size / 2,
            y,
            size,
            size,
          ];
          if (member.missingPortrait) {
            c.box(
              member.key + "_fallback",
              "待确认头像",
              rect,
              theme.tint,
              {
                radius: size / 2,
              },
              5,
            );
            c.text(member.key + "_unknown", "待确认", rect, "?", 28, {
              align: "center",
              color: theme.accent,
            });
          } else {
            c.portrait(member.key + "_portrait", member, rect);
          }
          const badge = member.configKey && badges?.get(member.configKey);
          if (!master && badge) {
            c.withVisibility(badgesVisible, () => {
              const badgeSize = Math.max(26, Math.round(size * 0.37));
              const badgeRect: [number, number, number, number] = [
                rect[0] + size - badgeSize + 3,
                y + size - badgeSize + 3,
                badgeSize,
                badgeSize,
              ];
              c.box(
                member.key + "_buildBadgePaper",
                "配装标记底色",
                badgeRect,
                theme.surface,
                { radius: badgeSize / 2, stroke: theme.line, strokeWidth: 1 },
                8,
              );
              if (badge.asset) {
                c.soul(
                  member.key + "_buildBadgeIcon",
                  "配装御魂",
                  [
                    badgeRect[0] + 2,
                    badgeRect[1] + 2,
                    badgeSize - 4,
                    badgeSize - 4,
                  ],
                  badge.asset,
                  9,
                );
              } else {
                const number = String(badge.number).padStart(2, "0");
                // The editable text frame needs room for TextNode's 8px padding.
                const width = badgeSize + 12;
                const font = oneLineSize(number, width, 17, 10);
                const height = textHeight(number, width, font);
                c.text(
                  member.key + "_buildBadgeNumber",
                  "配装序号",
                  [
                    badgeRect[0] + (badgeSize - width) / 2,
                    badgeRect[1] + (badgeSize - height) / 2,
                    width,
                    height,
                  ],
                  number,
                  font,
                  { align: "center", color: theme.accent, weight: 720 },
                );
              }
            });
          }
        });
        if (visible || keepLayers) {
          c.withVisibility(visible, () =>
            c.text(
              key,
              "成员姓名",
              [stack.left, y + size + 5, stack.width, labelHeight],
              label.text,
              label.font,
              {
                align: "center",
                weight: 660,
                color: master ? theme.accent : theme.ink,
              },
            ),
          );
        }
        y += size + gap + (visible ? labelHeight : 0);
      }
    }
    pickBands(
      c,
      theme,
      top,
      height,
      columns[handCount].left - masterGap,
      size,
      bands,
    );
    return top + height + gap;
  };
}
