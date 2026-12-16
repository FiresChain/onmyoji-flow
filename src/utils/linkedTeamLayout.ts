import { sans, type Rect } from "@/configs/originals/card";
import { normalizePropertiesWithStyle } from "@/ts/nodeStyle";
import type { GraphDocument, GraphNode, NodeStyle } from "@/ts/schema";
import { guideEscape } from "./guidePhrases";
import { linkedTeamTheme, type LinkedTeamTheme } from "./linkedTeamArt";
import type { LinkedGroup, LinkedMember, LinkedResult } from "./linkedTeams";
import { cleanTeamText } from "./teamCodeProjection";

export const pageWidth = 1080;
export const inset = 54;
export const bodyWidth = pageWidth - 2 * inset;
const lineHeight = 1.3;

type TextOptions = {
  color?: string;
  font?: string;
  weight?: number;
  align?: "left" | "center";
  rich?: boolean;
};

type LinkedNodePlacement = {
  node: GraphNode;
  group: LinkedGroup;
  key: string;
  shared: boolean;
};

export type LinkedQr = { url: string; modules?: number };
export type LinkedPageOptions = {
  theme: string;
  title: string;
  note: string;
  showNames?: boolean;
  showSpeed?: boolean;
  qrImages?: ReadonlyMap<LinkedGroup, LinkedQr>;
  showEmptyConfigs?: boolean;
  placeNode?: (placement: LinkedNodePlacement) => void;
};

export function linkedPage(
  theme: LinkedTeamTheme,
  firstGroup: LinkedGroup,
  placeNode?: (placement: LinkedNodePlacement) => void,
) {
  const graph: GraphDocument = { nodes: [], edges: [] };
  let owner = firstGroup;
  let scope = "page";
  function section(group: LinkedGroup, key: "page" | "battle" | "config") {
    owner = group;
    scope = key;
  }
  function node(
    type: GraphNode["type"],
    key: string,
    name: string,
    rect: Rect,
    zIndex: number,
    custom: Partial<NodeStyle> = {},
  ) {
    const [left, top, width, height] = rect;
    const item: GraphNode = {
      id: crypto.randomUUID(),
      type,
      x: left + width / 2,
      y: top + height / 2,
      width,
      height,
      zIndex,
      properties: normalizePropertiesWithStyle({
        meta: { name, visible: true },
        style: {
          width,
          height,
          fill: "transparent",
          stroke: "transparent",
          strokeWidth: 0,
          radius: 0,
          shadow: { color: "transparent" },
          ...custom,
        },
      }),
    };
    graph.nodes.push(item);
    placeNode?.({
      node: item,
      group: owner,
      key: scope + "_" + key,
      shared: scope === "page",
    });
    return item;
  }
  function box(
    key: string,
    name: string,
    rect: Rect,
    fill: string,
    custom: Partial<NodeStyle> = {},
    zIndex = -12,
  ) {
    const item = node("vectorNode", key, name, rect, zIndex, {
      fill,
      ...custom,
    });
    item.properties.vector = {
      kind: "rect",
      tileWidth: rect[2],
      tileHeight: rect[3],
      fill: "transparent",
      stroke: "none",
      strokeWidth: 0,
    };
    return item;
  }
  function ornament(
    key: string,
    name: string,
    rect: Rect,
    svg: string,
    zIndex = -5,
  ) {
    const item = node("vectorNode", key, name, rect, zIndex);
    item.properties.vector = {
      kind: "svg",
      tileWidth: rect[2],
      tileHeight: rect[3],
      svgContent: '<g stroke="none">' + svg + "</g>",
    };
    return item;
  }
  function text(
    key: string,
    name: string,
    rect: Rect,
    value: string,
    size: number,
    options: TextOptions = {},
  ) {
    if (!value.trim()) return;
    const item = node("textNode", key, name, rect, 10, {
      textStyle: {
        fontFamily: options.font ?? sans,
        fontSize: size,
        color: options.color ?? theme.ink,
        fontWeight: options.weight ?? 540,
        lineHeight,
        align: options.align ?? "left",
        verticalAlign: "middle",
      },
    });
    item.properties.text = { content: value, rich: options.rich ?? false };
  }
  function portrait(key: string, member: LinkedMember, rect: Rect) {
    const item = node("assetSelector", key, `${member.name}头像`, rect, 5, {
      fill: theme.tint,
      stroke: theme.line,
      strokeWidth: rect[2] > 65 ? 2.5 : 1.5,
      radius: rect[2] / 2,
    });
    item.properties.assetLibrary = member.asset.library;
    item.properties.selectedAsset = { ...member.asset };
    item.properties.assetName = { visible: false };
  }
  function header(title: string, section: string) {
    const titleWidth = 688;
    const titleSize = textHeight(title, titleWidth, 64) > 182 ? 52 : 64;
    const titleHeight = textHeight(title, titleWidth, titleSize);
    const sectionHeight = textHeight(section, 500, 23);
    const titleTop = 47 + sectionHeight + 4;
    const illustrationHeight = Math.max(244, titleTop + titleHeight + 18);
    const illustration = node(
      "imageNode",
      "illustration",
      theme.artName,
      [0, 0, pageWidth, illustrationHeight],
      -60,
    );
    illustration.properties.image = {
      url: theme.art,
      fit: "cover",
      effect: "still",
    };
    box(
      "bannerHorizontalFade",
      "题笺晕染",
      [0, 0, pageWidth, illustrationHeight],
      `linear-gradient(90deg,${theme.paper} 2%,${theme.paper}f4 34%,${theme.paper}29 75%,${theme.paper}00)`,
      {},
      -50,
    );
    box(
      "bannerVerticalFade",
      "画幅淡边",
      [0, illustrationHeight - 91, pageWidth, 91],
      `linear-gradient(180deg,${theme.paper}00,${theme.paper})`,
      {},
      -49,
    );
    box(
      "headingRule",
      "题签短线",
      [inset, 47 + sectionHeight / 2, 35, 2],
      theme.accent,
      {},
      -7,
    );
    text(
      "headingSection",
      "栏目",
      [inset + 49, 47, 500, sectionHeight],
      section,
      23,
      {
        color: theme.accent,
        weight: 720,
      },
    );
    text(
      "heading",
      "画页标题",
      [inset, titleTop, titleWidth, titleHeight],
      title,
      titleSize,
      {
        font: theme.font,
        weight: 780,
      },
    );
    return illustrationHeight - 17;
  }
  function finish(name: string, bodyBottom: number, continuous = false) {
    section(firstGroup, "page");
    const height = Math.ceil(bodyBottom + 58);
    const paper = box(
      "paper",
      `组合画页 · ${name}`,
      [0, 0, pageWidth, height],
      theme.paper,
      {},
      -30000,
    );
    paper.id = `linkedPaper_${continuous ? "long_" : ""}${paper.id}`;
    box(
      "paperBorder",
      "纸缘",
      [17, 18, pageWidth - 34, height - 36],
      "transparent",
      { stroke: theme.line, strokeWidth: 1, radius: 12 },
      -30,
    );
    box(
      "footerRule",
      "页尾细线",
      [inset, height - 32, bodyWidth, 1],
      theme.line,
      {},
      -8,
    );
    box(
      "footerPaper",
      "页尾笺记",
      [pageWidth / 2 - 18, height - 36, 36, 8],
      theme.paper,
      {},
      -7,
    );
    box(
      "footerDiamond",
      "页尾菱纹",
      [pageWidth / 2 - 3, height - 34, 6, 6],
      theme.accent,
      {
        rotate: 45,
      },
      -6,
    );
    // Keep the paper first in the raw file as well as below each editable item.
    graph.nodes.splice(graph.nodes.indexOf(paper), 1);
    graph.nodes.unshift(paper);
    return graph;
  }
  function qr(
    top: number,
    image: LinkedQr | undefined,
    cell?: { center: number; size: number },
  ) {
    if (!image) return top;
    const { url, modules } = image;
    // At the native 1080px export size, fractional modules blur dense codes.
    // Include the quiet zone in the grid and align the top left to whole pixels.
    const size =
      cell?.size ??
      (modules ? modules * Math.max(4, Math.round(330 / modules)) : 314);
    const item = node(
      "imageNode",
      "teamQr",
      "阵容码",
      [
        Math.floor((cell?.center ?? pageWidth / 2) - size / 2),
        Math.ceil(top) + 12,
        size,
        size,
      ],
      10,
    );
    item.properties.image = { url, fit: "contain", effect: "still" };
    item.properties.templateBinding = { kind: "teamQr" };
    return Math.ceil(top) + size + 24;
  }
  return { node, box, text, portrait, ornament, header, qr, section, finish };
}

export type Page = ReturnType<typeof linkedPage>;

const textUnits = (value: string) =>
  Array.from(value).reduce(
    (total, char) => total + (/^[\u0020-\u007e]$/.test(char) ? 0.7 : 1),
    0,
  );

export const oneLineSize = (
  value: string,
  width: number,
  size: number,
  min: number,
) =>
  value.includes("\n")
    ? size
    : Math.max(
        min,
        Math.min(
          size,
          Math.floor(((width - 16) * 0.92) / (textUnits(value) || 1)),
        ),
      );

// Reserve room for Chinese fallback fonts, Latin word wrapping and hard breaks.
// The original plain text remains in the editable node.
export function textHeight(value: string, width: number, fontSize: number) {
  // TextNode applies 8 px of padding on each edge.
  const lineWidth = Math.max(1, (width - 16) * 0.92);
  const lines = value.split(/\r?\n/).reduce((count, line) => {
    return (
      count + Math.max(1, Math.ceil((textUnits(line) * fontSize) / lineWidth))
    );
  }, 0);
  return Math.ceil(lines * fontSize * lineHeight) + 17;
}

function notice(c: Page, y: number, note: string, theme: LinkedTeamTheme) {
  if (!note) return y;
  const contentWidth = bodyWidth - 50;
  const noteHeight = textHeight(note, contentWidth, 25);
  c.box(
    "noticePaper",
    "注意事项底笺",
    [inset, y, bodyWidth, noteHeight + 76],
    theme.tint,
    {
      stroke: theme.line,
      strokeWidth: 1,
      radius: 9,
    },
  );
  c.text(
    "noticeHeading",
    "注意事项标题",
    [inset + 25, y + 5, contentWidth, textHeight("注意事项", contentWidth, 25)],
    "注意事项",
    25,
    {
      color: theme.accent,
      weight: 750,
    },
  );
  c.text(
    "noticeText",
    "注意事项",
    [inset + 25, y + 51, contentWidth, noteHeight],
    note,
    25,
  );
  return y + noteHeight + 105;
}

export function memberStrip(
  c: Page,
  y: number,
  group: LinkedGroup,
  theme: LinkedTeamTheme,
  showNames: boolean,
  continuous = false,
) {
  const columnWidth = bodyWidth / Math.max(1, group.members.length);
  const avatarSize =
    (group.members.length > 6 ? 98 : 108) + (continuous ? 10 : 0);
  const detail = group.members.map(
    (member) =>
      (continuous && member.asset.library === "onmyoji"
        ? ""
        : member.skills.trim()) ||
      member.sets.trim() ||
      member.twoPiece.trim(),
  );
  const nameWidth = columnWidth - 4;
  const names = group.members.map((member) => {
    return showNames || member.asset.library !== "shikigami" ? member.name : "";
  });
  const nameSizes = names.map((name) =>
    oneLineSize(name, nameWidth, continuous ? 26 : 24, continuous ? 19 : 17),
  );
  const nameHeight = Math.max(
    0,
    ...names.map((name, index) =>
      name ? textHeight(name, nameWidth, nameSizes[index]) : 0,
    ),
  );
  const detailSize = continuous ? 22 : 19;
  const detailHeight = Math.max(
    0,
    ...detail
      .filter(Boolean)
      .map((value) => textHeight(value, columnWidth - 16, detailSize)),
  );
  group.members.forEach((member, index) => {
    const key = `member_${index}`;
    const x = inset + index * columnWidth;
    c.portrait(key + "_portrait", member, [
      x + (columnWidth - avatarSize) / 2,
      y,
      avatarSize,
      avatarSize,
    ]);
    c.text(
      key + "_name",
      "成员姓名",
      [x + 2, y + avatarSize + 6, nameWidth, nameHeight],
      names[index],
      nameSizes[index],
      {
        align: "center",
        weight: 710,
      },
    );
    c.text(
      key + "_detail",
      member.skills.trim() ? "成员技能" : "成员御魂",
      [x + 8, y + avatarSize + 8 + nameHeight, columnWidth - 16, detailHeight],
      detail[index],
      detailSize,
      {
        align: "center",
        color: theme.accent,
        weight: 610,
      },
    );
  });
  return y + avatarSize + nameHeight + detailHeight + 24;
}

function battle(
  c: Page,
  y: number,
  group: LinkedGroup,
  number: number,
  theme: LinkedTeamTheme,
  showNames: boolean,
  showSpeed: boolean,
) {
  const gutter = 21;
  const badgeWidth = 124;
  const titleX = inset + badgeWidth + gutter;
  const titleWidth = bodyWidth - (titleX - inset) - gutter;
  const titleHeight = Math.max(
    63,
    textHeight(group.title, titleWidth, 35) + 12,
  );
  c.box(
    "badge",
    "阵容序号底色",
    [inset, y, badgeWidth, titleHeight],
    theme.banner,
    {
      radius: 5,
    },
  );
  c.text(
    "number",
    "阵容序号",
    [inset, y, badgeWidth, titleHeight],
    `阵容 ${number}`,
    25,
    {
      align: "center",
      color: theme.bannerText,
      font: theme.font,
      weight: 760,
    },
  );
  c.text(
    "heading",
    "阵容名称",
    [titleX, y, titleWidth, titleHeight],
    group.title,
    35,
    {
      font: theme.font,
      weight: 780,
    },
  );
  y += titleHeight + 8;
  c.box("headingRule", "阵容分隔线", [inset, y, bodyWidth, 1.5], theme.line);
  y += 28;

  y = memberStrip(c, y, group, theme, showNames);

  const labelWidth = 128;
  const valueWidth = bodyWidth - labelWidth - 24;
  const info = [
    { key: "speed", label: "配速", value: showSpeed ? group.speed : "" },
    { key: "scene", label: "适用场景", value: group.scene },
    { key: "operation", label: "操作", value: group.operation },
  ];
  for (const { key, label, value } of info) {
    if (!value.trim()) continue;
    const height = textHeight(value, valueWidth, 24);
    const rich = key === "speed";
    if (rich) {
      c.box(
        "speedPaper",
        "配速底笺",
        [inset, y - 3, bodyWidth, height + 6],
        theme.tint,
        {
          radius: 6,
        },
      );
    }
    c.text(
      key + "_label",
      `${label}标签`,
      [inset + 15, y, labelWidth - 18, height],
      label,
      23,
      {
        color: theme.accent,
        weight: 760,
      },
    );
    const highlighted = rich
      ? `<p>${guideEscape(value)
          .replace(
            /\d+(?:\.\d+)?/g,
            (number) =>
              `<strong style="color:${theme.accent}">${number}</strong>`,
          )
          .replace(/\r?\n/g, "<br>")}</p>`
      : value;
    c.text(
      key,
      label,
      [inset + labelWidth, y, valueWidth, height],
      highlighted,
      24,
      {
        rich,
      },
    );
    y += height + 12;
  }
  return y;
}

const columns = [
  { key: "number", label: "编号", width: 62 },
  { key: "name", label: "式神", width: 194 },
  { key: "sets", label: "御魂", width: 115 },
  { key: "twoPiece", label: "两件套", width: 92 },
  { key: "metric", label: "指标", width: 118 },
  { key: "mainStats", label: "二四六号位", width: 164 },
  { key: "requirements", label: "其他要求", width: 227 },
];

// Never leave the final character of 暴伤 or a main-stat choice on a
// line by itself. Prefer wrapping between gear slots in the compact format.
function mainStatLines(value: string) {
  const slots = value.split("/");
  if (slots.length !== 3 || textUnits(value) <= 7.5 || value.includes("\n"))
    return value;
  const first = slots[0] + "/" + slots[1];
  const last = slots[1] + "/" + slots[2];
  if (textUnits(first) <= 7) return first + "/\n" + slots[2];
  if (textUnits(last) <= 7) return slots[0] + "/\n" + last;
  return slots.join("/\n");
}

function configuration(
  c: Page,
  y: number,
  group: LinkedGroup,
  start: number,
  theme: LinkedTeamTheme,
  showNames: boolean,
) {
  if (!group.members.length) {
    const height = 66;
    c.text(
      "empty",
      "配装表空状态",
      [inset, y, bodyWidth, height],
      "没有已开启配装的式神",
      24,
      { color: theme.accent },
    );
    return y + height;
  }
  const headerHeight = 59;
  c.box(
    "tableHeading",
    "配装表表头",
    [inset, y, bodyWidth, headerHeight],
    theme.table,
    {
      radius: 5,
    },
  );
  let x = inset;
  for (const { key, label, width } of columns) {
    c.text(
      `tableHeading_${key}`,
      `表头 · ${label}`,
      [x, y, width, headerHeight],
      label,
      23,
      {
        align: "center",
        color: theme.bannerText,
        weight: 740,
      },
    );
    x += width;
  }
  const top = y;
  y += headerHeight;
  group.members.forEach((member, index) => {
    const row = `member_${index}`;
    const requirements = member.requirements || member.skills;
    const texts = [
      String(start + index),
      member.name,
      member.sets,
      member.twoPiece.replace(/(?:加成)?两件套(?=\n|$)/g, ""),
      member.metric,
      mainStatLines(member.mainStats),
      requirements,
    ];
    const sideInset = (i: number) => (i === 1 ? 54 : i === 6 ? 8 : 4);
    const textWidth = (i: number) => columns[i].width - sideInset(i) - 4;
    const cellSize = (i: number) => {
      if (i === 1) return oneLineSize(texts[i], textWidth(i), 24, 17);
      if (i === 5)
        return Math.min(
          ...texts[i]
            .split("\n")
            .map((value) => oneLineSize(value, textWidth(i), 22, 17)),
        );
      return 22;
    };
    const height = Math.max(
      84,
      ...texts.map(
        (value, i) => textHeight(value, textWidth(i), cellSize(i)) + 22,
      ),
    );
    c.box(
      row + "_paper",
      "配装行底色",
      [inset, y, bodyWidth, height],
      index % 2 ? theme.tint : theme.surface,
    );
    c.box(
      row + "_rule",
      "配装行底线",
      [inset, y + height, bodyWidth, 1],
      theme.line,
      {},
      -7,
    );
    let x = inset;
    texts.forEach((value, i) => {
      const { key, label, width } = columns[i];
      if (key === "name") {
        const avatarOffset = showNames ? 9 : (width - 46) / 2;
        c.portrait(row + "_portrait", member, [
          x + avatarOffset,
          y + (height - 46) / 2,
          46,
          46,
        ]);
      }
      if (key !== "name" || showNames) {
        c.text(
          row + "_" + key,
          `${member.name} · ${label}`,
          [x + sideInset(i), y + 6, textWidth(i), height - 12],
          value || "—",
          cellSize(i),
          {
            align: i === 1 || i === 6 ? "left" : "center",
            color: i === 0 ? theme.accent : theme.ink,
            weight: i <= 1 ? 730 : 565,
          },
        );
      }
      x += width;
    });
    y += height;
  });
  x = inset;
  for (const { key, width } of columns) {
    c.box(
      "columnRule_" + key,
      "配装表列线",
      [x, top + headerHeight, 1, y - top - headerHeight],
      theme.line,
      {},
      -7,
    );
    x += width;
  }
  c.box(
    "tableBorder",
    "配装表右缘",
    [x - 1, top + headerHeight, 1, y - top - headerHeight],
    theme.line,
    {},
    -7,
  );
  return y + 1;
}

export const BATTLES_PER_PAGE = 2;
export function createLinkedPages(
  result: LinkedResult,
  options: LinkedPageOptions,
): GraphDocument[] {
  const { showNames = true, showSpeed = true, qrImages, placeNode } = options;
  const theme = linkedTeamTheme(options.theme);
  const title = cleanTeamText(options.title);
  const note = cleanTeamText(options.note);
  const pages: GraphDocument[] = [];
  for (
    let index = 0;
    index < result.battles.length;
    index += BATTLES_PER_PAGE
  ) {
    const groups = result.battles.slice(index, index + BATTLES_PER_PAGE);
    const c = linkedPage(theme, groups[0], placeNode);
    const subsection =
      groups.length === 1
        ? `第 ${index + 1} 套`
        : `第 ${index + 1}–${index + 2} 套`;
    let y = c.header(
      title || "出战阵容",
      title ? `出战阵容 · ${subsection}` : subsection,
    );
    if (index === 0) y = notice(c, y, note, theme);
    groups.forEach((group, offset) => {
      if (offset) y += 32;
      c.section(group, "battle");
      y = battle(c, y, group, index + offset + 1, theme, showNames, showSpeed);
      y = c.qr(y, qrImages?.get(group));
    });
    pages.push(c.finish(`出战阵容 ${subsection}`, y));
  }

  let nextMember = 1;
  for (const group of result.configs) {
    if (!group.members.length && !options.showEmptyConfigs) continue;
    const c = linkedPage(theme, group, placeNode);
    let y = c.header(
      group.title || "式神配装",
      title ? `配装表 · ${title}` : "配装表",
    );
    if (!pages.length) y = notice(c, y, note, theme);
    c.section(group, "config");
    y = configuration(c, y, group, nextMember, theme, showNames);
    y = c.qr(y, qrImages?.get(group));
    pages.push(c.finish(group.title || "式神配装", y));
    nextMember += group.members.length;
  }
  return pages;
}
