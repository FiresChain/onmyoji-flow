import { themeLayout } from "@/configs/themePack";
import { sans, type Rect } from "@/configs/originals/card";
import { normalizePropertiesWithStyle } from "@/ts/nodeStyle";
import type { GraphDocument, GraphNode, NodeStyle } from "@/ts/schema";
import type { TeamTemplateData, TemplateBinding } from "@/types/teamTemplate";
import { linkedTeamTheme } from "./linkedTeamArt";
import { cleanTeamText } from "./teamCodeProjection";

const width = 1280;
const height = 720;
const titleWidth = 880;

// Budget more space for uppercase Latin text and full-width characters, and
// leave clearance for the renderer's padding and CJK font fallback.
const glyphWidth = (char: string) =>
  /\s/u.test(char) ? 0.38 : /[a-z0-9.,!|:]/u.test(char) ? 0.68 : 1.05;
const textWidth = (value: string) =>
  Array.from(value).reduce((total, char) => total + glyphWidth(char), 0);
const cleanLine = (value: unknown) =>
  cleanTeamText(value)
    .replace(
      /[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069\ud800-\udfff\ufffe\uffff]/gu,
      "",
    )
    .replace(/\s+/gu, " ")
    .trim();

function fitLine(value: string, lineWidth: number, max: number, min: number) {
  const budget = lineWidth - 22;
  const size = Math.min(max, Math.floor(budget / textWidth(value)));
  if (size >= min) return { value, size };
  let used = glyphWidth("…");
  let prefix = "";
  for (const char of value) {
    used += glyphWidth(char);
    if (used * min > budget) break;
    prefix += char;
  }
  return { value: `${prefix.trimEnd()}…`, size: min };
}

function coverTitle(value: string) {
  const units = textWidth(value);
  if (units * 96 <= titleWidth - 22) {
    return { ...fitLine(value, titleWidth, 150, 96), lineCount: 1 };
  }
  const chars = Array.from(value);
  const capacity = (titleWidth - 22) / 76;
  const target = Math.min(units / 2, capacity);
  let split = 0;
  let firstWidth = 0;
  while (split < chars.length) {
    const next = firstWidth + glyphWidth(chars[split]);
    if (next > target) break;
    firstWidth = next;
    split++;
  }
  for (let offset = 0; offset <= 4; offset++) {
    const boundary = [split - offset, split + offset].find(
      (at) =>
        at > 0 &&
        at < chars.length &&
        /[ ·｜|、：]/u.test(chars[at - 1]) &&
        textWidth(chars.slice(0, at).join("")) <= capacity,
    );
    if (boundary !== undefined) {
      split = boundary;
      break;
    }
  }
  const first = fitLine(
    chars.slice(0, split).join("").trim(),
    titleWidth,
    105,
    76,
  );
  const second = fitLine(
    chars.slice(split).join("").trim(),
    titleWidth,
    105,
    76,
  );
  return {
    value: `${first.value}\n${second.value}`,
    size: Math.min(first.size, second.size),
    lineCount: 2,
  };
}

export function createTeamVideoCover(
  data: TeamTemplateData,
  options: { theme: string; title?: string; subtitle?: string },
): GraphDocument {
  const graph: GraphDocument = { nodes: [], edges: [] };
  const theme = linkedTeamTheme(options.theme);
  const title = coverTitle(
    cleanLine(options.title) || cleanLine(data.teamName) || "出战阵容",
  );
  const subtitle = fitLine(cleanLine(options.subtitle), 786, 51, 34);
  const palace = themeLayout(options.theme) === "builtin-palace";
  const heroPaper = palace ? "#38150f" : theme.paper;
  const titleInk = palace ? theme.bannerText : theme.ink;
  const highlight = palace ? "#ffce8d" : theme.accent;

  function node(
    type: GraphNode["type"],
    label: string,
    bounds: Rect,
    zIndex: number,
    style: Partial<NodeStyle> = {},
    templateBinding: TemplateBinding = { kind: "fixed" },
  ) {
    const [left, top, w, h] = bounds;
    const item: GraphNode = {
      id: crypto.randomUUID(),
      type,
      x: left + w / 2,
      y: top + h / 2,
      width: w,
      height: h,
      zIndex,
      properties: normalizePropertiesWithStyle({
        meta: { name: label, visible: true },
        templateBinding,
        style: {
          width: w,
          height: h,
          fill: "transparent",
          stroke: "transparent",
          strokeWidth: 0,
          radius: 0,
          shadow: { color: "transparent" },
          ...style,
        },
      }),
    };
    graph.nodes.push(item);
    return item;
  }

  function box(
    label: string,
    bounds: Rect,
    fill: string,
    zIndex: number,
    radius = 0,
  ) {
    const item = node("vectorNode", label, bounds, zIndex, { fill, radius });
    item.properties.vector = {
      kind: "rect",
      tileWidth: bounds[2],
      tileHeight: bounds[3],
      fill: "transparent",
      stroke: "none",
      strokeWidth: 0,
    };
    return item;
  }

  function text(
    label: string,
    bounds: Rect,
    value: string,
    size: number,
    color: string,
    {
      binding,
      align = "left",
      weight = 800,
    }: {
      binding?: TemplateBinding;
      align?: "left" | "center";
      weight?: number;
    } = {},
  ) {
    const item = node(
      "textNode",
      label,
      bounds,
      20,
      {
        textStyle: {
          fontFamily: sans,
          fontSize: size,
          color,
          fontWeight: weight,
          lineHeight: 1.05,
          align,
          verticalAlign: "middle",
        },
      },
      binding,
    );
    item.properties.text = { content: value, rich: false };
    return item;
  }

  const paper = box(
    "视频封面 · 底纸",
    [0, 0, width, height],
    theme.paper,
    -30000,
  );
  paper.id = `videoCover_${paper.id}`;
  const art = node("imageNode", theme.artName, [0, 0, width, 462], -60);
  art.properties.image = { url: theme.art, fit: "cover", effect: "still" };
  box(
    "题图渐隐",
    [0, 0, width, 462],
    `linear-gradient(90deg,${heroPaper} 2%,${heroPaper}f5 32%,${heroPaper}df 53%,${heroPaper}66 73%,${heroPaper}00 90%)`,
    -50,
  );
  box(
    "阵容托底",
    [0, 345, width, 375],
    `linear-gradient(180deg,${theme.paper}00 0%,${theme.paper} 31%,${theme.surface} 100%)`,
    -40,
  );

  // The text node's CJK line box may be taller than its CSS line height.
  // Leave room for glyph descent and the editor padding in the actual PNG.
  const titleHeight = Math.ceil(title.size * 1.22 * title.lineCount) + 24;
  const subtitleHeight = subtitle.value
    ? Math.ceil(subtitle.size * 1.22) + 20
    : 0;
  const titleTop = 205 - Math.floor((titleHeight + subtitleHeight) / 2);
  box("封面题签", [76, titleTop - 18, 77, 8], highlight, -10, 4);
  text(
    "封面标题",
    [68, titleTop, titleWidth, titleHeight],
    title.value,
    title.size,
    titleInk,
    {
      binding: { kind: "text", field: "teamName" },
      weight: 900,
    },
  );
  if (subtitle.value) {
    text(
      "封面副标题",
      [68, titleTop + titleHeight, 786, subtitleHeight],
      subtitle.value,
      subtitle.size,
      highlight,
    );
  }

  const members = data.members
    .slice(0, 7)
    .flatMap((member, slot) =>
      member.occupied && member.main ? [{ slot, asset: member.main }] : [],
    );
  const column = Math.min(190, 1148 / Math.max(1, members.length));
  const rowLeft = (width - members.length * column) / 2;
  const diameter = Math.min(156, column - 12);
  if (members.length) {
    box("阵容分隔线", [70, 396, 1140, 3], theme.line, -5);
  }
  members.forEach(({ asset, slot }, index) => {
    const center = rowLeft + (index + 0.5) * column;
    const label = cleanLine(asset.name) || (slot ? `式神 ${slot}` : "阴阳师");
    const avatar = node(
      "assetSelector",
      `${label}头像`,
      [center - diameter / 2, 422, diameter, diameter],
      5,
      {
        fill: theme.tint,
        stroke: slot ? theme.line : theme.accent,
        strokeWidth: slot ? 3 : 5,
        radius: diameter / 2,
      },
      { kind: "asset", role: "main", slot, index: 0 },
    );
    avatar.properties.assetLibrary = asset.library;
    avatar.properties.selectedAsset = { ...asset };
    const name = fitLine(label, column, 36, 22);
    const caption = text(
      `${label}名称`,
      [center - column / 2, 578, column, 54],
      name.value,
      name.size,
      theme.ink,
      {
        binding: { kind: "assetName", ownerId: avatar.id },
        align: "center",
      },
    );
    caption.properties.meta!.assetNameOwnerId = avatar.id;
    avatar.properties.assetName = {
      visible: true,
      labelNodeId: caption.id,
      offsetX: 0,
      offsetY: 605 - (422 + diameter),
      lastSyncedAssetName: asset.name || "",
    };
  });
  return graph;
}
