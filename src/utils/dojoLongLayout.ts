import { kai, serif } from "@/configs/originals/card";
import type { GraphDocument } from "@/ts/schema";
import type { DojoProject, LongSection } from "@/types/dojo";
import { buildNumbers, createGuideStrip, matchupStrip } from "./matchupStrip";
import {
  type LegacyBuildRows,
  guideBuildRows,
  guideHasMasterRows,
  guideMasterRows,
} from "./guideAppendixRows";
import { guideEscape } from "./guidePhrases";
import { linkedTeamTheme, type LinkedTeamTheme } from "./linkedTeamArt";
import {
  bodyWidth as width,
  inset as x,
  pageWidth,
  linkedPage,
  memberStrip,
  oneLineSize,
  textHeight,
  guideSkillRows,
  unresolvedRows,
  type LinkedPageOptions,
  type Page,
} from "./linkedTeamLayout";
import type { LinkedGroup, LinkedMember, LinkedResult } from "./linkedTeams";
import { cleanTeamText } from "./teamCodeProjection";

type LongPageOptions = LinkedPageOptions & {
  longEdition?: DojoProject["longEdition"];
  longDisplay?: DojoProject["longDisplay"];
  legacyGroupedConfigs?: boolean;
  legacyLongLayout?: boolean;
  legacyBuildRows?: LegacyBuildRows;
  /** Retain editable layers across visibility changes in workspace drawings. */
  keepLineupLayers?: boolean;
  showCodes?: boolean;
  longSections?: DojoProject["longSections"];
  longDetails?: DojoProject["longDetails"];
  prefaceHeight?: number;
  longTextHeights?: DojoProject["longTextHeights"];
  prefaceText?: string;
};

const indexText = (i: number) => String(i + 1).padStart(2, "0");
const gold = (t: LinkedTeamTheme) =>
  t.ink.startsWith("#f") ? "#d8b781" : "#a9763d";

// Only geometric decorations live in SVG. All copy, portraits and QR codes
// remain individual Flow elements with the same field IDs as the paged layout.
function coverArt(
  c: Page,
  t: LinkedTeamTheme,
  height: number,
  compact: boolean,
  article = false,
) {
  const art = c.node(
    "imageNode",
    "illustration",
    t.artName,
    [0, 0, pageWidth, height],
    -60,
  );
  art.properties.image = { url: t.art, fit: "cover", effect: "still" };
  if (!article)
    c.box(
      "bannerHorizontalFade",
      "卷首淡彩",
      [0, 0, pageWidth, height],
      compact && "titleFade" in t
        ? t.titleFade
        : `linear-gradient(90deg,${t.paper}80 0%,${t.paper}32 45%,${t.paper}00 78%)`,
      {},
      -50,
    );
  const fade = article ? Math.round(height / 4) : 134;
  c.box(
    "bannerVerticalFade",
    "卷首淡边",
    [0, height - fade, pageWidth, fade],
    `linear-gradient(180deg,${t.paper}00,${t.paper})`,
    {},
    -49,
  );
  return article ? height : height - 14;
}

function description(
  c: Page,
  t: LinkedTeamTheme,
  top: number,
  title: string,
  size: number,
  h: number,
  counts: string,
  countsHeight: number,
  compact: boolean,
  details: DojoProject["longDetails"],
) {
  const showTitle = details?.title !== false;
  const showCounts = details?.counts !== false;
  const foil = gold(t);
  const ribs = Array.from({ length: 11 }, (_, i) => {
    const angle = (i - 5) * 0.213;
    return `M41 54 L${41 + Math.sin(angle) * 42} ${54 - Math.cos(angle) * 42}`;
  }).join("");
  c.withVisibility(showTitle, () => {
    c.ornament(
      "fan",
      "卷首折扇",
      [x + 6, top, 440, 72],
      `<path d="M2 31 Q41 -12 80 31 L55 51 Q41 41 27 51Z" fill="${t.accent}" opacity=".92"/>
    <path d="M5 31Q41 -7 77 31M13 38Q41 9 69 38" stroke="${foil}" stroke-width="1.5" fill="none"/>
    <path d="${ribs}" fill="none" stroke="${foil}" stroke-width="1.3"/>
    <circle cx="41" cy="54" r="3" fill="${t.accent}"/>
    <path d="M96 32H314 M96 37H270" stroke="${foil}" opacity=".8"/>
    <path d="M90 34l5 -5 5 5 -5 5z M317 32l4 -4 4 4 -4 4z" fill="${foil}"/>`,
    );
    c.text("heading", "攻略标题", [x, top + 58, 680, h], title, size, {
      font: kai,
      weight: 800,
    });
  });
  const countsTop = showTitle ? top + 64 + h : top;
  c.withVisibility(showCounts, () =>
    c.text(
      "counts",
      "阵容与配装数量",
      [x + 4, countsTop, 630, countsHeight],
      counts,
      compact ? oneLineSize(counts, 630, 27, 20) : 27,
      { color: t.accent, font: t.font, weight: 720 },
    ),
  );
  if (showCounts && counts) return countsTop + countsHeight + 16;
  return showTitle ? top + 74 + h : 0;
}

function authorBlock(
  c: Page,
  t: LinkedTeamTheme,
  top: number,
  options: LongPageOptions,
) {
  const details = options.longDetails;
  const avatar = details?.authorAvatar !== false;
  const name = details?.authorName !== false;
  const bio = details?.authorBio !== false;
  const size = 112;
  const nameHeight = options.longTextHeights?.authorName ?? 60;
  const bioHeight = options.longTextHeights?.authorBio ?? 50;
  const copyHeight = (name ? nameHeight : 0) + (bio ? bioHeight : 0);
  const height = Math.max(avatar ? size : 0, copyHeight);
  const indent = avatar ? size + 18 : 0;
  const copyTop = top + 12 + Math.floor((height - copyHeight) / 2);
  c.withVisibility(avatar, () => {
    const image = c.node(
      "imageNode",
      "authorAvatar",
      "作者头像",
      [x, top + 12 + Math.floor((height - size) / 2), size, size],
      5,
      { radius: size / 2 },
    );
    // A small theme-coloured landscape avoids copying the whole cover image.
    const landscape = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 112 112" width="112" height="112">
      <rect width="112" height="112" fill="${t.tint}"/>
      <circle cx="71" cy="35" r="17" fill="${t.accent}"/>
      <path fill="${t.line}" d="M0 72 27 36 65 78 87 57 112 84V112H0Z"/>
      <path fill="${t.banner}" d="M0 90 40 58 55 70 94 42 112 63V112H0Z"/>
      <path fill="none" stroke="${t.bannerText}" stroke-width="2" d="M18 89Q47 82 94 83M34 94H67" opacity=".7"/>
    </svg>`;
    image.properties.image = {
      // LogicFlow embeds this URL inside another SVG data URL during PNG
      // export. Percent-escaped markup would be decoded as part of that SVG.
      url: "data:image/svg+xml;base64," + btoa(landscape),
      fit: "cover",
      effect: "still",
    };
  });
  c.withVisibility(name, () =>
    c.text(
      "authorName",
      "作者名字",
      [x + indent, copyTop, width - indent, nameHeight],
      "作者名字",
      32,
      { font: t.font, weight: 750, color: t.accent },
    ),
  );
  c.withVisibility(bio, () =>
    c.text(
      "authorBio",
      "作者简介",
      [
        x + indent,
        copyTop + (name ? nameHeight : 0),
        width - indent,
        bioHeight,
      ],
      "作者简介",
      24,
      { weight: 500 },
    ),
  );
  return height ? top + height + 42 : top;
}

function chapter(
  c: Page,
  t: LinkedTeamTheme,
  top: number,
  key: string,
  title: string,
  measuredHeight = 0,
  enabled = true,
) {
  const height = Math.max(84, measuredHeight);
  const side = Math.floor((width - 280) / 2);
  const ornament = `<path d="M0 30H${side - 25}M124 35H${side - 44}" stroke="${gold(t)}" opacity=".8" fill="none"/>
    <path d="M${side - 22} 30l9 -9 9 9 -9 9zM${side - 48} 30l4 -4 4 4 -4 4z" fill="${t.accent}"/>
    <path d="M${side - 94} 30q30 -24 60 0q-19 -9 -41 0" fill="${gold(t)}" opacity=".65"/>`;
  c.withVisibility(enabled, () => {
    c.ornament(
      key + "Decor",
      title + "花线",
      [x, top + (height - 60) / 2, width, 60],
      ornament +
        `<g transform="translate(${width} 0) scale(-1 1)">${ornament}</g>`,
    );
    c.text(key, title + "标题", [x + side, top, 280, height], title, 46, {
      font: t.font,
      align: "center",
      weight: 800,
      color: t.accent,
    });
  });
  return enabled ? top + height + 27 : top;
}

function introduction(
  c: Page,
  t: LinkedTeamTheme,
  top: number,
  note: string,
  legacy = false,
  minHeight = 0,
) {
  const h = Math.max(textHeight(note, width - 68, 27), minHeight);
  const boxHeight = h + 47;
  c.box(
    legacy ? "noticePaper" : "prefacePaper",
    "前言底笺",
    [x, top + 23, width, boxHeight],
    t.surface,
    { stroke: t.line, strokeWidth: 1.5 },
  );
  const corner = '<path d="M0 23h12V12h11M6 18V6h12M12 0v6M0 12h6"/>';
  c.ornament(
    legacy ? "corners" : "prefaceCorners",
    "前言回纹角",
    [x, top + 23, width, boxHeight],
    `<g stroke="${gold(t)}" fill="none" stroke-width="1.5">${corner}
     <g transform="translate(${width} 0) scale(-1 1)">${corner}</g>
     <g transform="translate(0 ${boxHeight}) scale(1 -1)">${corner}</g>
     <g transform="translate(${width} ${boxHeight}) scale(-1 -1)">${corner}</g></g>`,
  );
  c.box(
    legacy ? "noticeSeal" : "prefaceSeal",
    "前言题签",
    [x + 34, top, 118, 48],
    t.banner,
    { radius: 2 },
    -3,
  );
  c.text(
    legacy ? "noticeHeading" : "prefaceHeading",
    "前言标题",
    [x + 34, top - 4, 118, 56],
    "前 言",
    26,
    { font: t.font, weight: 750, color: t.bannerText, align: "center" },
  );
  c.text(
    legacy ? "noticeText" : "prefaceText",
    legacy ? "注意事项" : "前言正文",
    [x + 34, top + 50, width - 68, h],
    note,
    27,
    { weight: 550, allowEmpty: !legacy },
  );
  return top + boxHeight + 60;
}

function battleHeading(
  c: Page,
  t: LinkedTeamTheme,
  top: number,
  title: string,
  index: number,
  key = "heading",
) {
  const labelSize = oneLineSize(title, width - 110, 40, 31);
  const titleHeight = c.fitText(
    key,
    Math.max(76, textHeight(title, width - 110, labelSize)),
    76,
  );
  const numberHeight = c.fitText("number", 76, 76);
  c.ornament(
    "crest",
    "阵容序号纹章",
    [x + 4, top + 3, 70, 70],
    `<path d="M35 0L46 9L60 10L61 24L70 35L61 46L60 60L46 61L35 70L24 61L10 60L9 46L0 35L9 24L10 10L24 9Z" fill="${t.banner}"/>
     <circle cx="35" cy="35" r="27" fill="none" stroke="${gold(t)}" stroke-width="1.8"/>`,
  );
  c.text(
    "number",
    "阵容序号",
    [x, top, 78, numberHeight],
    indexText(index),
    28,
    {
      font: serif,
      align: "center",
      weight: 780,
      color: t.bannerText,
    },
  );
  c.text(
    key,
    "阵容名称",
    [x + 90, top, width - 110, titleHeight],
    title,
    labelSize,
    { font: t.font, weight: 780 },
  );
  return top + Math.max(titleHeight, numberHeight);
}

function battleNotes(
  c: Page,
  t: LinkedTeamTheme,
  y: number,
  speed: string,
  scene: string,
  operation: string,
  compact = false,
  showTactics = true,
  showSpeed = true,
  article = false,
) {
  for (const [key, label, value] of [
    ["speed", "配速", speed],
    ["scene", "适用", scene],
    ["operation", compact ? "打法" : "操作", operation],
  ]) {
    if (!value.trim()) continue;
    if (article && key === "operation") {
      const h = c.fitText(key, textHeight(value, width - 48, 28), 0);
      const show = showTactics && h > 0;
      c.withVisibility(show, () => {
        c.box(
          "operationPaper",
          "打法底笺",
          [x, y + 10, width, h + 24],
          t.surface,
          { stroke: t.line, strokeWidth: 1.5 },
        );
        c.text(key, "打法", [x + 24, y + 22, width - 48, h || 1], value, 28, {
          weight: 520,
        });
      });
      if (show) y += h + 40;
      continue;
    }
    const w = width - 134;
    const rich = key === "speed";
    // Size short chains to one line without shrinking multi-line notes.
    const size = rich
      ? oneLineSize(value, w, 26, compact ? 21 : 23)
      : compact
        ? 29
        : 26;
    const measuredHeight = c.fitText(key, textHeight(value, w, size), 0);
    const show =
      measuredHeight > 0 &&
      (key !== "operation" || showTactics) &&
      (key !== "speed" || showSpeed);
    const h = Math.max(51, measuredHeight);
    const labelHeight = c.fitText(key + "_label", 51, 51);
    const rowHeight = Math.max(h, labelHeight);
    const content = rich
      ? `<p>${guideEscape(value)
          .replace(
            /\d+(?:\.\d+)?/g,
            (num) => `<strong style="color:${t.accent}">${num}</strong>`,
          )
          .replace(/\r?\n/g, "<br>")}</p>`
      : value;
    c.withVisibility(show, () => {
      if (rich)
        c.box("speedPaper", "配速底笺", [x, y, width, rowHeight + 10], t.tint, {
          radius: 5,
        });
      c.text(
        key + "_label",
        label + "标签",
        [x + 13, y + 5, 91, labelHeight],
        label,
        25,
        {
          color: t.accent,
          weight: 760,
          align: "center",
        },
      );
      c.box(key + "_bar", label + "分隔线", [x + 107, y + 19, 2, 24], t.line);
      c.text(key, label, [x + 121, y + 5, w, h], content, size, {
        rich,
        weight: 560,
      });
    });
    if (show) y += rowHeight + (compact ? 13 : 21);
  }
  return y;
}

function matchupBlocks(battles: LinkedGroup[]) {
  const blocks: LinkedGroup[][] = [];
  for (const group of battles) {
    const last = blocks[blocks.length - 1];
    if (group.matchupId && last?.[0].matchupId === group.matchupId)
      last.push(group);
    else blocks.push([group]);
  }
  return blocks;
}

function matchup(
  c: Page,
  t: LinkedTeamTheme,
  top: number,
  rows: LinkedGroup[],
  index: number,
  options: LongPageOptions,
  numberOf: ReturnType<typeof buildNumbers>,
  separator: boolean,
  strip?: ReturnType<typeof createGuideStrip>,
) {
  const first = rows[0];
  c.section(first, "battle");
  const sharedScene =
    first.scene &&
    rows.every((row) => row.scene === first.scene) &&
    (rows.length > 1 || first.partId || strip)
      ? first.scene
      : "";
  const heading =
    sharedScene || (rows.length > 1 ? "对局 " + (index + 1) : first.title);
  let y =
    battleHeading(
      c,
      t,
      top,
      heading,
      index,
      sharedScene ? "scene" : rows.length > 1 ? "matchup" : "heading",
    ) + 14;
  // A text matchup stores its notes on its first row. Keep per-team tactics
  // beside the correct team when imported codes supply different instructions.
  const commonNote = rows.every(
    (row) => !row.operation || row.operation === first.operation,
  )
    ? first.operation
    : "";
  for (const [i, row] of rows.entries()) {
    c.section(row, "battle");
    if (i) y += 12;
    const showLabel = strip
      ? row.title &&
        row.title !== heading &&
        !/^我方翻牌\s*\d+$/.test(row.title)
      : rows.length > 1 || (sharedScene && row.title !== heading);
    if (showLabel) {
      const label = row.title.replace(/^(?:我方翻牌\s*)?(\d+)$/, "方案 $1");
      const h = c.fitText("heading", textHeight(label, width - 28, 30));
      c.box("labelBar", "方案标记", [x + 6, y + 12, 5, 30], t.accent);
      c.text("heading", "阵容名称", [x + 22, y, width - 28, h], label, 30, {
        color: t.accent,
        weight: 720,
      });
      y += h + 10;
    }
    y = strip
      ? strip(c, t, y, row)
      : matchupStrip(
          c,
          t,
          y,
          row,
          options.showNames !== false,
          numberOf,
          options.keepLineupLayers,
        );
    y = battleNotes(
      c,
      t,
      y,
      options.showSpeed === false && !options.keepLineupLayers ? "" : row.speed,
      sharedScene ? "" : row.scene,
      commonNote ? "" : row.operation,
      true,
      options.longDetails?.tactics,
      options.showSpeed,
      !!strip,
    );
  }
  if (commonNote) {
    c.section(first, "battle");
    y = battleNotes(
      c,
      t,
      y,
      "",
      "",
      commonNote,
      true,
      options.longDetails?.tactics,
      true,
      !!strip,
    );
  }
  if (separator && !strip)
    c.box("headingRule", "对局分隔线", [x, y + 15, width, 1], t.line);
  return y + (strip && separator ? 66 : 48);
}

function battle(
  c: Page,
  t: LinkedTeamTheme,
  top: number,
  group: LinkedGroup,
  index: number,
  options: LongPageOptions,
  separator: boolean,
  previous?: LinkedGroup,
) {
  c.section(group, "battle");
  const headingBottom = battleHeading(c, t, top, group.title, index);
  let y = memberStrip(
    c,
    headingBottom + 27,
    group,
    t,
    options.showNames !== false,
    true,
    options.showSpeed !== false,
  );
  const sameMatchup =
    !!group.matchupId && group.matchupId === previous?.matchupId;
  y = battleNotes(
    c,
    t,
    y,
    options.showSpeed === false ? "" : group.speed,
    sameMatchup && group.scene === previous?.scene ? "" : group.scene,
    sameMatchup && group.operation === previous?.operation
      ? ""
      : group.operation,
    false,
    options.longDetails?.tactics,
  );
  if (separator)
    c.box("headingRule", "阵容分隔线", [x, y + 17, width, 1], t.line);
  return y + 51;
}

const loadoutKeys = ["name", "sets", "mainStats", "metric"];

type LoadoutVisibility = {
  showNames: boolean;
  keepNames: boolean;
  showRequirements: boolean;
};

function loadoutColumns(showNames: boolean, numbered: boolean) {
  return {
    showNames,
    numbered,
    labels: [showNames ? "式神" : "", "御魂搭配", "二四六号位", "指标"],
    col: numbered
      ? showNames
        ? [0, 302, 533, 789, width]
        : [0, 148, 400, 737, width]
      : showNames
        ? [0, 256, 498, 777, width]
        : [0, 111, 382, 737, width],
  };
}

function loadoutHeader(
  c: Page,
  t: LinkedTeamTheme,
  y: number,
  { labels, col }: ReturnType<typeof loadoutColumns>,
  keepNames: boolean,
) {
  const heights = labels.map((label, i) =>
    label || (i === 0 && keepNames)
      ? c.fitText("tableHeading_" + loadoutKeys[i], 55, 55)
      : 0,
  );
  const h = Math.max(55, ...heights.filter((_, i) => labels[i]));
  c.box("tableHeading", "配装表表头", [x, y, width, h], t.tint);
  labels.forEach((label, i) => {
    const value = label || (i === 0 && keepNames ? "式神" : "");
    c.withVisibility(!!label, () =>
      c.text(
        "tableHeading_" + loadoutKeys[i],
        "表头 · " + value,
        [x + col[i], y, col[i + 1] - col[i], h],
        value,
        23,
        { color: t.accent, weight: 710, align: "center" },
      ),
    );
  });
  return y + h;
}

function groupedLoadoutTitle(
  c: Page,
  t: LinkedTeamTheme,
  y: number,
  group: LinkedGroup,
) {
  const h = c.fitText(
    "heading",
    Math.max(66, textHeight(group.title, width - 50, 32)),
    66,
  );
  c.box("titleBand", "配装题签", [x, y, width, h], t.banner, { radius: 3 });
  c.text("heading", "配装标题", [x + 23, y, width - 50, h], group.title, 32, {
    font: t.font,
    color: t.bannerText,
    weight: 730,
  });
  return y + h;
}

function loadoutRows(
  c: Page,
  t: LinkedTeamTheme,
  y: number,
  group: LinkedGroup,
  {
    labels,
    col,
    showNames: nameColumn,
    numbered,
  }: ReturnType<typeof loadoutColumns>,
  { showNames, keepNames, showRequirements }: LoadoutVisibility,
  start: number,
) {
  group.members.forEach((m, index) => {
    const prefix = "member_" + index + "_";
    const details = [m.requirements, m.skills]
      .flatMap((v) => v.split("\n"))
      .filter(Boolean)
      .join("　·　");
    const noteInset = numbered ? 6 : 18;
    const otherWidth = width - col[1] - 2 * noteInset;
    const detailsHeight = details
      ? c.fitText(
          prefix + "requirements",
          textHeight(details, otherWidth, 23),
          0,
        )
      : 0;
    const extra = showRequirements ? detailsHeight : 0;
    const nameVisible = showNames || m.missingPortrait;
    const values = [
      nameVisible ? m.name : "",
      m.sets || "—",
      m.mainStats || "—",
      m.metric || "—",
    ];
    const size = [23, 25, 25, 24];
    const cells = values.map((value, i) => {
      const offset =
        i === 0 ? (m.missingPortrait ? 4 : 91) + (numbered ? 44 : 0) : 4;
      const w = col[i + 1] - col[i] - offset - 4;
      const font = oneLineSize(
        value,
        w,
        size[i],
        numbered && i === 0 ? 19 : 21,
      );
      const naturalHeight = textHeight(value, w, font);
      const measured =
        value || (i === 0 && keepNames)
          ? c.fitText(prefix + loadoutKeys[i], naturalHeight)
          : naturalHeight;
      return {
        left: x + col[i] + offset,
        w,
        font,
        h: value ? measured : naturalHeight,
      };
    });
    const pair = m.twoPiece.replace(/(?:加成)?两件套(?=\n|$)/g, " 2件");
    const pairHeight = pair
      ? c.fitText(prefix + "twoPiece", textHeight(pair, cells[1].w, 21), 0)
      : 0;
    const main = Math.max(
      ...cells.map((cell, i) => cell.h + (i === 1 ? pairHeight : 0)),
    );
    const numberHeight = numbered ? c.fitText(prefix + "number", 0) : 0;
    const height = Math.max(102, main + extra + 24, numberHeight);
    const lineTop = y + (height - main - extra) / 2;
    c.box(prefix + "paper", "配装行底色", [x, y, width, height], t.surface);
    c.box(
      prefix + "rule",
      "配装行底线",
      [x, y + height - 1, width, 1],
      t.line,
      {},
      -7,
    );
    if (numbered)
      c.text(
        prefix + "number",
        "配装序号",
        [x + 1, y, 56, height],
        indexText(start + index),
        22,
        { align: "center", color: t.accent, weight: 720 },
      );
    c.portrait(prefix + "portrait", m, [
      x + (nameColumn ? 15 : 20) + (numbered ? 44 : 0),
      y + (height - 70) / 2,
      70,
      70,
    ]);
    cells.forEach(({ left, w, font }, i) => {
      const name = i === 0;
      const keptName = name && keepNames;
      c.withVisibility(!name || !!nameVisible, () =>
        c.text(
          prefix + loadoutKeys[i],
          m.name + " · " + (labels[i] || (keptName ? "式神" : "")),
          [
            left,
            name ? y : lineTop,
            w,
            name ? height : main - (i === 1 ? pairHeight : 0),
          ],
          keptName ? m.name : values[i],
          font,
          { align: name ? "left" : "center", weight: i < 2 ? 720 : 565 },
        ),
      );
    });
    c.withVisibility(pairHeight > 0, () =>
      c.text(
        prefix + "twoPiece",
        m.name + " · 两件套",
        [
          cells[1].left,
          lineTop + main - pairHeight,
          cells[1].w,
          pairHeight || 1,
        ],
        pair,
        21,
        { color: t.accent, align: "center" },
      ),
    );
    c.withVisibility(showRequirements && detailsHeight > 0, () =>
      c.text(
        prefix + "requirements",
        m.name + " · 其他要求",
        [
          x + col[1] + noteInset,
          lineTop + main,
          otherWidth,
          detailsHeight || 1,
        ],
        details,
        23,
        { color: t.accent, weight: 640 },
      ),
    );
    y += height;
  });
  return y;
}

function loadouts(
  c: Page,
  t: LinkedTeamTheme,
  y: number,
  groups: LinkedGroup[],
  visibility: LoadoutVisibility,
  grouped: boolean,
  numbered: boolean,
) {
  let start = 0;
  const columns = loadoutColumns(
    visibility.showNames ||
      groups.some((group) =>
        group.members.some((member) => member.missingPortrait),
      ),
    numbered,
  );
  if (!grouped) y = loadoutHeader(c, t, y, columns, visibility.keepNames);
  for (const group of groups) {
    if (!grouped && !group.members.length) continue;
    c.section(group, "config");
    if (grouped) {
      y = groupedLoadoutTitle(c, t, y, group);
      if (!group.members.length) {
        const h = c.fitText("empty", 70, 70);
        c.text(
          "empty",
          "配装表空状态",
          [x, y, width, h],
          "没有已开启配装的式神",
          25,
          { color: t.accent },
        );
        y += h + 30;
        continue;
      }
      y = loadoutHeader(c, t, y, columns, visibility.keepNames);
    }
    y = loadoutRows(c, t, y, group, columns, visibility, start);
    start += group.members.length;
    if (grouped) y += 36;
  }
  return grouped ? y : y + 36;
}

function skills(
  c: Page,
  t: LinkedTeamTheme,
  y: number,
  groups: LinkedGroup[],
  explicit: LinkedGroup[],
  lineupLabels: ReadonlyMap<LinkedGroup, string>,
  showUse: boolean,
  headingHeight?: number,
) {
  const rows = new Map<string, { member: LinkedMember; indexes: string[] }>();
  groups.forEach((group, i) => {
    const primary = group.members.find((m) => m.asset.library === "onmyoji");
    const masters = lineupLabels.size
      ? [primary, ...(group.alternatives?.["0"] ?? [])]
      : [primary];
    for (const member of masters) {
      if (!member?.skills) continue;
      const id = JSON.stringify([member.asset.assetId, member.skills]);
      const row = rows.get(id) ?? { member, indexes: [] };
      const label = lineupLabels.get(group) ?? indexText(i);
      if (!row.indexes.includes(label)) row.indexes.push(label);
      rows.set(id, row);
    }
  });
  if (!rows.size && !explicit.length) return y;
  y = chapter(c, t, y, "skills", "阴阳师技能", headingHeight);
  for (const [id, { member, indexes }] of rows) {
    const key = "skill_" + encodeURIComponent(id);
    const caption = "阵容 " + indexes.join("、");
    const ability = member.skills.replace(/\n/g, "　·　");
    const skillHeight = c.fitText(
      key + "_detail",
      textHeight(ability, 656, 26),
    );
    const captionHeight = c.fitText(
      key + "_teams",
      textHeight(caption, 656, 21),
      0,
    );
    const visibleCaption = showUse && captionHeight > 0;
    const nameHeight = c.fitText(
      key + "_name",
      textHeight(member.name, 193, 28),
    );
    const h = Math.max(
      109,
      skillHeight + (visibleCaption ? captionHeight : 0) + 10,
      nameHeight + 16,
    );
    c.portrait(key + "_portrait", member, [x + 18, y + (h - 78) / 2, 78, 78]);
    c.text(key + "_name", "阴阳师", [x + 112, y, 193, h], member.name, 28, {
      weight: 730,
      font: t.font,
    });
    const skillTop = visibleCaption ? y + 6 : y + (h - skillHeight) / 2;
    c.text(
      key + "_detail",
      "阴阳师技能",
      [x + 310, skillTop, 656, skillHeight],
      ability,
      26,
      { weight: 650 },
    );
    c.withVisibility(visibleCaption, () =>
      c.text(
        key + "_teams",
        "适用阵容",
        [
          x + 310,
          y + skillHeight,
          656,
          Math.max(captionHeight, h - skillHeight),
        ],
        caption,
        21,
        { color: t.accent },
      ),
    );
    c.box(key + "_rule", "技能分隔线", [x, y + h - 1, width, 1], t.line);
    y += h;
  }
  return guideSkillRows(c, y, explicit, t, showUse) + 39;
}

function codeGallery(
  c: Page,
  t: LinkedTeamTheme,
  y: number,
  data: LinkedResult,
  options: LongPageOptions,
  lineupLabels: ReadonlyMap<LinkedGroup, string>,
) {
  if (!options.qrImages?.size) return y;
  const codes = [...data.battles, ...data.configs].flatMap((group, i) => {
    const image = options.qrImages?.get(group);
    if (!image) return [];
    const label =
      i < data.battles.length
        ? (lineupLabels.get(group) ?? indexText(i)) + " · " + group.title
        : group.title;
    return [{ group, label, image, isBattle: i < data.battles.length }];
  });
  if (!codes.length) return y;
  y = chapter(
    c,
    t,
    y,
    "codes",
    "阵容码",
    options.longTextHeights?.codes,
    options.longEdition !== "article" ||
      options.longDetails?.codesTitle !== false,
  );
  const maxModules = Math.max(...codes.map(({ image }) => image.modules ?? 81));
  const columns = Math.min(
    3,
    Math.max(1, Math.floor(width / (maxModules * 3 + 28))),
  );
  const pitch = Math.floor(width / columns);
  // Preserve the order of the guide, keeping configuration codes on their
  // own rows. Balance a trailing set of four into two pairs.
  const rows: (typeof codes)[] = [];
  for (const battle of [true, false]) {
    const section = codes.filter((item) => item.isBattle === battle);
    while (section.length)
      rows.push(
        section.splice(0, columns === 3 && section.length === 4 ? 2 : columns),
      );
  }
  for (const row of rows) {
    const items = row.map(({ group, image, label, isBattle }) => {
      c.section(group, isBattle ? "battle" : "config");
      const grid = image.modules;
      const side = grid
        ? grid *
          Math.min(
            Math.floor((pitch - 28) / grid),
            Math.max(3, Math.round(266 / grid)),
          )
        : 264;
      const font = oneLineSize(label, pitch - 14, 23, 20);
      return {
        side,
        font,
        h: c.fitText("qrCaption", textHeight(label, pitch - 14, font), 0),
      };
    });
    const rowSize = Math.max(...items.map((item) => item.side));
    const labelHeight = Math.max(...items.map((item) => item.h));
    row.forEach(({ group, label, image, isBattle }, j) => {
      c.section(group, isBattle ? "battle" : "config");
      const center = pageWidth / 2 + (j - (row.length - 1) / 2) * pitch;
      const { side, font, h } = items[j];
      if (image.url)
        c.qr(y + (rowSize - side) / 2, image, { center, size: side });
      c.withVisibility(h > 0, () =>
        c.text(
          "qrCaption",
          "阵容码标题",
          [
            center - pitch / 2 + 7,
            y + rowSize + 19,
            pitch - 14,
            labelHeight || 1,
          ],
          label,
          font,
          { weight: 690, align: "center" },
        ),
      );
    });
    y += rowSize + labelHeight + 48;
  }
  return y;
}

export function createDojoLongPage(
  data: LinkedResult,
  options: LongPageOptions,
): GraphDocument[] {
  const first =
    data.battles[0] ??
    data.configs[0] ??
    data.skills?.[0] ??
    data.unresolved?.[0];
  if (!first) return [];
  const t = linkedTeamTheme(options.theme);
  type Section = LongSection | "codes" | "unresolved";
  let activeSection: Section | undefined;
  const shown = (section: Section) => {
    if (section === "codes") return options.showCodes !== false;
    if (section === "unresolved") return true;
    if (section === "footer")
      return (
        options.longEdition === "article" && !!options.longSections?.footer
      );
    return options.longSections?.[section] ?? section !== "preface";
  };
  const c = linkedPage(
    t,
    first,
    (placement) => {
      options.placeNode?.(placement);
      if (!activeSection) return;
      const { node } = placement;
      node.properties.meta = {
        ...node.properties.meta,
        longSection: activeSection,
        visible:
          node.properties.meta?.visible !== false && shown(activeSection),
      };
    },
    options.legacyDetails,
    options.measureTextHeight,
  );
  // Keep disabled elements available to the merge while advancing the paper
  // only for visible sections.
  function draw(section: Section, top: number, layout: () => number) {
    activeSection = section;
    const bottom = layout();
    activeSection = undefined;
    return shown(section) ? bottom : top;
  }
  const grouped = options.legacyGroupedConfigs === true;

  const compact =
    !options.legacyLongLayout && !grouped && !options.legacyDetails;
  const blocks = compact ? matchupBlocks(data.battles) : [];
  // A game code can carry a build on the battle itself, without a config team.
  const configs = compact
    ? data.configs.concat(
        data.battles.flatMap((row) => {
          const members = row.members.filter((m) => m.inlineBuild);
          return members.length ? [{ ...row, members }] : [];
        }),
      )
    : data.configs;
  const configCount = grouped
    ? configs.length
    : configs.reduce((total, group) => total + group.members.length, 0);
  const lineupLabels = new Map<LinkedGroup, string>();
  blocks.forEach((rows, i) =>
    rows.forEach((row, j) => {
      lineupLabels.set(
        row,
        indexText(i) + (rows.length > 1 ? "-" + (j + 1) : ""),
      );
    }),
  );
  const counts = [
    blocks.length > 0 &&
      blocks.length !== data.battles.length &&
      blocks.length + " 个对局",
    data.battles.length && data.battles.length + " 套翻牌",
    configCount && configCount + (grouped ? " 组配装" : " 条配装"),
  ]
    .filter(Boolean)
    .join("　/　");
  const title = cleanTeamText(options.title) || "阵容攻略";
  const article = compact && options.longEdition === "article";
  const heights = options.longTextHeights;
  let y: number;
  if (article) {
    // The illustration never shares space with the title, including after
    // replacing its artwork or editing a multi-line title on the canvas.
    const coverBottom = draw("cover", 0, () =>
      coverArt(c, t, Math.round((pageWidth * 9) / 16), true, true),
    );
    const size = oneLineSize(title, width, 76, 54);
    const h = heights?.heading ?? textHeight(title, width, size);
    const enabled = options.longDetails?.title !== false;
    y =
      draw("description", coverBottom, () => {
        const top = coverBottom ? coverBottom + 6 : 38;
        c.withVisibility(enabled, () =>
          c.text("heading", "攻略标题", [x, top, width, h], title, size, {
            font: t.font,
            weight: 800,
            align: "center",
          }),
        );
        return enabled ? top + h + 32 : coverBottom;
      }) || 32;
  } else {
    const titleSize = oneLineSize(title, 680, 92, 58);
    const baseTitleHeight = textHeight(title, 680, titleSize);
    const titleHeight = heights?.heading ?? baseTitleHeight;
    const countsHeight = Math.max(60, heights?.counts ?? 0);
    // The two text blocks share the illustration. Preserve the original margins,
    // but only reserve additional lines while the corresponding text is visible.
    const visibleTitle =
      shown("description") && options.longDetails?.title !== false;
    const visibleCounts =
      shown("description") && options.longDetails?.counts !== false && !!counts;
    const headerBase = Math.max(380, (visibleTitle ? titleHeight : 0) + 222);
    const coverHeight = headerBase + (visibleCounts ? countsHeight - 60 : 0);
    const coverBottom = draw("cover", 0, () =>
      coverArt(c, t, coverHeight, compact),
    );
    const descriptionTop = coverBottom
      ? Math.floor((headerBase - (visibleTitle ? titleHeight : 0) - 140) / 2)
      : 30;
    const descriptionBottom = draw("description", 0, () =>
      description(
        c,
        t,
        descriptionTop,
        title,
        titleSize,
        titleHeight,
        counts,
        countsHeight,
        compact,
        options.longDetails,
      ),
    );
    y = coverBottom || descriptionBottom || 32;
  }
  if (options.longSections?.author != null)
    y = draw("author", y, () => authorBlock(c, t, y, options));
  const legacyNote = cleanTeamText(options.legacyNote);
  if (legacyNote) y = introduction(c, t, y, legacyNote, true);
  if (options.longSections?.preface != null || options.prefaceText != null)
    y = draw("preface", y, () =>
      introduction(
        c,
        t,
        y,
        options.prefaceText ?? "",
        false,
        options.prefaceHeight,
      ),
    );
  if (data.battles.length) {
    y = draw("lineups", y, () => {
      let bottom = chapter(
        c,
        t,
        y,
        "lineups",
        "翻牌阵容",
        heights?.lineups,
        !article || !!options.longDetails?.lineupTitle,
      );
      if (compact) {
        const numberOf = buildNumbers(configs);
        const strip = article
          ? createGuideStrip(
              data.battles,
              configs,
              !!options.longDetails?.pickNames,
              options.longDetails?.badges !== false,
              !!options.keepLineupLayers,
              !!options.legacyBuildRows &&
                options.legacyBuildRows !== "soul-stack" &&
                options.legacyBuildRows !== "soul-groups",
            )
          : undefined;
        for (const [i, rows] of blocks.entries())
          bottom = matchup(
            c,
            t,
            bottom,
            rows,
            i,
            options,
            numberOf,
            i < blocks.length - 1,
            strip,
          );
      } else {
        for (const [i, group] of data.battles.entries())
          bottom = battle(
            c,
            t,
            bottom,
            group,
            i,
            options,
            i < data.battles.length - 1,
            data.battles[i - 1],
          );
      }
      return bottom;
    });
  }
  c.section(first, "page");
  if (configCount) {
    y = draw("builds", y, () => {
      const top = chapter(
        c,
        t,
        y,
        "builds",
        "御魂配置",
        heights?.builds,
        !article || options.longDetails?.buildsTitle !== false,
      );
      if (article) return guideBuildRows(c, t, top, configs, options);
      return loadouts(
        c,
        t,
        top,
        configs,
        {
          showNames:
            options.longDetails?.buildNames ?? options.showNames !== false,
          keepNames: options.longDetails?.buildNames != null,
          showRequirements: options.longDetails?.requirements !== false,
        },
        grouped,
        compact,
      );
    });
  }
  c.section(first, "page");
  y = draw("skills", y, () => {
    if (article) {
      const explicit = data.skills ?? [];
      if (!guideHasMasterRows(data.battles, explicit)) return y;
      const top = chapter(
        c,
        t,
        y,
        "skills",
        "阴阳师技能",
        heights?.skills,
        options.longDetails?.skillsTitle !== false,
      );
      return guideMasterRows(
        c,
        t,
        top,
        data.battles,
        explicit,
        lineupLabels,
        options,
      );
    }
    return skills(
      c,
      t,
      y,
      data.battles,
      data.skills ?? [],
      lineupLabels,
      options.longDetails?.skillUse !== false,
      heights?.skills,
    );
  });
  c.section(first, "page");
  if (data.unresolved?.length) {
    const groups = data.unresolved;
    y = draw("unresolved", y, () => {
      const top = chapter(c, t, y, "unresolved", "待核实", heights?.unresolved);
      return unresolvedRows(c, top, groups);
    });
    c.section(first, "page");
  }
  y = draw("codes", y, () => codeGallery(c, t, y, data, options, lineupLabels));
  if (options.longSections?.footer != null) {
    c.section(first, "page");
    y = draw("footer", y, () => {
      const h = heights?.footer ?? 60;
      c.text("footer", "页尾文字", [x, y + 20, width, h], "", 26, {
        align: "center",
        color: t.ink,
        allowEmpty: true,
      });
      return y + 20 + h + 12;
    });
  }
  const graph = c.finish("攻略长图", Math.max(y, 72), true);
  if (compact) graph.nodes[0].properties.meta!.matchupGuide = true;
  if (article) {
    const meta = graph.nodes[0].properties.meta!;
    if (!options.legacyBuildRows) meta.buildRowLayout = "inline-souls";
    else if (
      options.legacyBuildRows === "soul-groups" ||
      options.legacyBuildRows === "soul-stack" ||
      options.legacyBuildRows === "columns" ||
      options.legacyBuildRows === "metric-first"
    )
      meta.buildRowLayout = options.legacyBuildRows;
    else if (options.legacyBuildRows === "centered") meta.centeredBuilds = true;
  }
  return [graph];
}
