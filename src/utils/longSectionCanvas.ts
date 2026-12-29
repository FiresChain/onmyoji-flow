import type LogicFlow from "@logicflow/core";
import type { GraphDocument, GraphNode, NodeMeta } from "@/ts/schema";
import {
  guideHeightLimit,
  type AuthorField,
  longTextKeys,
  type DojoProject,
  type LongSection,
} from "@/types/dojo";
import { refreshResizedAnchors } from "./nodeGeometry";
import { bounds } from "./teamCardLayout";

export const prefaceId = "dojo_long_page_prefaceText";
export const footerId = "dojo_long_page_footer";
export const authorAvatarId = "dojo_long_page_authorAvatar";
export const coverImageId = "dojo_long_page_illustration";
export function isDojoCover(id: string, meta?: NodeMeta) {
  return (
    id === coverImageId ||
    (!!meta?.dojoShared &&
      id.startsWith("dojo_") &&
      id.endsWith("_page_illustration"))
  );
}
export const coverChangedEvent = "flow:long-cover-change";
export const measureSectionEvent = "flow:measure-long-text";
export const textOverflowEvent = "flow:collect-text-overflows";
export const sectionResizeEvent = "flow:long-text-resize";
export const setLongMinimumEvent = "flow:long-text-minimum";
export type LongTextOverflow = { id: string; name: string; excerpt: string };
// The graph must be attached and its Vue nodes must have finished rendering.
export function collectTextOverflows(lf: LogicFlow): LongTextOverflow[] {
  const overflows: LongTextOverflow[] = [];
  lf.graphModel?.eventCenter?.emit(textOverflowEvent, { overflows });
  return overflows;
}

export function renderedTextExceedsFrame(el: HTMLElement, height: number) {
  const frame = el.closest("foreignObject");
  const transform = frame?.getScreenCTM?.();
  // Axis-aligned range rectangles cannot describe rotated lines. Use layout
  // dimensions for those boxes, which are unaffected by canvas transforms.
  if (!frame || !transform || transform.b || transform.c)
    return (
      el.scrollHeight > Math.min(el.clientHeight, height) + 1 ||
      el.scrollWidth > el.clientWidth + 1
    );

  const clip = frame.getBoundingClientRect();
  const content = el.getBoundingClientRect();
  const left = Math.max(clip.left, content.left) - Math.abs(transform.a);
  const right = Math.min(clip.right, content.right) + Math.abs(transform.a);
  const top = Math.max(clip.top, content.top) - Math.abs(transform.d);
  const bottom = Math.min(clip.bottom, content.bottom) + Math.abs(transform.d);
  const doc = el.ownerDocument;
  const walker = doc.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const range = doc.createRange();
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const value = node.nodeValue ?? "";
    const start = value.search(/[^\s\u200b]/u);
    if (start < 0) continue;
    range.setStart(node, start);
    range.setEnd(node, value.replace(/[\s\u200b]+$/u, "").length);
    // Measure text runs, so blank paragraphs and padding do not raise issues.
    for (const rect of range.getClientRects()) {
      if (
        rect.width &&
        (rect.left < left ||
          rect.right > right ||
          rect.top < top ||
          rect.bottom > bottom)
      )
        return true;
    }
  }
  return false;
}

export const finishLongTextEvent = "flow:finish-long-text";
export function longBodyText(
  id: string,
  meta?: NodeMeta,
): true | "optional" | undefined {
  if (!meta?.dojoEntryId || !id.startsWith("dojo_")) return;
  if (meta.longBodyText) return meta.longBodyText;
  // Older drawings have stable IDs, but no row measurement tags.
  if (
    /_(?:operation|speed|requirements|twoPiece|qrCaption|skill_scene|teams)$/.test(
      id,
    ) ||
    (id.endsWith("_scene") && meta.name === "适用")
  )
    return "optional";
  if (
    /_(?:battle|config|skill|unresolved|page_skill|page_tableHeading)_/.test(id)
  )
    return true;
}
export function emptyLongText(text?: { content?: string; rich?: boolean }) {
  const content = text?.content ?? "";
  return !(
    text?.rich ? content.replace(/<[^>]*>|&nbsp;|&#160;/gi, "") : content
  ).replace(/[\s\u200b]/g, "");
}
export function longTextKey(id: string) {
  if (id === prefaceId) return "prefaceText";
  return longTextKeys.find((key) => id === "dojo_long_page_" + key);
}

export function longMinimum(meta?: NodeMeta) {
  const h = meta?.longMinHeight;
  return typeof h === "number" && h > 0 && h <= guideHeightLimit ? h : 0;
}

// A resize handle has already moved the node when the editor receives the
// event. Merge from the original centre and the generated row height. Preserve
// the new horizontal geometry and the user's independent position adjustments.
export function beforeLongResize(
  previous: GraphDocument,
  live: GraphDocument,
  target: { id: string; y?: number },
) {
  const base = previous.nodes.find((n) => n.id === target.id);
  if (!base) return live;
  const height = base.properties.style.height;
  return {
    ...live,
    nodes: live.nodes.map((n) =>
      n.id !== target.id
        ? n
        : {
            ...n,
            y: target.y ?? n.y,
            height,
            properties: {
              ...n.properties,
              height,
              style: { ...n.properties.style, height },
            },
          },
    ),
  };
}
export function optionalTextDetail(id: string) {
  if (id === "dojo_long_page_authorName") return "authorName";
  if (id === "dojo_long_page_authorBio") return "authorBio";
  if (id === "dojo_long_page_heading") return "title";
  if (id === "dojo_long_page_counts") return "counts";
}
export function collapsibleLongText(id: string, meta?: NodeMeta) {
  return (
    id === prefaceId ||
    id === footerId ||
    !!optionalTextDetail(id) ||
    longBodyText(id, meta) === "optional"
  );
}
export function longTextHeight(id: string, height: number) {
  const key = longTextKey(id);
  if (key === "authorName" || key === "authorBio")
    return Math.max(key === "authorName" ? 60 : 50, Math.ceil(height) + 2);
  const min =
    key === "prefaceText" || key === "footer"
      ? 53
      : key === "counts"
        ? 60
        : !key || key === "heading"
          ? 1
          : 84;
  return Math.max(min, Math.ceil(height) + 2);
}

export function savedLongHeight(project: DojoProject, id: string) {
  const key = longTextKey(id);
  return key === "prefaceText"
    ? project.prefaceHeight
    : key
      ? project.longTextHeights?.[key]
      : project.longBodyHeights?.[id];
}

export function withLongHeight(
  project: DojoProject,
  id: string,
  height: number,
): DojoProject {
  const key = longTextKey(id);
  const detail = optionalTextDetail(id);
  if (height === 0 && detail && key && key !== "prefaceText") {
    const remaining = { ...project.longTextHeights };
    delete remaining[key];
    return {
      ...project,
      longDetails: { ...project.longDetails, [detail]: false },
      longTextHeights: remaining,
    };
  }
  if (key === "footer" && !height) {
    const remaining = { ...project.longTextHeights };
    delete remaining.footer;
    return {
      ...project,
      longSections: { ...project.longSections, footer: false },
      longTextHeights: remaining,
    };
  }
  if (key === "prefaceText")
    return height === 0
      ? {
          ...project,
          longSections: { ...project.longSections, preface: false },
          prefaceHeight: undefined,
        }
      : { ...project, prefaceHeight: height };
  return key
    ? {
        ...project,
        longTextHeights: { ...project.longTextHeights, [key]: height },
      }
    : {
        ...project,
        longBodyHeights: { ...project.longBodyHeights, [id]: height },
      };
}

// A cleared canvas note is an override, not an instruction to keep a *new*
// note from the guide editor hidden forever. Ignore theme changes in rich text.
export function changedLongSources(
  previous: GraphDocument,
  live: GraphDocument,
  proposal: GraphDocument,
  heights: Record<string, number>,
) {
  const before = new Map(previous.nodes.map((n) => [n.id, n]));
  const current = new Map(live.nodes.map((n) => [n.id, n]));
  const source = (n: GraphNode) => {
    const text = n.properties.text;
    return text?.rich ? text.content.replace(/<[^>]*>/g, "") : text?.content;
  };
  const reset = new Set<string>();
  for (const node of proposal.nodes) {
    const { id } = node;
    if (heights[id] === undefined || !node.properties.meta?.longBodyText)
      continue;
    const old = before.get(id);
    if (!old || source(old) === source(node)) continue;
    const edited = current.get(id)?.properties.text;
    if (
      (heights[id] === 0 && emptyLongText(edited)) ||
      (edited?.content === old.properties.text?.content &&
        edited?.rich === old.properties.text?.rich)
    )
      reset.add(id);
  }
  return reset;
}
export type SectionTarget = LongSection | "codes" | AuthorField;

const anchors: Record<SectionTarget, string> = {
  cover: "illustration",
  description: "heading",
  author: "authorName",
  authorAvatar: "authorAvatar",
  authorName: "authorName",
  authorBio: "authorBio",
  preface: "prefaceText",
  lineups: "lineups",
  builds: "builds",
  skills: "skills",
  codes: "codes",
  footer: "footer",
};

// Use stable IDs for drawings saved before the section metadata existed.
// Frame the beginning of a long section, not its complete bounding box.
export function longSectionTarget(nodes: GraphNode[], section: SectionTarget) {
  const visible = nodes.filter((n) => n.properties.meta?.visible !== false);
  const paper = visible.find((n) => n.id.startsWith("linkedPaper_long_dojo_"));
  if (!paper) return;
  const primary = visible.find(
    (n) => n.id === "dojo_long_page_" + anchors[section],
  );
  const region = visible.filter(
    (n) => n.properties.meta?.longSection === section,
  );
  const target =
    primary ??
    region.find((n) => n.type === "textNode" || n.type === "assetSelector") ??
    region[0];
  if (!target) return;
  const page = bounds({ nodes: [paper], edges: [] });
  const start = bounds({ nodes: [target], edges: [] });
  if (!page || !start) return;
  const top = Math.max(
    page.top,
    start.top - (section === "preface" ? 100 : 55),
  );
  return {
    id: target.id,
    box: {
      left: page.left,
      right: page.right,
      top,
      bottom: Math.min(
        page.bottom,
        Math.max(
          start.bottom + 80,
          top +
            (section === "preface" ||
            target.properties.meta?.longSection === "author" ||
            section === "description" ||
            section === "cover"
              ? 620
              : 1060),
        ),
      ),
    },
  };
}

// During a text edit, keep the existing LogicFlow models and Quill selection.
// All geometry still comes from the same validated three-way layout merge.
export function applyLongTextGeometry(
  lf: LogicFlow,
  live: GraphDocument,
  next: GraphDocument,
) {
  const before = new Map(live.nodes.map((n) => [n.id, n]));
  if (
    before.size !== next.nodes.length ||
    next.nodes.some((n) => !before.has(n.id))
  )
    throw new Error(
      "当前版式的图层已变化，已保留文字和原排版。请在出图预设中重新选择版式。",
    );
  const shifts = new Map<number, string[]>();
  for (const node of next.nodes) {
    const old = before.get(node.id);
    if (!old || old.y == null || node.y == null) continue;
    // Unrelated native shapes (including old ellipses) may have no style
    // record at all. They are not owned by the generated page.
    if (!old.properties.style || !node.properties.style) continue;
    const dy = node.y - old.y;
    if (dy) {
      if (!shifts.has(dy)) shifts.set(dy, []);
      shifts.get(dy)!.push(node.id);
    }
    const height = node.properties.style.height;
    const metaChanged =
      old.properties.meta?.visible !== node.properties.meta?.visible ||
      longMinimum(old.properties.meta) !== longMinimum(node.properties.meta);
    if (
      old.properties.style.height === height &&
      old.properties.style.width === node.properties.style.width &&
      !metaChanged &&
      ((old.properties as { height?: number }).height ?? height) === height
    )
      continue;
    const model = lf.getNodeModelById(node.id);
    if (!model) continue;
    model.height = height;
    lf.setProperties(node.id, {
      height,
      ...(metaChanged ? { meta: node.properties.meta } : {}),
      style: node.properties.style,
      ...(node.properties.vector ? { vector: node.properties.vector } : {}),
    });
  }
  for (const [dy, ids] of shifts) lf.graphModel.moveNodes(ids, 0, dy);
  refreshResizedAnchors(lf, live, next);
}
