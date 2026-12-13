import type { GraphDocument, GraphNode, ImageEffect } from "@/ts/schema";
import { normalizeNodeStyle } from "@/ts/nodeStyle";
import type {
  DisplayBinding,
  DisplayField,
  GuidePresentation,
  TemplateBinding,
} from "@/types/teamTemplate";
import { captureTeamTemplate } from "@/utils/teamTemplate";

export const sans =
  '"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif';
export const serif = '"Songti SC","Noto Serif CJK SC",STSong,SimSun,serif';
export const kai = '"Kaiti SC",STKaiti,KaiTi,"Songti SC",serif';
export type Rect = readonly [
  left: number,
  top: number,
  width: number,
  height: number,
];
type Paint = {
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  radius?: number;
  opacity?: number;
  z?: number;
};
type TypeOptions = Paint & {
  binding?: TemplateBinding;
  weight?: number;
  align?: "left" | "center" | "right";
  vertical?: "top" | "middle" | "bottom";
  font?: string;
  line?: number;
};

export function field(
  field: DisplayField,
  slot?: number,
  prefix?: string,
  suffix?: string,
): DisplayBinding {
  return {
    kind: "display",
    field,
    ...(slot === undefined ? {} : { slot }),
    ...(prefix ? { prefix } : {}),
    ...(suffix ? { suffix } : {}),
  };
}

// Drawing helpers for this collection only. Every call emits standard v1
// graph nodes; importing a saved design does not depend on this module.
export function card(
  id: string,
  title: string,
  width: number,
  height: number,
  fill: string,
) {
  const graph: GraphDocument = { nodes: [], edges: [] };
  const members: GraphNode[] = [];
  function node(
    type: GraphNode["type"],
    name: string,
    rect: Rect,
    paint: Paint,
    z: number,
    binding: TemplateBinding = { kind: "fixed" },
  ) {
    const [x, y, w, h] = rect;
    const item: GraphNode = {
      id: id + "-" + graph.nodes.length,
      type,
      x: x + w / 2,
      y: y + h / 2,
      zIndex: paint.z ?? z,
      properties: {
        meta: { name, visible: true },
        templateBinding: binding,
        style: normalizeNodeStyle({
          width: w,
          height: h,
          fill: paint.fill ?? "transparent",
          stroke: paint.stroke ?? "transparent",
          strokeWidth: paint.strokeWidth ?? 0,
          radius: paint.radius ?? 0,
          opacity: paint.opacity ?? 1,
          shadow: { color: "transparent" },
        }),
      },
    };
    graph.nodes.push(item);
    return item;
  }
  function box(name: string, rect: Rect, color: string, opts: Paint = {}) {
    const n = node("vectorNode", name, rect, { ...opts, fill: color }, -10);
    n.properties.vector = {
      kind: "rect",
      tileWidth: rect[2],
      tileHeight: rect[3],
      fill: "transparent",
      stroke: "none",
      strokeWidth: 0,
    };
    return n;
  }
  function art(name: string, rect: Rect, svg: string, z = -5) {
    const n = node("vectorNode", name, rect, {}, z);
    n.properties.vector = {
      kind: "svg",
      tileWidth: rect[2],
      tileHeight: rect[3],
      // LogicFlow sets a stroke on its parent SVG. Isolate decorative fills
      // so canvas exports match the preview, including hairline details.
      svgContent:
        '<g stroke="none">' + svg.trim().replace(/>\s+</g, "><") + "</g>",
    };
    return n;
  }
  // A frame is selectable at the rim. Its transparent center should not
  // block the artwork or make the image settings inaccessible.
  function frame(item: GraphNode) {
    if (item.properties.vector) item.properties.vector.frameOnly = true;
  }
  // Keep the landscape replaceable independently of the title and the team.
  function illustration(
    name: string,
    rect: Rect,
    url: string,
    effect: ImageEffect,
    z = -22,
  ) {
    const n = node("imageNode", name, rect, {}, z);
    n.properties.image = { url, fit: "cover", effect };
    return n;
  }
  function text(
    name: string,
    rect: Rect,
    value: string,
    size: number,
    color: string,
    o: TypeOptions = {},
  ) {
    const n = node("textNode", name, rect, o, 10, o.binding);
    n.properties.text = { content: value, rich: false };
    n.properties.style.textStyle = {
      color,
      fontSize: size,
      fontWeight: o.weight ?? 650,
      fontFamily: o.font ?? sans,
      align: o.align ?? "left",
      verticalAlign: o.vertical ?? "middle",
      lineHeight: o.line ?? 1.2,
    };
    return n;
  }
  function asset(
    slot: number,
    index: number,
    role: "yuhun" | "main",
    rect: Rect,
    o: Paint = {},
  ) {
    const library = role === "yuhun" ? "yuhun" : slot ? "shikigami" : "onmyoji";
    const label =
      (slot ? "式神 " + slot : "阴阳师") +
      (role === "main" ? "头像" : "御魂 " + (index + 1));
    const n = node(
      "assetSelector",
      label,
      rect,
      { fill: "#fff", radius: Math.min(rect[2], rect[3]) / 2, ...o },
      5,
      { kind: "asset", slot, index, role },
    );
    n.properties.assetLibrary = library;
    n.properties.assetName = { visible: false };
    return n;
  }
  function qr(rect: Rect) {
    const n = node("imageNode", "阵容二维码", rect, { fill: "#fff" }, 8, {
      kind: "teamQr",
    });
    n.properties.image = { url: "", fit: "contain" };
    return n;
  }
  function group(name: string, rect: Rect, parts: GraphNode[], slot?: number) {
    const team = slot === undefined;
    const n = node(
      "dynamic-group",
      name,
      rect,
      {},
      team ? -200 : -100,
      team ? { kind: "team" } : { kind: "member", slot },
    );
    n.children = n.properties.children = parts.map((item) => item.id);
    n.properties.groupMeta = {
      version: 1,
      groupKind: team ? "team" : "shikigami",
      groupName: name,
      ruleEnabled: !team && slot !== 0,
      ruleScope: team
        ? ["team-shikigami", "team-yuhun", "team-shikigami-yuhun"]
        : ["shikigami-yuhun", "shikigami-shikigami"],
    };
    for (const item of parts) {
      item.properties.meta!.groupId = n.id;
      if (!team) item.properties.templateScope = { kind: "member", slot };
    }
    return n;
  }
  function member(slot: number, rect: Rect, draw: () => void) {
    const start = graph.nodes.length;
    draw();
    const n = group(
      slot ? "式神 " + slot : "阴阳师",
      rect,
      graph.nodes.slice(start),
      slot,
    );
    members.push(n);
    return n;
  }
  function finish(preferences: GuidePresentation) {
    const l = Math.min(
        ...members.map((n) => n.x! - n.properties.style.width / 2),
      ),
      t = Math.min(...members.map((n) => n.y! - n.properties.style.height / 2));
    const r = Math.max(
        ...members.map((n) => n.x! + n.properties.style.width / 2),
      ),
      b = Math.max(...members.map((n) => n.y! + n.properties.style.height / 2));
    group("阵容", [l, t, r - l, b - t], members);
    return captureTeamTemplate(
      title,
      graph,
      [],
      id,
      { mode: "expanded" },
      preferences,
    );
  }
  box("底纸", [0, 0, width, height], fill, { z: -30000 });
  return {
    box,
    art,
    illustration,
    frame,
    text,
    qr,
    member,
    finish,
    portrait: (slot: number, rect: Rect, o?: Paint) =>
      asset(slot, 0, "main", rect, o),
    soul: (slot: number, index: number, rect: Rect, o?: Paint) =>
      asset(slot, index, "yuhun", rect, o),
  };
}
