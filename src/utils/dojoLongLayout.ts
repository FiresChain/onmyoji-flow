import { kai, serif } from "@/configs/originals/card";
import type { GraphDocument } from "@/ts/schema";
import { buildNumbers, matchupStrip } from "./matchupStrip";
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

const indexText = (i: number) => String(i + 1).padStart(2, "0");
const gold = (t: LinkedTeamTheme) =>
  t.ink.startsWith("#f") ? "#d8b781" : "#a9763d";

// Only geometric decorations live in SVG. All copy, portraits and QR codes
// remain individual Flow elements with the same field IDs as the paged layout.
function titleArt(
  c: Page,
  t: LinkedTeamTheme,
  title: string,
  counts: string,
  compact: boolean,
) {
  const size = oneLineSize(title, 680, 92, 58);
  const h = textHeight(title, 680, size);
  const height = Math.max(380, h + 222);
  const art = c.node(
    "imageNode",
    "illustration",
    t.artName,
    [0, 0, pageWidth, height],
    -60,
  );
  art.properties.image = { url: t.art, fit: "cover", effect: "still" };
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
  c.box(
    "bannerVerticalFade",
    "卷首淡边",
    [0, height - 134, pageWidth, 134],
    `linear-gradient(180deg,${t.paper}00,${t.paper})`,
    {},
    -49,
  );
  const top = Math.floor((height - h - 140) / 2);
  const foil = gold(t);
  const ribs = Array.from({ length: 11 }, (_, i) => {
    const angle = (i - 5) * 0.213;
    return `M41 54 L${41 + Math.sin(angle) * 42} ${54 - Math.cos(angle) * 42}`;
  }).join("");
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
  c.text(
    "counts",
    "阵容与配装数量",
    [x + 4, top + 64 + h, 630, 60],
    counts,
    compact ? oneLineSize(counts, 630, 27, 20) : 27,
    { color: t.accent, font: t.font, weight: 720 },
  );
  return height - 14;
}

function chapter(
  c: Page,
  t: LinkedTeamTheme,
  top: number,
  key: string,
  title: string,
) {
  const side = Math.floor((width - 280) / 2);
  const ornament = `<path d="M0 30H${side - 25}M124 35H${side - 44}" stroke="${gold(t)}" opacity=".8" fill="none"/>
    <path d="M${side - 22} 30l9 -9 9 9 -9 9zM${side - 48} 30l4 -4 4 4 -4 4z" fill="${t.accent}"/>
    <path d="M${side - 94} 30q30 -24 60 0q-19 -9 -41 0" fill="${gold(t)}" opacity=".65"/>`;
  c.ornament(
    key + "Decor",
    title + "花线",
    [x, top + 12, width, 60],
    ornament +
      `<g transform="translate(${width} 0) scale(-1 1)">${ornament}</g>`,
  );
  c.text(key, title + "标题", [x + side, top, 280, 84], title, 46, {
    font: t.font,
    align: "center",
    weight: 800,
    color: t.accent,
  });
  return top + 111;
}

function legacyIntroduction(
  c: Page,
  t: LinkedTeamTheme,
  top: number,
  note: string,
) {
  if (!note) return top;
  const h = textHeight(note, width - 68, 27);
  const boxHeight = h + 47;
  c.box("noticePaper", "前言底笺", [x, top + 23, width, boxHeight], t.surface, {
    stroke: t.line,
    strokeWidth: 1.5,
  });
  const corner = '<path d="M0 23h12V12h11M6 18V6h12M12 0v6M0 12h6"/>';
  c.ornament(
    "corners",
    "前言回纹角",
    [x, top + 23, width, boxHeight],
    `<g stroke="${gold(t)}" fill="none" stroke-width="1.5">${corner}
     <g transform="translate(${width} 0) scale(-1 1)">${corner}</g>
     <g transform="translate(0 ${boxHeight}) scale(1 -1)">${corner}</g>
     <g transform="translate(${width} ${boxHeight}) scale(-1 -1)">${corner}</g></g>`,
  );
  c.box(
    "noticeSeal",
    "前言题签",
    [x + 34, top, 118, 48],
    t.banner,
    { radius: 2 },
    -3,
  );
  c.text("noticeHeading", "前言标题", [x + 34, top - 4, 118, 56], "前 言", 26, {
    font: t.font,
    weight: 750,
    color: t.bannerText,
    align: "center",
  });
  c.text(
    "noticeText",
    "注意事项",
    [x + 34, top + 50, width - 68, h],
    note,
    27,
    { weight: 550 },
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
  const titleHeight = Math.max(76, textHeight(title, width - 110, labelSize));
  c.ornament(
    "crest",
    "阵容序号纹章",
    [x + 4, top + 3, 70, 70],
    `<path d="M35 0L46 9L60 10L61 24L70 35L61 46L60 60L46 61L35 70L24 61L10 60L9 46L0 35L9 24L10 10L24 9Z" fill="${t.banner}"/>
     <circle cx="35" cy="35" r="27" fill="none" stroke="${gold(t)}" stroke-width="1.8"/>`,
  );
  c.text("number", "阵容序号", [x, top, 78, 76], indexText(index), 28, {
    font: serif,
    align: "center",
    weight: 780,
    color: t.bannerText,
  });
  c.text(
    key,
    "阵容名称",
    [x + 90, top, width - 110, titleHeight],
    title,
    labelSize,
    { font: t.font, weight: 780 },
  );
  return top + titleHeight;
}

function battleNotes(
  c: Page,
  t: LinkedTeamTheme,
  y: number,
  speed: string,
  scene: string,
  operation: string,
  compact = false,
) {
  for (const [key, label, value] of [
    ["speed", "配速", speed],
    ["scene", "适用", scene],
    ["operation", compact ? "打法" : "操作", operation],
  ]) {
    if (!value.trim()) continue;
    const w = width - 134;
    const rich = key === "speed";
    // Size short chains to one line without shrinking multi-line notes.
    const size = rich
      ? oneLineSize(value, w, 26, compact ? 21 : 23)
      : compact
        ? 29
        : 26;
    const h = Math.max(51, textHeight(value, w, size));
    if (rich)
      c.box("speedPaper", "配速底笺", [x, y, width, h + 10], t.tint, {
        radius: 5,
      });
    c.text(key + "_label", label + "标签", [x + 13, y + 5, 91, 51], label, 25, {
      color: t.accent,
      weight: 760,
      align: "center",
    });
    c.box(key + "_bar", label + "分隔线", [x + 107, y + 19, 2, 24], t.line);
    const content = rich
      ? `<p>${guideEscape(value)
          .replace(
            /\d+(?:\.\d+)?/g,
            (num) => `<strong style="color:${t.accent}">${num}</strong>`,
          )
          .replace(/\r?\n/g, "<br>")}</p>`
      : value;
    c.text(key, label, [x + 121, y + 5, w, h], content, size, {
      rich,
      weight: 560,
    });
    y += h + (compact ? 13 : 21);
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
  options: LinkedPageOptions,
  numberOf: ReturnType<typeof buildNumbers>,
  separator: boolean,
) {
  const first = rows[0];
  c.section(first, "battle");
  const sharedScene =
    first.scene &&
    rows.every((row) => row.scene === first.scene) &&
    (rows.length > 1 || first.partId)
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
    if (rows.length > 1 || (sharedScene && row.title !== heading)) {
      const label = row.title.replace(/^(?:我方翻牌\s*)?(\d+)$/, "方案 $1");
      const h = textHeight(label, width - 28, 30);
      c.box("labelBar", "方案标记", [x + 6, y + 12, 5, 30], t.accent);
      c.text("heading", "阵容名称", [x + 22, y, width - 28, h], label, 30, {
        color: t.accent,
        weight: 720,
      });
      y += h + 10;
    }
    y = matchupStrip(c, t, y, row, options.showNames !== false, numberOf);
    y = battleNotes(
      c,
      t,
      y,
      options.showSpeed === false ? "" : row.speed,
      sharedScene ? "" : row.scene,
      commonNote ? "" : row.operation,
      true,
    );
  }
  if (commonNote) {
    c.section(first, "battle");
    y = battleNotes(c, t, y, "", "", commonNote, true);
  }
  if (separator)
    c.box("headingRule", "对局分隔线", [x, y + 15, width, 1], t.line);
  return y + 48;
}

function battle(
  c: Page,
  t: LinkedTeamTheme,
  top: number,
  group: LinkedGroup,
  index: number,
  options: LinkedPageOptions,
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
  );
  if (separator)
    c.box("headingRule", "阵容分隔线", [x, y + 17, width, 1], t.line);
  return y + 51;
}

const loadoutKeys = ["name", "sets", "mainStats", "metric"];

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
) {
  c.box("tableHeading", "配装表表头", [x, y, width, 55], t.tint);
  labels.forEach((label, i) =>
    c.text(
      "tableHeading_" + loadoutKeys[i],
      "表头 · " + label,
      [x + col[i], y, col[i + 1] - col[i], 55],
      label,
      23,
      { color: t.accent, weight: 710, align: "center" },
    ),
  );
  return y + 55;
}

function groupedLoadoutTitle(
  c: Page,
  t: LinkedTeamTheme,
  y: number,
  group: LinkedGroup,
) {
  const h = Math.max(66, textHeight(group.title, width - 50, 32));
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
  showNames: boolean,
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
    const extra = details ? textHeight(details, otherWidth, 23) : 0;
    const values = [
      showNames || m.missingPortrait ? m.name : "",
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
      return {
        left: x + col[i] + offset,
        w,
        font,
        h: textHeight(value, w, font),
      };
    });
    const pair = m.twoPiece.replace(/(?:加成)?两件套(?=\n|$)/g, " 2件");
    const pairHeight = pair ? textHeight(pair, cells[1].w, 21) : 0;
    const main = Math.max(
      ...cells.map((cell, i) => cell.h + (i === 1 ? pairHeight : 0)),
    );
    const height = Math.max(102, main + extra + 24);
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
      c.text(
        prefix + loadoutKeys[i],
        m.name + " · " + labels[i],
        [
          left,
          name ? y : lineTop,
          w,
          name ? height : main - (i === 1 ? pairHeight : 0),
        ],
        values[i],
        font,
        { align: name ? "left" : "center", weight: i < 2 ? 720 : 565 },
      );
    });
    if (pair)
      c.text(
        prefix + "twoPiece",
        m.name + " · 两件套",
        [cells[1].left, lineTop + main - pairHeight, cells[1].w, pairHeight],
        pair,
        21,
        { color: t.accent, align: "center" },
      );
    if (details)
      c.text(
        prefix + "requirements",
        m.name + " · 其他要求",
        [x + col[1] + noteInset, lineTop + main, otherWidth, extra],
        details,
        23,
        { color: t.accent, weight: 640 },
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
  showNames: boolean,
  grouped: boolean,
  numbered: boolean,
) {
  let start = 0;
  const columns = loadoutColumns(
    showNames ||
      groups.some((group) =>
        group.members.some((member) => member.missingPortrait),
      ),
    numbered,
  );
  if (!grouped) y = loadoutHeader(c, t, y, columns);
  for (const group of groups) {
    if (!grouped && !group.members.length) continue;
    c.section(group, "config");
    if (grouped) {
      y = groupedLoadoutTitle(c, t, y, group);
      if (!group.members.length) {
        c.text(
          "empty",
          "配装表空状态",
          [x, y, width, 70],
          "没有已开启配装的式神",
          25,
          { color: t.accent },
        );
        y += 100;
        continue;
      }
      y = loadoutHeader(c, t, y, columns);
    }
    y = loadoutRows(c, t, y, group, columns, showNames, start);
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
  y = chapter(c, t, y, "skills", "阴阳师技能");
  for (const [id, { member, indexes }] of rows) {
    const key = "skill_" + encodeURIComponent(id);
    const caption = "阵容 " + indexes.join("、");
    const ability = member.skills.replace(/\n/g, "　·　");
    const h = Math.max(
      109,
      textHeight(ability, 656, 26) + textHeight(caption, 656, 21) + 10,
      textHeight(member.name, 193, 28) + 16,
    );
    c.portrait(key + "_portrait", member, [x + 18, y + (h - 78) / 2, 78, 78]);
    c.text(key + "_name", "阴阳师", [x + 112, y, 193, h], member.name, 28, {
      weight: 730,
      font: t.font,
    });
    const skillHeight = textHeight(ability, 656, 26);
    c.text(
      key + "_detail",
      "阴阳师技能",
      [x + 310, y + 6, 656, skillHeight],
      ability,
      26,
      { weight: 650 },
    );
    c.text(
      key + "_teams",
      "适用阵容",
      [x + 310, y + skillHeight, 656, h - skillHeight],
      caption,
      21,
      { color: t.accent },
    );
    c.box(key + "_rule", "技能分隔线", [x, y + h - 1, width, 1], t.line);
    y += h;
  }
  return guideSkillRows(c, y, explicit, t) + 39;
}

function codeGallery(
  c: Page,
  t: LinkedTeamTheme,
  y: number,
  data: LinkedResult,
  options: LinkedPageOptions,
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
  y = chapter(c, t, y, "codes", "阵容码");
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
    const items = row.map(({ image, label }) => {
      const grid = image.modules;
      const side = grid
        ? grid *
          Math.min(
            Math.floor((pitch - 28) / grid),
            Math.max(3, Math.round(266 / grid)),
          )
        : 264;
      const font = oneLineSize(label, pitch - 14, 23, 20);
      return { side, font, h: textHeight(label, pitch - 14, font) };
    });
    const rowSize = Math.max(...items.map((item) => item.side));
    const labelHeight = Math.max(...items.map((item) => item.h));
    row.forEach(({ group, label, image, isBattle }, j) => {
      c.section(group, isBattle ? "battle" : "config");
      const center = pageWidth / 2 + (j - (row.length - 1) / 2) * pitch;
      const { side, font } = items[j];
      c.qr(y + (rowSize - side) / 2, image, { center, size: side });
      c.text(
        "qrCaption",
        "阵容码标题",
        [center - pitch / 2 + 7, y + rowSize + 19, pitch - 14, labelHeight],
        label,
        font,
        { weight: 690, align: "center" },
      );
    });
    y += rowSize + labelHeight + 48;
  }
  return y;
}

export function createDojoLongPage(
  data: LinkedResult,
  options: LinkedPageOptions & {
    legacyGroupedConfigs?: boolean;
    legacyLongLayout?: boolean;
  },
): GraphDocument[] {
  const first =
    data.battles[0] ??
    data.configs[0] ??
    data.skills?.[0] ??
    data.unresolved?.[0];
  if (!first) return [];
  const t = linkedTeamTheme(options.theme);
  const c = linkedPage(t, first, options.placeNode, options.legacyDetails);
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
  let y = titleArt(
    c,
    t,
    cleanTeamText(options.title) || "阵容攻略",
    counts,
    compact,
  );
  y = legacyIntroduction(c, t, y, cleanTeamText(options.legacyNote));
  if (data.battles.length) {
    y = chapter(c, t, y, "lineups", "翻牌阵容");
    if (compact) {
      const numberOf = buildNumbers(configs);
      blocks.forEach((rows, i) => {
        y = matchup(c, t, y, rows, i, options, numberOf, i < blocks.length - 1);
      });
    } else
      data.battles.forEach((group, i) => {
        y = battle(
          c,
          t,
          y,
          group,
          i,
          options,
          i < data.battles.length - 1,
          data.battles[i - 1],
        );
      });
  }
  c.section(first, "page");
  if (configCount) {
    y = chapter(c, t, y, "builds", "御魂配置");
    y = loadouts(
      c,
      t,
      y,
      configs,
      options.showNames !== false,
      grouped,
      compact,
    );
  }
  c.section(first, "page");
  y = skills(c, t, y, data.battles, data.skills ?? [], lineupLabels);
  c.section(first, "page");
  if (data.unresolved?.length) {
    y = chapter(c, t, y, "unresolved", "待核实");
    y = unresolvedRows(c, y, data.unresolved);
    c.section(first, "page");
  }
  y = codeGallery(c, t, y, data, options, lineupLabels);
  const graph = c.finish("攻略长图", y, true);
  if (compact) graph.nodes[0].properties.meta!.matchupGuide = true;
  return [graph];
}
