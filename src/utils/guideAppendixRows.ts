import type { Rect } from "@/configs/originals/card";
import {
  longDisplayDefaults,
  type DojoProject,
  type LongDisplayMode,
} from "@/types/dojo";
import { inlineSkills, soulAsset, type InlineSkill } from "./guideInlineAssets";
import type { LinkedTeamTheme } from "./linkedTeamArt";
import {
  bodyWidth,
  inset,
  oneLineSize,
  textHeight,
  type Page,
} from "./linkedTeamLayout";
import type { LinkedGroup, LinkedMember } from "./linkedTeams";

type AppendixOptions = Pick<DojoProject, "longDetails" | "longDisplay"> &
  Partial<Pick<DojoProject, "showNames" | "showSpeed">>;

const pad = 14;
const portraitSize = 54;
const skillSize = 44;
const rowIndex = (index: number) => String(index + 1).padStart(2, "0");
const deEmphasis = (theme: LinkedTeamTheme) => theme.ink + "cc";

function buildRowWash(
  accent: string,
  index: number,
  limitsOffset: number | undefined,
  markerOffset: number,
) {
  const striped = index % 2 === 0;
  const wash = striped ? accent + "0d" : "transparent";
  const fill =
    limitsOffset === undefined
      ? wash
      : `linear-gradient(90deg, ${wash} ${limitsOffset}px, ${accent}${striped ? "18" : "0c"} ${limitsOffset}px)`;
  if (index % 4) return fill;
  return `linear-gradient(${accent}, ${accent}) left top ${markerOffset}px / 5px 36px no-repeat, ${fill}`;
}

function icon(c: Page, key: string, label: string, rect: Rect, url: string) {
  c.node("imageNode", key, label, rect, 5).properties.image = {
    url,
    fit: "contain",
    effect: "still",
  };
}

const showIcon = (mode: LongDisplayMode, available: boolean) =>
  mode !== "text" && available;
const showName = (mode: LongDisplayMode, available: boolean) =>
  mode !== "icons" || !available;
const hasPortrait = ({ asset, missingPortrait }: LinkedMember) =>
  !missingPortrait && !!asset.avatar;

function optionalHeight(
  c: Page,
  key: string,
  value: string,
  width: number,
  font: number,
) {
  return value ? c.fitText(key, textHeight(value, width, font), 0) : 0;
}

function soulCell(
  c: Page,
  t: LinkedTeamTheme,
  key: string,
  label: string,
  raw: string,
  displayed: string,
  mode: LongDisplayMode,
  left: number,
  width: number,
  pair = false,
  iconSize?: number,
  legacy = false,
  relations = false,
) {
  const terms = raw.trim().split(/\s*(\r?\n|[/／+＋、>＞]|或)\s*/u);
  const tokens = terms.map((part, index) => ({
    label:
      index % 2
        ? /^[+＋\r\n]/u.test(part)
          ? "+"
          : relations && /^(?:或|、)$/u.test(part)
            ? "/"
            : part.normalize("NFKC")
        : part,
    asset: index % 2 || !part ? undefined : soulAsset(part, pair, legacy),
    isName: index % 2 === 0,
  }));
  const allKnown = tokens.every(({ asset, isName }) => asset || !isName);
  const available =
    !legacy || mode === "icons" ? tokens.some(({ asset }) => asset) : allKnown;
  const icons = showIcon(mode, available);
  const written = showName(mode, available);
  // A single editable caption retains the source wording, even for mixed
  // groups that have only some of their icons in the catalog.
  const wording = displayed
    .replace(/(?:加成)?(?:两|二|2)件套(?=\r?\n|$)/gu, " 2件")
    .replace(/\r?\n/gu, " + ");
  const setName =
    pair && !/(?:两|二|2\s*)件/u.test(wording) ? wording + " 2件" : wording;
  // Keep the original token index as part of the layer ID. A changed
  // separator or a wrapped row must not relink a manually chosen soul.
  const overlap =
    !relations &&
    !legacy &&
    allKnown &&
    tokens.length > 1 &&
    tokens.every((token) => token.isName || token.label !== "+");
  // Fit at least two overlapping choices next to a two-piece effect, even
  // in the narrower column used when a full hero name is also displayed.
  const separatorWidth = relations ? 38 : 44;
  const soulSize = overlap
    ? Math.min(iconSize ?? 36, Math.floor(width / 1.74))
    : (iconSize ?? 36);
  const effectOnly =
    !legacy &&
    tokens.every(
      (token) =>
        !token.isName || token.asset?.type === "team-code-two-piece-effect",
    );
  const marks = [
    ...tokens,
    ...(pair && !written && !effectOnly && !overlap
      ? [{ label: "2件", asset: undefined, isName: true }]
      : []),
  ]
    .map((token, index) => ({
      ...token,
      index,
      width: token.asset
        ? soulSize + (relations ? 0 : 4)
        : token.isName
          ? Math.min(
              width,
              Math.max(64, Array.from(token.label).length * 21 + 32),
            )
          : separatorWidth,
    }))
    .filter(
      (mark) =>
        legacy ||
        ((mark.isName || !overlap) && (mark.asset || !written || allKnown)),
    );
  const step = Math.max(1, Math.round(soulSize * 0.74));
  const perLine = Math.min(
    3,
    Math.max(1, 1 + Math.floor((width - soulSize) / step)),
  );
  const naturalWidth = overlap
    ? soulSize + (Math.min(marks.length, perLine) - 1) * step
    : marks.reduce((sum, mark) => sum + mark.width, 0);
  // Let a chain of icons use the whole column rather than wrapping the
  // priority separator onto a line of its own beside the same text.
  const stacked =
    iconSize !== undefined &&
    icons &&
    written &&
    (naturalWidth > width / 2 || overlap || (relations && tokens.length > 1));
  const words = stacked ? setName.replace(/\s*([/>])\s*/gu, "$1") : setName;
  const iconWidth = Math.min(
    written && !stacked ? Math.floor(width / 2) : width,
    naturalWidth,
  );
  const textLeft = left + (icons && written && !stacked ? iconWidth + 4 : 0);
  const textWidth = Math.max(1, left + width - textLeft);
  const textSize = oneLineSize(words, textWidth, pair ? 21 : 24, 19);
  const fitted = optionalHeight(c, key, words, textWidth, textSize);
  const bands = [0];
  let row = 0;
  let used = 0;
  const cells = marks.map((token, index) => {
    if (overlap && token.asset) {
      const line = Math.floor(index / perLine);
      bands[line] = soulSize;
      return {
        ...token,
        row: line,
        offset: (index % perLine) * step,
        size: soulSize,
        font: 0,
        height: soulSize,
      };
    }
    const size = Math.min(iconWidth, token.width);
    const next = marks[index + 1];
    const joined =
      next && !token.isName ? Math.min(iconWidth, size + next.width) : size;
    if (used && used + joined > iconWidth) {
      bands.push(0);
      row++;
      used = 0;
    }
    const font = token.isName ? 20 : relations ? 24 : 18;
    const height = token.asset
      ? soulSize
      : relations && !token.isName
        ? 50
        : textHeight(token.label, size - 8, font);
    const result = { ...token, row, offset: used, size, font, height };
    bands[row] = Math.max(bands[row], height);
    used += size;
    return result;
  });
  let bandTop = 0;
  const offsets = bands.map((height) => {
    const top = bandTop;
    bandTop += height + 4;
    return top;
  });
  const iconHeight = bandTop - 4;
  const height = stacked
    ? iconHeight + fitted
    : Math.max(icons ? iconHeight : 0, written ? fitted : 0);
  return {
    height,
    draw(top: number, band: number) {
      c.withVisibility(written && fitted > 0, () =>
        c.text(
          key,
          label,
          [
            textLeft,
            top + (band - fitted + (stacked ? iconHeight : 0)) / 2,
            textWidth,
            fitted || 1,
          ],
          words,
          textSize,
          {
            color: pair ? deEmphasis(t) : t.ink,
            weight: pair ? 575 : 680,
          },
        ),
      );
      if (!available) return;
      c.withVisibility(icons, () => {
        cells.forEach(
          ({
            label: word,
            asset,
            isName,
            offset,
            size,
            row,
            font,
            height,
            index,
          }) => {
            const markTop =
              top +
              (band - iconHeight - (stacked ? fitted : 0)) / 2 +
              offsets[row] +
              (bands[row] - height) / 2;
            if (asset) {
              c.soul(
                key + "_icon_" + index,
                word,
                [left + offset, markTop, soulSize, soulSize],
                asset,
              );
              // Plain alternatives need no separator. In icon-only mode
              // keep the author's explicit priority visible at the join.
              if (overlap && !written && tokens[index - 1]?.label === ">") {
                const cx = left + offset + (soulSize - step) / 2;
                const cy = markTop + soulSize - 8;
                c.box(
                  key + "_rank_" + index,
                  label,
                  [cx - 11, cy - 11, 22, 22],
                  t.surface,
                  { radius: 11 },
                  6,
                );
                c.text(
                  key + "_join_" + (index - 1),
                  label,
                  [cx - 19, cy - 20, 38, 40],
                  ">",
                  17,
                  { align: "center", weight: 750, color: t.accent },
                );
              }
            } else {
              c.text(
                key + "_join_" + index,
                label,
                [left + offset, markTop, size, height],
                word,
                font,
                {
                  align: isName ? "left" : "center",
                  color: isName || relations ? t.ink : deEmphasis(t),
                },
              );
            }
          },
        );
      });
    },
  };
}

// A game code can describe the second set as a named group on the next
// line, while a draft stores its two-piece effect in a separate field.
// Keep the original layer IDs for both representations and for hidden labels.
function pairedSouls(
  c: Page,
  t: LinkedTeamTheme,
  key: string,
  member: LinkedMember,
  label: string,
  mode: LongDisplayMode,
  left: number,
  width: number,
  inline: boolean,
) {
  const groups = (member.soulNames ?? label).split(/\s*(?:\r?\n|[+＋])\s*/u);
  const separate = !!member.twoPiece;
  if (separate) groups.push(member.twoPiece);
  if (groups.length !== 2 || groups.some((group) => !group.trim())) return;
  const first = soulAsset(groups[0]);
  const secondAsset = soulAsset(groups[1], true);
  if (!first || !secondAsset) return;
  // Explicit counts take precedence over the order of named sets in a code.
  const firstCount = member.suitCounts?.[first.assetId];
  const secondCount = separate ? 2 : member.suitCounts?.[secondAsset.assetId];
  if (firstCount && firstCount === secondCount) return;
  const reversed = !separate && (firstCount === 2 || secondCount === 4);
  const [front, back] = reversed ? [secondAsset, first] : [first, secondAsset];
  const size = mode === "icons" ? 60 : 46;
  const dx = Math.round(size * (inline ? 0.8 : 0.62));
  const dy = inline ? 0 : Math.round(size * 0.42);
  const images = mode !== "text";
  const captions = mode !== "icons";
  // The text column stays put in picture-and-name mode. Use the small
  // gutter before the icon pair for its extra horizontal extent.
  const insetShift = inline && mode === "both" ? Math.round(size * 0.18) : 0;
  const offset = mode === "both" ? size + dx + 4 - insetShift : 0;
  const textWidth = width - offset;
  const textLeft = left + offset;
  const name = label.replace(/\s*(?:\r?\n|[+＋])\s*/gu, " + ");
  const bonus =
    back.type === "team-code-two-piece-effect"
      ? back.shortName
      : member.twoPiece.replace(/(?:两|二|2\s*)件套?$/u, "");
  const second = separate ? bonus + "2件" : "";
  const sizeA = oneLineSize(name, textWidth, 24, 18);
  const sizeB = oneLineSize(second, textWidth, 21, 17);
  const h1 = optionalHeight(c, key + "sets", name, textWidth, sizeA);
  const h2 = optionalHeight(c, key + "twoPiece", second, textWidth, sizeB);
  const textHeight = h1 + h2;
  return {
    height: Math.max(images ? size + dy : 0, captions ? textHeight : 0),
    draw(center: number) {
      const top = center - (size + dy) / 2;
      c.withVisibility(images, () => {
        c.soul(
          key +
            (separate
              ? "twoPiece_icon_0"
              : reversed
                ? "sets_icon_0"
                : "sets_icon_2"),
          groups[reversed ? 0 : 1],
          [left - insetShift + dx, top + dy, size, size],
          back,
          4,
        );
        c.soul(
          key + (reversed ? "sets_icon_2" : "sets_icon_0"),
          groups[reversed ? 1 : 0],
          [left - insetShift, top, size, size],
          front,
          5,
        );
      });
      const y = center - textHeight / 2;
      c.withVisibility(captions && h1 > 0, () =>
        c.text(
          key + "sets",
          member.name + " · 御魂搭配",
          [textLeft, y, textWidth, h1 || 1],
          name,
          sizeA,
          { weight: 680 },
        ),
      );
      if (separate)
        c.withVisibility(captions && h2 > 0, () => {
          if (mode === "text")
            c.text(
              key + "pairPlus",
              "同时穿戴",
              [left, y + h1 + (h2 - 48) / 2, 38, 48],
              "+",
              23,
              { align: "center", weight: 700 },
            );
          const indent = mode === "text" ? 38 : 0;
          c.text(
            key + "twoPiece",
            member.name + " · 两件套",
            [textLeft + indent, y + h1, textWidth - indent, h2 || 1],
            second,
            sizeB,
            { weight: 575, color: deEmphasis(t) },
          );
        });
    },
  };
}

const noCell = { height: 0, draw() {} };

function requirementsText(member: LinkedMember, separator: string) {
  const lines = (member.buildRequirements ?? member.requirements).split(
    /\r?\n/u,
  );
  const crit: string[] = [];
  const speed: string[] = [];
  const other: string[] = [];
  for (const line of new Set(lines.filter(Boolean))) {
    if (
      /^(?:(?:建议|备选)\s*)?(?:暴击(?!伤害)|满暴|\d+(?:\.\d+)?暴)/u.test(line)
    )
      crit.push(line);
    else if (
      line === member.speed ||
      /^(?:(?:建议|备选)\s*)?(?:速度|总速|速[≥≤<>\d]|快于|慢于)/u.test(line)
    )
      speed.push(line);
    else other.push(line);
  }
  return [...crit, ...speed, ...other].join(separator);
}

export type LegacyBuildRows =
  | "stacked"
  | "centered"
  | "columns"
  | "metric-first"
  | "soul-stack"
  | "soul-groups";

export function guideBuildRows(
  c: Page,
  t: LinkedTeamTheme,
  y: number,
  configs: LinkedGroup[],
  options: AppendixOptions & { legacyBuildRows?: LegacyBuildRows },
): number {
  let sequence = 0;
  const styled = t.pvp && !t.pvp.legacy;
  const heroMode = options.longDisplay?.hero ?? longDisplayDefaults.hero;
  const soulMode = options.longDisplay?.soul ?? longDisplayDefaults.soul;
  const legacy = options.legacyBuildRows === "stacked";
  const previous = legacy || options.legacyBuildRows === "centered";
  const inline = !options.legacyBuildRows;
  const relations = inline || options.legacyBuildRows === "soul-groups";
  const legacySouls = !relations && options.legacyBuildRows !== "soul-stack";
  const metricFirst =
    !legacySouls || options.legacyBuildRows === "metric-first";
  const numbered = options.longDetails?.numbers !== false;
  const showRequirements = options.longDetails?.requirements !== false;
  const showNotes = options.longDetails?.buildNotes !== false;
  const showAnyName =
    heroMode !== "icons" ||
    configs.some((group) =>
      group.members.some((member) => !hasPortrait(member)),
    );
  const showLimits =
    showRequirements &&
    configs.some((group) =>
      group.members.some((m) => (m.buildRequirements ?? m.requirements).trim()),
    );
  const portraitLeft = inset + (numbered ? (previous ? 80 : 74) : pad);
  const right = inset + bodyWidth - pad;
  const avatarSize = previous ? portraitSize : heroMode === "icons" ? 88 : 66;
  const soulSize = previous ? undefined : soulMode === "icons" ? 60 : 46;
  const setsLeft = legacy
    ? inset + 368
    : portraitLeft +
      (heroMode !== "text" ? avatarSize + (previous ? 20 : 10) : 0) +
      (showAnyName ? (previous ? 212 : 174) : 20);
  const limitsLeft = right - (showAnyName ? 190 : 214);
  const fieldsRight = !previous && showLimits ? limitsLeft : right;
  const metricWidth = legacy ? right - (inset + 736) : previous ? 136 : 114;
  const mainSpan = previous
    ? showAnyName
      ? 182
      : 226
    : (showAnyName ? 162 : 188) + (showLimits ? 0 : 60);
  // Keep the pair's outer edges fixed when reconstructing the earlier order.
  const fieldsLeft = fieldsRight - metricWidth - (legacy ? 0 : mainSpan);
  const available = fieldsLeft - setsLeft - 10;
  // Reserve two icons and a slash in icon-only mode. Share the reclaimed
  // space across the following columns without moving the right edge.
  const setsWidth =
    inline && soulMode === "icons" ? Math.min(available, 164) : available;
  const spare = available - setsWidth;
  const metricLeft = metricFirst
    ? fieldsLeft - Math.round(spare * 0.8)
    : fieldsRight - metricWidth;
  const mainLeft = metricFirst
    ? fieldsLeft + metricWidth - Math.round(spare * 0.4)
    : fieldsLeft;
  const mainWidth = legacy
    ? metricWidth
    : mainSpan - 8 + Math.round(spare * 0.4);
  if (t.pvp && inline && configs.some((group) => group.members.length)) {
    // The current inline table has independent metric and requirement columns.
    // Anchor labels to the same column edges, including icon-only mode.
    const columns: [string, string, number, number][] = [
      ["hero", "式神", portraitLeft, setsLeft - portraitLeft],
      ["soul", "御魂", setsLeft, setsWidth],
      ["metric", "指标", metricLeft, metricWidth],
      ["main", "二四六号位", mainLeft, mainWidth],
    ];
    if (showLimits)
      columns.push(["limits", "属性要求", limitsLeft, right - limitsLeft]);
    const h = Math.max(
      ...columns.map(([key]) => c.fitText("buildLabel_" + key, 52, 52)),
    );
    c.box(
      "buildLabelBand",
      "配装表表头",
      [inset, y, bodyWidth, h],
      styled ? "transparent" : t.table,
    );
    for (const [key, label, left, w] of columns)
      c.text(
        "buildLabel_" + key,
        "表头 · " + label,
        [left, y, w, h],
        label,
        22,
        {
          color: styled ? deEmphasis(t) : t.bannerText,
          weight: 720,
          align:
            key === "limits" ? "right" : key === "metric" ? "center" : "left",
        },
      );
    y += h;
  }
  for (const group of configs) {
    c.section(group, "config");
    group.members.forEach((member, index) => {
      const key = "member_" + index + "_";
      const row = sequence++;
      const number = rowIndex(row);
      const hasAvatar = hasPortrait(member);
      const portrait = showIcon(heroMode, hasAvatar);
      const nameVisible = showName(heroMode, hasAvatar);
      const nameLeft =
        portraitLeft + (portrait ? avatarSize + (previous ? 10 : 4) : 0);
      // A narrow picture-and-name cell stacks its two-piece bonus below
      // the set, while icon-only cells usually fit both on the same line.
      const setLabel =
        member.sets || (!legacySouls && !member.soulNames ? "散件" : "");
      const hasPair = !!(setLabel && member.twoPiece);
      const combined = relations
        ? pairedSouls(
            c,
            t,
            key,
            member,
            setLabel,
            soulMode,
            setsLeft,
            setsWidth,
            inline,
          )
        : undefined;
      const singleIcon =
        !previous &&
        hasPair &&
        soulMode === "icons" &&
        !!soulAsset(member.soulNames ?? setLabel, false, legacySouls);
      const pairEffect =
        !legacySouls &&
        hasPair &&
        soulMode === "icons" &&
        soulAsset(member.twoPiece, true)?.type === "team-code-two-piece-effect";
      const stackPair =
        !previous &&
        hasPair &&
        (relations || setsWidth < (pairEffect ? 150 : singleIcon ? 220 : 290));
      let setsSpan = setsWidth;
      if (hasPair && !stackPair)
        setsSpan = singleIcon
          ? 84
          : pairEffect
            ? setsWidth - 68
            : Math.round(setsWidth * 0.55);
      const joinWidth = relations && hasPair && !combined ? 38 : 0;
      const pairLeft =
        setsLeft + (setLabel && !stackPair ? setsSpan + 8 : joinWidth);
      const nameWidth =
        !legacy && !nameVisible ? 214 : setsLeft - nameLeft - 10;
      const nameSize = oneLineSize(member.name, nameWidth, 26, 21);
      const nameHeight = c.fitText(
        key + "name",
        textHeight(member.name, nameWidth, nameSize),
      );
      const statsHeight = optionalHeight(
        c,
        key + "mainStats",
        member.mainStats,
        mainWidth,
        24,
      );
      const sets =
        !combined && setLabel
          ? soulCell(
              c,
              t,
              key + "sets",
              member.name + " · 御魂搭配",
              member.soulNames ?? setLabel,
              setLabel,
              soulMode,
              setsLeft,
              setsSpan,
              false,
              soulSize,
              legacySouls,
              relations,
            )
          : noCell;
      const pair =
        !combined && member.twoPiece
          ? soulCell(
              c,
              t,
              key + "twoPiece",
              member.name + " · 两件套",
              member.twoPiece,
              member.twoPiece,
              soulMode,
              pairLeft,
              setsLeft + setsWidth - pairLeft,
              true,
              soulSize,
              legacySouls,
              relations,
            )
          : noCell;
      const numberHeight = c.fitText(key + "number", 0);
      const requirements = requirementsText(member, previous ? "　·　" : "\n");
      const notes = member.buildNotes ?? "";
      const metricHeight = optionalHeight(
        c,
        key + "metric",
        member.metric,
        metricWidth,
        23,
      );
      const identity = Math.max(
        avatarSize,
        numbered ? numberHeight : 0,
        nameVisible ? nameHeight : 0,
      );
      const soulHeight =
        combined?.height ??
        (stackPair
          ? sets.height + pair.height
          : Math.max(sets.height, pair.height));
      const {
        height,
        first,
        firstTop,
        center,
        numberBox,
        requirementsRect,
        metricRect,
        notesRect,
        requirementsVisible,
        notesVisible,
      } = previous ? previousRow() : columnRow();

      function columnRow() {
        const limitsWidth = right - limitsLeft;
        const requirementsHeight = optionalHeight(
          c,
          key + "requirements",
          requirements,
          limitsWidth,
          22,
        );
        const requirementsVisible = showRequirements && requirementsHeight > 0;
        const notesHeight = optionalHeight(
          c,
          key + "notes",
          notes,
          right - portraitLeft,
          22,
        );
        const notesVisible = showNotes && notesHeight > 0;
        const first = Math.max(
          identity,
          soulHeight,
          statsHeight,
          metricHeight,
          requirementsVisible ? requirementsHeight : 0,
        );
        const firstTop = y + 12;
        const center = firstTop + first / 2;
        const notesTop = firstTop + first + 4;
        return {
          first,
          firstTop,
          center,
          numberBox: Math.max(54, numberHeight),
          height: first + 24 + (notesVisible ? notesHeight + 4 : 0),
          requirementsVisible,
          notesVisible,
          requirementsRect: [
            limitsLeft,
            center - requirementsHeight / 2,
            limitsWidth,
            requirementsHeight || 1,
          ] as Rect,
          metricRect: [
            metricLeft,
            center - metricHeight / 2,
            metricWidth,
            metricHeight || 1,
          ] as Rect,
          notesRect: [
            portraitLeft,
            notesTop,
            right - portraitLeft,
            notesHeight || 1,
          ] as Rect,
        };
      }

      // Reproduce only the old geometry for the merge baseline. Stable layer
      // keys let authored text and independent offsets survive a layout change.
      function previousRow() {
        const detailLeft = legacy ? portraitLeft : setsLeft;
        const detailWidth = right - detailLeft;
        // Give short annotations a common baseline, retaining separate colours
        // and editable layers. Longer notes get the full width below the limits.
        const limitSpan = Array.from(requirements).length * 22 + 32;
        const combined =
          !legacy &&
          showNotes &&
          showRequirements &&
          !!notes &&
          !!requirements &&
          !notes.includes("\n") &&
          oneLineSize(notes, detailWidth - limitSpan - 4, 20, 0) === 20;
        const requirementsWidth =
          legacy && member.metric
            ? mainLeft - detailLeft - 10
            : combined
              ? limitSpan
              : detailWidth;
        const requirementsHeight = optionalHeight(
          c,
          key + "requirements",
          requirements,
          requirementsWidth,
          22,
        );
        const requirementsVisible = showRequirements && requirementsHeight > 0;
        const inlineNote = combined && requirementsVisible;
        const notesLeft = detailLeft + (inlineNote ? requirementsWidth + 4 : 0);
        const notesHeight = optionalHeight(
          c,
          key + "notes",
          notes,
          right - notesLeft,
          20,
        );
        const notesVisible = showNotes && notesHeight > 0;
        const first = Math.max(
          legacy ? identity : 0,
          statsHeight,
          sets.height,
          pair.height,
          legacy ? 0 : metricHeight,
        );
        const second = Math.max(
          requirementsVisible ? requirementsHeight : 0,
          legacy ? metricHeight : 0,
          inlineNote && notesVisible ? notesHeight : 0,
        );
        const extraNotes =
          notesVisible && !inlineNote ? notesHeight + (legacy ? 1 : 0) : 0;
        const gap = second && legacy ? 3 : 0;
        const content = first + gap + second + extraNotes;
        const height = Math.max(identity, content) + 16;
        const firstTop = y + (height - content) / 2;
        const center = legacy ? firstTop + first / 2 : y + height / 2;
        const secondTop = firstTop + first + gap;
        const notesTop = inlineNote
          ? secondTop + (second - notesHeight) / 2
          : secondTop + second + (legacy && notesVisible ? 1 : 0);

        return {
          height,
          first,
          firstTop,
          center,
          numberBox: legacy ? first : Math.max(54, numberHeight),
          requirementsVisible,
          notesVisible,
          requirementsRect: [
            detailLeft,
            legacy ? secondTop : secondTop + (second - requirementsHeight) / 2,
            requirementsWidth,
            requirementsHeight || 1,
          ] as Rect,
          metricRect: [
            metricLeft,
            legacy ? secondTop : firstTop + (first - metricHeight) / 2,
            metricWidth,
            metricHeight || 1,
          ] as Rect,
          notesRect: [
            notesLeft,
            notesTop,
            right - notesLeft,
            notesHeight || 1,
          ] as Rect,
        };
      }
      c.box(
        key + "paper",
        "配装行底色",
        [inset, y, bodyWidth, height],
        styled
          ? buildRowWash(
              t.accent,
              row,
              !previous && showLimits ? limitsLeft - inset : undefined,
              center - y - 18,
            )
          : t.pvp && sequence % 2 === 0
            ? t.tint
            : t.surface,
      );
      c.box(
        key + "rule",
        "配装行底线",
        [inset, y + height - 1, bodyWidth, 1],
        t.pvp ? "transparent" : t.line,
        {},
        -7,
      );
      c.withVisibility(numbered, () =>
        c.text(
          key + "number",
          "配装序号",
          [inset + 2, center - numberBox / 2, previous ? 76 : 70, numberBox],
          number,
          21,
          {
            align: "center",
            color: t.accent,
            weight: 720,
          },
        ),
      );
      c.withVisibility(portrait, () =>
        c.portrait(key + "portrait", member, [
          portraitLeft,
          center - avatarSize / 2,
          avatarSize,
          avatarSize,
        ]),
      );
      c.withVisibility(nameVisible, () =>
        c.text(
          key + "name",
          member.name + " · 式神",
          [nameLeft, center - nameHeight / 2, nameWidth, nameHeight],
          member.name,
          nameSize,
          {
            font: t.font,
            weight: 750,
          },
        ),
      );
      if (combined) combined.draw(center);
      else if (stackPair) {
        const top = center - soulHeight / 2;
        sets.draw(top, sets.height);
        if (joinWidth && pair.height)
          c.text(
            key + "pairPlus",
            "同时穿戴",
            [
              setsLeft,
              top + sets.height + (pair.height - 48) / 2,
              joinWidth,
              48,
            ],
            "+",
            23,
            { align: "center", weight: 700 },
          );
        pair.draw(top + sets.height, pair.height);
      } else {
        sets.draw(firstTop, first);
        pair.draw(firstTop, first);
      }
      c.withVisibility(statsHeight > 0, () =>
        c.text(
          key + "mainStats",
          member.name + " · 二四六号位",
          [
            mainLeft,
            firstTop + (first - statsHeight) / 2,
            mainWidth,
            statsHeight || 1,
          ],
          member.mainStats,
          24,
          {
            weight: 620,
          },
        ),
      );
      c.withVisibility(requirementsVisible, () =>
        c.text(
          key + "requirements",
          member.name + " · 属性要求",
          requirementsRect,
          requirements,
          22,
          {
            align: previous ? "left" : "right",
            color: t.accent,
            weight: 645,
          },
        ),
      );
      c.withVisibility(metricHeight > 0, () =>
        c.text(
          key + "metric",
          member.name + " · 指标",
          metricRect,
          member.metric,
          23,
          {
            align: previous ? "left" : "center",
            color: styled ? deEmphasis(t) : t.accent,
            weight: styled ? 530 : 690,
          },
        ),
      );
      c.withVisibility(notesVisible, () =>
        c.text(
          key + "notes",
          member.name + " · 配装备注",
          notesRect,
          notes,
          previous ? 20 : 22,
          {
            color: deEmphasis(t),
          },
        ),
      );
      y += height;
    });
  }
  return sequence ? y + 28 : y;
}

type MasterRow = {
  member: LinkedMember;
  explicit?: LinkedGroup;
  picks: Map<string, { skill: InlineSkill; levels: Set<number> }>;
  indexes: Set<string>;
  uses: Set<string>;
};

const masters = (group: LinkedGroup) => [
  ...group.members.filter((member) => member.asset.library === "onmyoji"),
  ...(group.alternatives?.["0"] ?? []),
];

export function guideHasMasterRows(
  groups: LinkedGroup[],
  explicit: LinkedGroup[],
) {
  return (
    groups.some((group) =>
      masters(group).some((member) => inlineSkills(member).length),
    ) || explicit.some((group) => group.members.length > 0)
  );
}

function masterRows(
  groups: LinkedGroup[],
  explicit: LinkedGroup[],
  lineupLabels: ReadonlyMap<LinkedGroup, string>,
) {
  const rows = new Map<string, MasterRow>();
  function add(member: LinkedMember, group?: LinkedGroup, index?: string) {
    const available = inlineSkills(member);
    if (!available.length && !group) return;
    const key = JSON.stringify([
      member.asset.assetId || member.name.normalize("NFKC"),
      [...new Set(available.map(({ key }) => key))].sort(),
    ]);
    const row: MasterRow = rows.get(key) ?? {
      member,
      picks: new Map(),
      indexes: new Set(),
      uses: new Set(),
    };
    if (index) row.indexes.add(index);
    if (group) {
      row.explicit ??= group;
      if (group.scene) row.uses.add(group.scene);
    }
    for (const skill of available) {
      const pick = row.picks.get(skill.key) ?? {
        skill,
        levels: new Set<number>(),
      };
      if (!pick.skill.icon && skill.icon) pick.skill = skill;
      if (skill.level) pick.levels.add(skill.level);
      row.picks.set(skill.key, pick);
    }
    rows.set(key, row);
  }
  groups.forEach((group, index) => {
    for (const member of masters(group))
      add(member, undefined, lineupLabels.get(group) ?? rowIndex(index));
  });
  for (const group of explicit) {
    const [member] = group.members;
    if (member) add(member, group);
  }
  return rows.values();
}

export function guideMasterRows(
  c: Page,
  t: LinkedTeamTheme,
  y: number,
  groups: LinkedGroup[],
  explicit: LinkedGroup[],
  lineupLabels: ReadonlyMap<LinkedGroup, string>,
  options: AppendixOptions,
): number {
  const masterMode = options.longDisplay?.master ?? longDisplayDefaults.master;
  const skillMode = options.longDisplay?.skill ?? longDisplayDefaults.skill;
  let skillIndex = 0;
  for (const { member, explicit: source, picks, indexes, uses } of masterRows(
    groups,
    explicit,
    lineupLabels,
  )) {
    if (source) c.section(source, "skill");
    else if (groups[0]) c.section(groups[0], "page");
    const key = source
      ? ""
      : "skill_" +
        encodeURIComponent(
          JSON.stringify([member.asset.assetId, member.skills]),
        ) +
        "_";
    const nameVisible = showName(masterMode, hasPortrait(member));
    const portrait = showIcon(masterMode, hasPortrait(member));
    const nameLeft = inset + pad + (portrait ? portraitSize + 10 : 0);
    const skillLeft = inset + 248;
    const nameWidth = skillLeft - nameLeft - 12;
    const nameSize = oneLineSize(member.name, nameWidth, 27, 21);
    const nameHeight = c.fitText(
      key + "name",
      textHeight(member.name, nameWidth, nameSize),
    );
    const skillWidth = inset + bodyWidth - pad - skillLeft;
    const rows: {
      items: {
        skill: InlineSkill;
        field: string;
        left: number;
        width: number;
        font: number;
        height: number;
        showIcon: boolean;
        showName: boolean;
      }[];
      height: number;
    }[] = [];
    let used = 0;
    let band = { items: [] as (typeof rows)[number]["items"], height: 0 };
    [...picks.values()].forEach(({ skill }, index) => {
      const logo = showIcon(skillMode, !!skill.icon);
      const words = showName(skillMode, !!skill.icon);
      const offset = logo ? skillSize + (words ? 3 : 0) : 0;
      const width = Math.min(
        skillWidth - offset,
        Math.max(170, 22 * Array.from(skill.name).length + 40),
      );
      const itemWidth = offset + (words ? width : 0);
      if (used && used + itemWidth > skillWidth) {
        rows.push(band);
        band = { items: [], height: 0 };
        used = 0;
      }
      const field = key + (index ? "detail_" + index : "detail");
      const font = oneLineSize(skill.name, width, 22, 19);
      const height = optionalHeight(c, field, skill.name, width, font);
      band.items.push({
        skill,
        field,
        left: skillLeft + used,
        width,
        font,
        height,
        showIcon: logo,
        showName: words,
      });
      band.height = Math.max(
        band.height,
        logo ? skillSize : 0,
        words ? height : 0,
      );
      used += itemWidth + 16;
    });
    if (band.items.length) rows.push(band);
    const gap = 5;
    const abilities =
      rows.reduce((sum, row) => sum + row.height, 0) +
      Math.max(0, rows.filter(({ height }) => height > 0).length - 1) * gap;
    const first = Math.max(
      portrait ? portraitSize : 0,
      nameVisible ? nameHeight : 0,
      abilities,
    );
    const levelText = [...picks.values()]
      .flatMap(({ skill, levels }) =>
        levels.size
          ? [
              skill.name +
                " " +
                [...levels]
                  .sort((a, b) => a - b)
                  .map((value) => `Lv${value}`)
                  .join("/"),
            ]
          : [],
      )
      .join("　·　");
    const caption = indexes.size ? "阵容 " + [...indexes].join("、") : "";
    const scenes = [...uses].join("\n");
    const details = [
      {
        field: key + "levels",
        label: "技能等级",
        value: levelText,
        show: options.longDetails?.skillLevels === true,
      },
      {
        field: key + "teams",
        label: "适用阵容",
        value: caption,
        show: options.longDetails?.skillUse !== false,
      },
      {
        field: key + "scene",
        label: "适用场景",
        value: scenes,
        show: options.longDetails?.skillUse !== false,
      },
    ].map((detail) => ({
      ...detail,
      height: optionalHeight(c, detail.field, detail.value, skillWidth, 20),
    }));
    const top = y + 9;
    c.withVisibility(portrait, () =>
      c.portrait(key + "portrait", member, [
        inset + pad,
        top + (first - portraitSize) / 2,
        portraitSize,
        portraitSize,
      ]),
    );
    c.withVisibility(nameVisible, () =>
      c.text(
        key + "name",
        "阴阳师",
        [nameLeft, top + (first - nameHeight) / 2, nameWidth, nameHeight],
        member.name,
        nameSize,
        { font: t.font, weight: 750 },
      ),
    );
    let lineTop = top + (first - abilities) / 2;
    for (const row of rows) {
      for (const item of row.items) {
        const { skill, field, left, width, font, height } = item;
        const textLeft = left + (item.showIcon ? skillSize + 3 : 0);
        c.withVisibility(item.showIcon, () => {
          if (skill.icon)
            icon(
              c,
              field + "_icon",
              skill.name,
              [
                left,
                lineTop + (row.height - skillSize) / 2,
                skillSize,
                skillSize,
              ],
              skill.icon,
            );
        });
        c.withVisibility(item.showName && height > 0, () =>
          c.text(
            field,
            "阴阳师技能",
            [textLeft, lineTop + (row.height - height) / 2, width, height || 1],
            skill.name,
            font,
            { weight: 630 },
          ),
        );
      }
      if (row.height) lineTop += row.height + gap;
    }
    let bottom = top + first;
    for (const { field, label, value, show, height } of details) {
      if (!value) continue;
      c.withVisibility(show && height > 0, () =>
        c.text(
          field,
          label,
          [skillLeft, bottom, skillWidth, height || 1],
          value,
          20,
          {
            color:
              field.endsWith("_levels") || field === "levels"
                ? t.accent
                : deEmphasis(t),
          },
        ),
      );
      if (show) bottom += height;
    }
    if (t.pvp?.studio) {
      c.box(
        key + "skillWash",
        "技能底色",
        [inset, y, bodyWidth, bottom + 10 - y],
        `linear-gradient(90deg,${t.accent}0d 232px,${skillIndex % 2 ? t.accent + "0d" : "transparent"} 232px,transparent 88%)`,
        {},
        -16,
      );
      skillIndex++;
    }
    y = bottom + 10;
    c.box(
      key + "rule",
      "技能分隔线",
      [inset, y - 1, bodyWidth, 1],
      t.pvp?.studio ? "transparent" : t.pvp ? t.tint : t.line,
    );
  }
  return y + 28;
}
