import { sans, type Rect } from "@/configs/originals/card";
import { normalizePropertiesWithStyle } from "@/ts/nodeStyle";
import type { GraphDocument, GraphNode, NodeStyle } from "@/ts/schema";
import { BUILD_GROUP_SIZE } from "./guideLab/configGroups";
import { guideEscape } from "./guidePhrases";
import {
  linkedTeamTheme,
  type LinkedTeamTheme,
  type PvpEdition,
} from "./linkedTeamArt";
import type { LinkedGroup, LinkedMember, LinkedResult } from "./linkedTeams";
import { cleanTeamText } from "./teamCodeProjection";

export const pageWidth = 1080;
export const inset = 54;
export const bodyWidth = pageWidth - 2 * inset;
const lineHeight = 1.3;

type TextOptions = {
  color?: string;
  italic?: boolean;
  lineHeight?: number;
  font?: string;
  weight?: number;
  align?: "left" | "center" | "right";
  rich?: boolean;
  allowEmpty?: boolean;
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
  pvpEdition?: PvpEdition;
  title: string;
  /** Reproduce the original geometry for the three-way merge of saved drawings. */
  legacyNote?: string;
  legacyDetails?: boolean;
  legacyConfigPages?: boolean;
  showNames?: boolean;
  showSpeed?: boolean;
  qrImages?: ReadonlyMap<LinkedGroup, LinkedQr>;
  showEmptyConfigs?: boolean;
  placeNode?: (placement: LinkedNodePlacement) => void;
  measureTextHeight?: (
    group: LinkedGroup,
    key: string,
    shared: boolean,
  ) => number | undefined;
};

export function linkedPage(
  theme: LinkedTeamTheme,
  firstGroup: LinkedGroup,
  placeNode?: (placement: LinkedNodePlacement) => void,
  legacyDetails = false,
  measureTextHeight?: LinkedPageOptions["measureTextHeight"],
) {
  const graph: GraphDocument = { nodes: [], edges: [] };
  let owner = firstGroup;
  let scope = "page";
  let visible = true;
  const fittedText = new Map<LinkedGroup, Map<string, true | "optional">>();
  function withVisibility(show: boolean, draw: () => void) {
    const previous = visible;
    visible = previous && show;
    try {
      draw();
    } finally {
      visible = previous;
    }
  }
  function section(
    group: LinkedGroup,
    key: "page" | "battle" | "config" | "skill" | "unresolved",
  ) {
    owner = group;
    scope = key;
  }
  function fitText(key: string, fallback: number, minimum = 1) {
    if (!measureTextHeight) return fallback;
    const scopedKey = scope + "_" + key;
    const fields =
      fittedText.get(owner) ?? new Map<string, true | "optional">();
    fields.set(scopedKey, minimum === 0 ? "optional" : true);
    fittedText.set(owner, fields);
    const measured = measureTextHeight(owner, scopedKey, scope === "page");
    if (
      !Number.isFinite(measured) ||
      measured < 0 ||
      (measured === 0 && minimum > 0)
    )
      return fallback;
    return Math.max(minimum, Math.ceil(measured));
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
        meta: { name, visible },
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
    if (!options.allowEmpty && !value.trim()) return;
    const item = node("textNode", key, name, rect, 10, {
      textStyle: {
        fontFamily: options.font ?? sans,
        fontSize: size,
        color: options.color ?? theme.ink,
        fontWeight: options.weight ?? 540,
        fontStyle: options.italic ? "italic" : undefined,
        lineHeight: options.lineHeight ?? lineHeight,
        align: options.align ?? "left",
        verticalAlign: "middle",
      },
    });
    item.properties.text = { content: value, rich: options.rich ?? false };
    const fitted = fittedText.get(owner)?.get(scope + "_" + key);
    if (fitted) item.properties.meta!.longBodyText = fitted;
  }
  function portrait(key: string, member: LinkedMember, rect: Rect) {
    if (member.missingPortrait) return;
    const imagery = theme.pvp && !theme.pvp.legacy;
    const item = node("assetSelector", key, `${member.name}头像`, rect, 5, {
      fill: imagery ? theme.paper : theme.tint,
      stroke: imagery ? theme.accent + "50" : theme.line,
      strokeWidth: rect[2] > 65 ? 2.5 : 1.5,
      radius: rect[2] / 2,
    });
    item.properties.assetLibrary = member.asset.library;
    item.properties.selectedAsset = { ...member.asset };
    item.properties.assetName = { visible: false };
  }
  function soul(
    key: string,
    label: string,
    rect: Rect,
    asset: LinkedMember["asset"],
    zIndex = 5,
  ) {
    const item = node("assetSelector", key, label, rect, zIndex);
    item.properties.assetLibrary = "yuhun";
    item.properties.selectedAsset = { ...asset };
    item.properties.assetFit = "cover";
    item.properties.assetName = { visible: false };
  }
  function mark(
    key: string,
    rect: Rect,
    url?: string,
    opacity = 0.18,
    mirrored = false,
  ) {
    if (!url) return;
    const item = node("imageNode", key, "角色纹样", rect, -9, {
      opacity,
    });
    if (theme.pvp && !theme.pvp.legacy)
      item.properties.meta!.pvpOrnament = mirrored ? "mirror" : true;
    item.properties.image = { url, fit: "contain", effect: "still" };
  }
  function header(title: string, section: string) {
    const { pvp } = theme;
    const coverHeight = pageWidth * (9 / 16);
    const sectionTop = pvp ? coverHeight + 9 : 47;
    const sectionWidth = pvp ? bodyWidth - 230 : 500;
    const titleWidth = pvp ? bodyWidth - 195 : 688;
    const titleSize = textHeight(title, titleWidth, 64) > 182 ? 52 : 64;
    const titleHeight = textHeight(title, titleWidth, titleSize);
    const sectionHeight =
      pvp && !section ? 0 : textHeight(section, sectionWidth, 23);
    const titleTop = sectionTop + sectionHeight + 4;
    const illustrationHeight = pvp
      ? coverHeight
      : Math.max(244, titleTop + titleHeight + 18);
    const bodyTop = pvp ? titleTop + titleHeight + 30 : illustrationHeight - 17;
    const illustration = node(
      "imageNode",
      "illustration",
      theme.artName,
      [0, 0, pageWidth, illustrationHeight],
      -60,
    );
    illustration.properties.image = {
      url: theme.art,
      fit: pvp ? "contain" : "cover",
      effect: "still",
    };
    box(
      "bannerHorizontalFade",
      "题笺晕染",
      pvp
        ? [0, coverHeight, pageWidth, bodyTop - coverHeight - 14]
        : [0, 0, pageWidth, illustrationHeight],
      pvp
        ? `linear-gradient(90deg,${theme.accent}14,${theme.accent}00 80%)`
        : `linear-gradient(90deg,${theme.paper} 2%,${theme.paper}f4 34%,${theme.paper}29 75%,${theme.paper}00)`,
      {},
      -50,
    );
    box(
      "bannerVerticalFade",
      "画幅淡边",
      [0, illustrationHeight - 91, pageWidth, 91],
      pvp
        ? "transparent"
        : `linear-gradient(180deg,${theme.paper}00,${theme.paper})`,
      {},
      -49,
    );
    if (pvp) {
      const height = Math.min(152, bodyTop - coverHeight - 14);
      mark(
        "titleMark",
        [pageWidth - inset - 174, coverHeight + 6, 174, height],
        pvp.titleMark ?? pvp.cornerMark ?? pvp.marks[0],
      );
    }
    box(
      "headingRule",
      "题签短线",
      [inset, sectionTop + sectionHeight / 2, 35, pvp ? 3 : 2],
      pvp && !section ? "transparent" : (pvp?.gold ?? theme.accent),
      {},
      -7,
    );
    text(
      "headingSection",
      "栏目",
      [inset + 49, sectionTop, sectionWidth, sectionHeight],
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
    return bodyTop;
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
    if (theme.pvp?.inkNumbers) paper.properties.meta!.pvpArtLayout = "ink";
    box(
      "paperBorder",
      "纸缘",
      [17, 18, pageWidth - 34, height - 36],
      "transparent",
      {
        stroke: theme.pvp ? "transparent" : theme.line,
        strokeWidth: 1,
        radius: 12,
      },
      -30,
    );
    box(
      "footerRule",
      "页尾细线",
      [inset, height - 32, bodyWidth, 1],
      theme.pvp ? "transparent" : theme.line,
      {},
      -8,
    );
    box(
      "footerPaper",
      "页尾笺记",
      [pageWidth / 2 - 18, height - 36, 36, 8],
      theme.pvp ? "transparent" : theme.paper,
      {},
      -7,
    );
    box(
      "footerDiamond",
      "页尾菱纹",
      [pageWidth / 2 - 3, height - 34, 6, 6],
      theme.pvp ? "transparent" : theme.accent,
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
  return {
    node,
    box,
    text,
    portrait,
    soul,
    mark,
    ornament,
    header,
    qr,
    section,
    withVisibility,
    fitText,
    finish,
    legacyDetails,
  };
}

export type Page = ReturnType<typeof linkedPage>;

function legacyBuildDetails(
  member: LinkedMember,
  showSpeed: boolean,
  expanded: boolean,
) {
  return [
    member.sets || member.twoPiece,
    showSpeed ? (member.speed ?? "") : "",
    ...(expanded
      ? [
          member.sets ? member.twoPiece : "",
          member.mainStats,
          member.metric,
          ...member.requirements
            .split("\n")
            .filter((value) => value !== member.speed),
        ]
      : []),
  ]
    .filter(Boolean)
    .join("\n");
}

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

// A pick is a pointer to the full build table. Prose and stat requirements
// belong there, especially when two candidates share one hand's width.
function pickSummary(
  member: LinkedMember,
  showSpeed: boolean,
  width: number,
  font: number,
) {
  const raw = (member.sets.trim() || member.twoPiece.trim()).replace(
    /\s*\n\s*/g,
    " / ",
  );
  const limit = Math.max(3, Math.floor(((width - 16) * 0.92) / font) * 2);
  const suit =
    textUnits(raw) > limit
      ? Array.from(raw)
          .slice(0, limit - 1)
          .join("") + "…"
      : raw;
  const speed = showSpeed
    ? member.speed
        ?.trim()
        .match(
          /^速度\s*([≥>=]?)\s*(\d+(?:\.\d+)?)(?:\s*[-~–—]\s*\d+(?:\.\d+)?)?$/,
        )
    : undefined;
  const floor = speed ? (speed[1] || "≥") + speed[2] : "";
  const speedLabel = floor && (width < 105 ? floor : "速度 " + floor);
  return [suit, speedLabel].filter(Boolean).join("\n");
}

function legacyNotice(
  c: Page,
  y: number,
  note: string,
  theme: LinkedTeamTheme,
) {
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
  showSpeed = true,
) {
  if (!group.members.length) return y;
  if (group.alternatives)
    return alternativeStrip(c, y, group, theme, showNames, showSpeed);
  const columnWidth = bodyWidth / Math.max(1, group.members.length);
  const avatarSize =
    (group.members.length > 6 ? 98 : 108) + (continuous ? 10 : 0);
  const detail = group.members.map((member) =>
    member.distinguishBuild
      ? c.legacyDetails
        ? legacyBuildDetails(member, showSpeed, true)
        : pickSummary(member, showSpeed, columnWidth - 16, continuous ? 22 : 19)
      : (continuous && member.asset.library === "onmyoji"
          ? ""
          : member.skills.trim()) ||
        member.sets.trim() ||
        member.twoPiece.trim(),
  );
  const nameWidth = columnWidth - 4;
  const names = group.members.map((member) => {
    return showNames ||
      member.missingPortrait ||
      member.asset.library !== "shikigami"
      ? member.name
      : "";
  });
  const nameSizes = names.map((name) =>
    oneLineSize(name, nameWidth, continuous ? 26 : 24, continuous ? 19 : 17),
  );
  const nameHeight = Math.max(
    0,
    ...names.map((name, index) =>
      name
        ? c.fitText(
            `member_${index}_name`,
            textHeight(name, nameWidth, nameSizes[index]),
          )
        : 0,
    ),
  );
  const detailSize = continuous ? 22 : 19;
  const detailHeights = detail.map((value, index) =>
    value
      ? c.fitText(
          `member_${index}_detail`,
          textHeight(value, columnWidth - 16, detailSize),
          0,
        )
      : 0,
  );
  const detailHeight = Math.max(0, ...detailHeights);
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
    c.withVisibility(detailHeights[index] > 0, () =>
      c.text(
        key + "_detail",
        member.skills.trim() ? "成员技能" : "成员御魂",
        [
          x + 8,
          y + avatarSize + 8 + nameHeight,
          columnWidth - 16,
          detailHeight || 1,
        ],
        detail[index],
        detailSize,
        {
          align: "center",
          color: theme.accent,
          weight: 610,
        },
      ),
    );
  });
  return y + avatarSize + nameHeight + detailHeight + 24;
}

function alternativeStrip(
  c: Page,
  top: number,
  group: LinkedGroup,
  theme: LinkedTeamTheme,
  showNames: boolean,
  showSpeed: boolean,
) {
  const columnWidth = bodyWidth / group.members.length;
  let bottom = top;
  group.members.forEach((primary, index) => {
    const slot = group.memberSlots![index];
    const left = inset + index * columnWidth;
    const alternatives = group.alternatives?.[String(slot)] ?? [];
    const picks = [{ ...primary, key: `member_${index}` }, ...alternatives];
    const handHeight = c.fitText(`hand_${slot}`, 29, 29);
    c.text(
      `hand_${slot}`,
      "翻牌手位",
      [left, top, columnWidth, handHeight],
      slot ? `${slot} 手` : "阴阳师",
      20,
      { align: "center", color: theme.accent, weight: 720 },
    );
    let y = top + handHeight + 6;
    const cellWidth = Math.min(134, columnWidth - 10);
    for (let offset = 0; offset < picks.length; offset += 2) {
      const row = picks.slice(offset, offset + 2);
      const labelWidth =
        row.length === 1 ? cellWidth : Math.min(102, (columnWidth - 14) / 2);
      const size =
        row.length === 1
          ? Math.min(106, labelWidth)
          : Math.min(90, labelWidth + 9);
      const center = left + columnWidth / 2;
      let rowHeight = 0;
      row.forEach((member, i) => {
        const x = center + (i - (row.length - 1) / 2) * labelWidth;
        const name =
          showNames || !slot || !member.asset.avatar ? member.name : "";
        const repeated = picks.some(
          (other) =>
            other !== member &&
            (member.asset.id
              ? other.asset.id === member.asset.id
              : other.name === member.name),
        );
        const details = slot
          ? !c.legacyDetails
            ? pickSummary(member, showSpeed, labelWidth, 17)
            : legacyBuildDetails(
                member,
                showSpeed,
                repeated || !!member.distinguishBuild,
              )
          : member.skills;
        const font = oneLineSize(name, labelWidth, 22, 17);
        const nameHeight = name
          ? c.fitText(member.key + "_name", textHeight(name, labelWidth, font))
          : 0;
        const detailHeight = details
          ? c.fitText(
              member.key + "_detail",
              textHeight(details, labelWidth, 17),
              0,
            )
          : 0;
        const portrait: Rect = [x - size / 2, y, size, size];
        if (!member.missingPortrait)
          c.portrait(member.key + "_portrait", member, portrait);
        else
          c.box(
            member.key + "_fallback",
            "候选头像底色",
            portrait,
            theme.tint,
            { radius: size / 2 },
          );
        c.text(
          member.key + "_name",
          "成员姓名",
          [x - labelWidth / 2, y + size + 6, labelWidth, nameHeight],
          name,
          font,
          { align: "center", weight: 710 },
        );
        c.withVisibility(detailHeight > 0, () =>
          c.text(
            member.key + "_detail",
            slot ? "候选配装" : "阴阳师技能",
            [
              x - labelWidth / 2,
              y + size + nameHeight + 9,
              labelWidth,
              detailHeight || 1,
            ],
            details,
            17,
            { align: "center", color: theme.accent, weight: 610 },
          ),
        );
        rowHeight = Math.max(rowHeight, size + nameHeight + detailHeight);
      });
      y += rowHeight + 19;
    }
    bottom = Math.max(bottom, y);
  });
  return bottom + 9;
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
  const { pvp } = theme;
  const gutter = 21;
  const badgeWidth = 124;
  const titleX = inset + badgeWidth + gutter;
  const titleWidth = bodyWidth - (titleX - inset) - gutter - (pvp ? 137 : 0);
  const titleHeight = Math.max(
    63,
    textHeight(group.title, titleWidth, 35) + 12,
  );
  const badgeHeight = pvp ? 63 : titleHeight;
  const badgeRect: Rect = [
    inset,
    y + (titleHeight - badgeHeight) / 2,
    badgeWidth,
    badgeHeight,
  ];
  c.box(
    "badge",
    "阵容序号底色",
    badgeRect,
    pvp
      ? `linear-gradient(${pvp.folded ? 105 : 90}deg,${theme.ink},${theme.banner} 95%,${pvp.gold} 95%)`
      : theme.banner,
    {
      radius: pvp ? (pvp.folded ? 0 : 11) : 5,
    },
  );
  c.text("number", "阵容序号", badgeRect, `阵容 ${number}`, 25, {
    align: "center",
    color: theme.bannerText,
    font: theme.font,
    weight: 760,
  });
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
  if (pvp) {
    const height = Math.min(118, titleHeight + 26);
    c.mark(
      "chapterMark",
      [
        pageWidth - inset - 154,
        y + (titleHeight + 26 - height) / 2,
        154,
        height,
      ],
      pvp.marks[(number - 1) % pvp.marks.length] ?? pvp.cornerMark,
    );
  }
  c.box(
    "headingRule",
    "阵容分隔线",
    pvp
      ? [inset, y, bodyWidth, titleHeight]
      : [inset, y + titleHeight + 8, bodyWidth, 1.5],
    pvp
      ? `linear-gradient(90deg,${theme.accent}1a,${theme.accent}00 76%)`
      : theme.line,
    {},
    pvp ? -13 : -12,
  );
  y += titleHeight + 36;

  y = memberStrip(c, y, group, theme, showNames, false, showSpeed);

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
  groups: LinkedGroup[],
  start: number,
  theme: LinkedTeamTheme,
  showNames: boolean,
) {
  const { pvp } = theme;
  const [first] = groups;
  c.section(first, "config");
  if (!first.members.length) {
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
    pvp ? theme.banner : theme.table,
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
  let number = start;
  const stripe = pvp ? `${theme.accent}0d` : theme.tint;
  const surface = pvp ? theme.paper : theme.surface;
  const rule = pvp ? "transparent" : theme.line;
  for (const group of groups) {
    c.section(group, "config");
    group.members.forEach((member, index) => {
      const row = `member_${index}`;
      const requirements = member.requirements || member.skills;
      // Retain short thresholds in their column; let longer guidance use
      // the width of the row rather than stretching every other cell.
      const short: string[] = [];
      const long: string[] = [];
      const requirementWidth = columns[6].width - 12;
      const maxHeight = textHeight("1\n2\n3\n4", requirementWidth, 22);
      for (const part of requirements.split("\n")) {
        if (
          !c.legacyDetails &&
          textHeight([...short, part].join("\n"), requirementWidth, 22) >
            maxHeight
        )
          long.push(part);
        else short.push(part);
      }
      const extra = long.join("　·　");
      const extraWidth = bodyWidth - 48;
      const extraHeight = extra ? textHeight(extra, extraWidth, 22) + 10 : 0;
      const striped = (pvp ? number - 1 : index) % 2 !== 0;
      const texts = [
        String(number++),
        member.name,
        member.sets,
        member.twoPiece.replace(/(?:加成)?两件套(?=\n|$)/g, ""),
        member.metric,
        mainStatLines(member.mainStats),
        short.join("\n") || (extra ? "见下行" : ""),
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
        [inset, y, bodyWidth, height + extraHeight],
        striped ? stripe : surface,
      );
      c.box(
        row + "_rule",
        "配装行底线",
        [inset, y + height + extraHeight, bodyWidth, 1],
        rule,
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
        if (key !== "name" || showNames || member.missingPortrait) {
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
      if (extra) {
        c.box(
          row + "_noteBand",
          "配装说明底色",
          [inset + 1, y, bodyWidth - 2, extraHeight],
          theme.tint,
          {},
          -6,
        );
        c.text(
          row + "_noteText",
          member.name + " · 配装说明",
          [inset + 24, y + 5, extraWidth, extraHeight - 10],
          extra,
          22,
          { color: theme.ink, weight: 565 },
        );
        y += extraHeight;
      }
    });
  }
  c.section(first, "config");
  x = inset;
  for (const { key, width } of columns) {
    c.box(
      "columnRule_" + key,
      "配装表列线",
      [x, top + headerHeight, 1, y - top - headerHeight],
      rule,
      {},
      -7,
    );
    x += width;
  }
  c.box(
    "tableBorder",
    "配装表右缘",
    [x - 1, top + headerHeight, 1, y - top - headerHeight],
    rule,
    {},
    -7,
  );
  return y + 1;
}

export function guideSkillRows(
  c: Page,
  y: number,
  groups: LinkedGroup[],
  theme: LinkedTeamTheme,
  showUse = true,
) {
  for (const group of groups) {
    c.section(group, "skill");
    const [member] = group.members;
    const left = inset + (member.missingPortrait ? 16 : 110);
    const width = pageWidth - inset - left - 16;
    const title = [member.name, member.skills].filter(Boolean).join("　");
    const titleHeight = c.fitText("detail", textHeight(title, width, 28));
    const sceneHeight = group.scene
      ? c.fitText("scene", textHeight(group.scene, width, 24), 0)
      : 0;
    const visibleSceneHeight = showUse ? sceneHeight : 0;
    const height = Math.max(94, titleHeight + visibleSceneHeight + 20);
    const top = y + (height - titleHeight - visibleSceneHeight) / 2;
    c.portrait("portrait", member, [inset + 15, y + (height - 72) / 2, 72, 72]);
    c.text("detail", "阴阳师技能", [left, top, width, titleHeight], title, 28, {
      weight: 710,
    });
    c.withVisibility(showUse && sceneHeight > 0, () =>
      c.text(
        "scene",
        "适用场景",
        [left, top + titleHeight, width, sceneHeight || 1],
        group.scene,
        24,
      ),
    );
    c.box(
      "rule",
      "技能分隔线",
      [inset, y + height - 1, bodyWidth, 1],
      theme.line,
    );
    y += height;
  }
  return y;
}

export function unresolvedRows(c: Page, y: number, groups: LinkedGroup[]) {
  for (const group of groups) {
    c.section(group, "unresolved");
    const h = c.fitText("text", textHeight(group.operation, bodyWidth, 26));
    c.text("text", "待核实", [inset, y, bodyWidth, h], group.operation, 26);
    y += h + 12;
  }
  return y;
}

export const BATTLES_PER_PAGE = 2;
export function createLinkedPages(
  result: LinkedResult,
  options: LinkedPageOptions,
): GraphDocument[] {
  const { showNames = true, showSpeed = true, qrImages, placeNode } = options;
  const theme = linkedTeamTheme(options.theme, options.pvpEdition);
  const title = cleanTeamText(options.title);
  const note = cleanTeamText(options.legacyNote);
  const pages: GraphDocument[] = [];
  for (
    let index = 0;
    index < result.battles.length;
    index += BATTLES_PER_PAGE
  ) {
    const groups = result.battles.slice(index, index + BATTLES_PER_PAGE);
    const c = linkedPage(theme, groups[0], placeNode, options.legacyDetails);
    const subsection =
      groups.length === 1
        ? `第 ${index + 1} 套`
        : `第 ${index + 1}–${index + 2} 套`;
    let y = c.header(
      title || "出战阵容",
      title ? `出战阵容 · ${subsection}` : subsection,
    );
    if (index === 0) y = legacyNotice(c, y, note, theme);
    groups.forEach((group, offset) => {
      if (offset) y += 32;
      c.section(group, "battle");
      y = battle(c, y, group, index + offset + 1, theme, showNames, showSpeed);
      y = c.qr(y, qrImages?.get(group));
    });
    pages.push(c.finish(`出战阵容 ${subsection}`, y));
  }

  let nextMember = 1;
  const configPages: LinkedGroup[][] = [];
  for (const group of result.configs) {
    if (!group.members.length && !options.showEmptyConfigs) continue;
    const page = configPages[configPages.length - 1];
    const used = page?.reduce((n, item) => n + item.members.length, 0) ?? 0;
    // Keep imported teams intact and start a new page for each editor group.
    const fits = options.legacyConfigPages
      ? used > 0 && used < 6
      : !group.startsGroup && page?.[0]?.textConfig && used < BUILD_GROUP_SIZE;
    if (group.textConfig && page && fits) page.push(group);
    else configPages.push([group]);
  }
  for (const groups of configPages) {
    const [group] = groups;
    const c = linkedPage(theme, group, placeNode, options.legacyDetails);
    const configTitle =
      (groups.length === 1 && !group.textConfig && group.title) || "式神配装";
    let y = c.header(configTitle, title ? `配装表 · ${title}` : "配装表");
    if (!pages.length) y = legacyNotice(c, y, note, theme);
    c.section(group, "config");
    y = configuration(c, y, groups, nextMember, theme, showNames);
    const image = qrImages?.get(group);
    y = c.qr(y, image);
    if (image && groups.length > 1) {
      const h = textHeight(group.title, bodyWidth, 24);
      c.text(
        "qrCaption",
        "阵容码标题",
        [inset, y, bodyWidth, h],
        group.title,
        24,
        {
          align: "center",
        },
      );
      y += h;
    }
    pages.push(c.finish(configTitle, y));
    nextMember += groups.reduce((n, item) => n + item.members.length, 0);
  }
  for (const [groups, section, render] of [
    [result.skills, "阴阳师技能", guideSkillRows],
    [result.unresolved, "待核实", unresolvedRows],
  ] as const) {
    if (!groups?.length) continue;
    for (let index = 0; index < groups.length; index += 8) {
      const batch = groups.slice(index, index + 8);
      const c = linkedPage(theme, batch[0], placeNode);
      let y = c.header(title || section, title ? section : "");
      if (!pages.length) y = legacyNotice(c, y, note, theme);
      y = render(c, y, batch, theme);
      pages.push(c.finish(section, y));
    }
  }
  return pages;
}
