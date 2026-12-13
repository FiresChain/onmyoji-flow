import type { GraphDocument, GraphNode } from "@/ts/schema";
import type { GuideRules, GuideSection } from "@/types/teamTemplate";
import { isCritLabel } from "./guidePhrases";
import { createTextMeasure, textHeight } from "./guideContent";

// The named paper and section dividers are local to this design. Their names
// survive ID remapping on import, including when a user captures one card.
const part = (node: GraphNode) => node.properties.meta?.name;
export const isBrief = (graph: GraphDocument) =>
  graph.nodes.some((n) => part(n) === "速览底纸" && n.type === "vectorNode");

const visible = (n?: GraphNode) => !!n && n.properties.meta?.visible !== false;
const style = (n: GraphNode) => n.properties.style;
const top = (n: GraphNode) => n.y! - style(n).height / 2;
const left = (n: GraphNode) => n.x! - style(n).width / 2;
const threshold = /≥\s*\d/u;
const setHeight = (n: GraphNode, t: number, h: number) => {
  style(n).height = h;
  n.y = t + h / 2;
};

export function layoutBrief(
  graph: GraphDocument,
  focus = false,
  rules?: GuideRules,
) {
  const nodes = graph.nodes;
  const byName = (name: string) => nodes.find((n) => part(n) === name);
  const paper = byName("速览底纸"),
    speed = byName("配速内容"),
    band = byName("配速底色");
  const qr = byName("阵容原码"),
    footer = byName("说明底色");
  const team = nodes.find((n) => n.properties.templateBinding?.kind === "team");
  if (!paper) return;
  const measure = createTextMeasure();
  try {
    const height = (node: GraphNode) => textHeight(node, measure) + 2;
    const toggle = (n: GraphNode | undefined, show: boolean) => {
      if (n) n.properties.meta = { ...n.properties.meta, visible: show };
    };
    // A captured card may have its speed band anywhere in the body. Only the
    // paper is a stable origin for the title and the sections below it.
    const paperTop = top(paper);
    let cursor = paperTop + 128 + (visible(speed) ? 0 : 8);
    const speedLabel = byName("配速标题");
    const placeSpeed = () => {
      toggle(band, visible(speed));
      toggle(speedLabel, visible(speed));
      if (!speed || !visible(speed)) return;
      const h = Math.max(54, height(speed));
      setHeight(speed, cursor + 9, h);
      if (band) setHeight(band, cursor, h + 18);
      if (speedLabel) speedLabel.y = cursor + 35;
      cursor += h + 26;
    };
    const summary = nodes.find((n) => {
      const b = n.properties.templateBinding;
      return b?.kind === "guide" && b.field === "summary" && !b.decoration;
    });
    const heading = byName("全队要点标题");
    const placeSummary = () => {
      toggle(heading, visible(summary));
      if (!summary || !visible(summary)) return;
      if (heading) heading.y = cursor + 40;
      const h = height(summary);
      setHeight(summary, cursor + (heading ? 67 : 10), h);
      cursor = top(summary) + h + 20;
    };
    const placeMembers = () => {
      const groupTop = cursor;
      const groups = nodes
        .filter((n) => n.properties.templateBinding?.kind === "member")
        .sort((a, b) => a.y! - b.y!);
      for (const group of groups) {
        const row = nodes.filter(
          (n) => n.properties.meta?.groupId === group.id,
        );
        if (!visible(group)) {
          for (const n of row) toggle(n, false);
          continue;
        }
        const line = row.find((n) => part(n) === "成员分隔");
        const b = group.properties.templateBinding;
        const isOnmyoji = b?.kind === "member" && b.slot === 0;
        let rowHeight = isOnmyoji ? 114 : 152;
        // Validation can enlarge the group around its skill text. The onmyoji
        // row has a fixed height, so its divider still marks the real row end.
        const rowTop = isOnmyoji && line ? line.y! + 1 - rowHeight : top(group);
        const offset = cursor - rowTop;
        for (const n of row) n.y! += offset;
        const field = (key: string) =>
          row.find((n) => {
            const binding = n.properties.templateBinding;
            return binding?.kind === "memberText" && binding.field === key;
          });
        const metric = field("metric"),
          stats = field("mainStats");
        if (rules?.highlight) {
          for (const item of row) {
            const { templateBinding, text } = item.properties;
            if (
              templateBinding?.kind === "memberText" &&
              visible(item) &&
              text &&
              !text.rich &&
              (templateBinding.field === "ranges" ||
                templateBinding.field === "highestStat" ||
                (templateBinding.field === "metric" &&
                  threshold.test(text.content)))
            ) {
              const textStyle = (style(item).textStyle ??= {});
              textStyle.color = rules.highlight;
            }
          }
        }
        // Re-captured cards may already have the compact layout. Restore only
        // the preset's aligned positions before making a different projection.
        if (
          metric &&
          part(metric) === "面板指标" &&
          left(metric) === left(paper) + 725 &&
          style(metric).width === 200
        ) {
          metric.x = left(paper) + 490;
          metric.y = cursor + 107;
          if (style(metric).textStyle) style(metric).textStyle!.align = "left";
        }
        for (const item of [stats, field("speed")]) {
          if (item && Math.abs(item.y! - cursor - 76) < 1) item.y = cursor + 46;
        }
        const sets = field("sets");
        const icons = row
          .filter((n) => {
            const binding = n.properties.templateBinding;
            return (
              binding?.kind === "asset" &&
              binding.role === "yuhun" &&
              visible(n)
            );
          })
          .sort((a, b) => a.x! - b.x!);
        if (sets && visible(sets)) {
          const anchor = row.find(
            (n) => n.properties.templateBinding?.kind === "assetName",
          );
          if (anchor) {
            const x = icons.length
              ? Math.max(...icons.map((n) => n.x! + style(n).width / 2)) + 2
              : left(anchor);
            const end = left(anchor) + style(anchor).width;
            style(sets).width = Math.max(110, end - x);
            sets.x = x + style(sets).width / 2;
          }
          // Preserve set boundaries. Fit a four-character name beside the icons
          // instead of leaving a single character on its own line.
          const content = sets.properties.text;
          if (content && !content.rich && style(sets).textStyle?.fontSize) {
            const longest = Math.max(
              ...content.content.split(/\n|\//).map((word) => word.length),
            );
            const size = Math.floor(
              (style(sets).width - 16) / Math.max(1, longest),
            );
            style(sets).textStyle!.fontSize = Math.min(
              style(sets).textStyle!.fontSize!,
              Math.max(21, size),
            );
          }
          const h = Math.max(50, height(sets));
          setHeight(sets, top(sets), h);
          rowHeight = Math.max(rowHeight, top(sets) - cursor + h + 12);
        }
        const ranges = field("ranges");
        if (ranges && visible(ranges)) {
          const highest = field("highestStat");
          // A numeric interval needs the whole space next to the metric. If
          // both the metric and highest-stat label are present, give it a row.
          const label = ranges.properties.text?.content ?? "";
          const detailed = !isCritLabel(label);
          const nextLine = detailed && visible(highest);
          const x = left(paper) + (nextLine || !visible(metric) ? 390 : 590);
          const right = left(ranges) + style(ranges).width;
          if (
            !detailed &&
            right === left(paper) + 925 &&
            [335, 535].includes(style(ranges).width)
          ) {
            style(ranges).width = 150;
            ranges.x = right - 75;
          }
          if (detailed && right > x) {
            style(ranges).width = right - x;
            ranges.x = (x + right) / 2;
          }
          const h = Math.max(49, height(ranges));
          setHeight(ranges, nextLine ? cursor + 128 : cursor + 79, h);
          rowHeight = Math.max(rowHeight, top(ranges) - cursor + h + 15);
        }
        const bonus = field("bonus");
        if (bonus && visible(bonus)) {
          const h = Math.max(48, height(bonus));
          const after = visible(ranges)
            ? top(ranges!) + style(ranges!).height
            : cursor + 130;
          setHeight(bonus, Math.max(cursor + 128, after - 4), h);
          rowHeight = Math.max(rowHeight, top(bonus) - cursor + h + 12);
        }
        // If the member has no speed or secondary requirements in their row,
        // use the free space for the scoring objective.
        if (
          focus &&
          metric &&
          part(metric) === "面板指标" &&
          visible(metric) &&
          !["speed", "highestStat", "ranges", "bonus"].some((key) =>
            visible(field(key)),
          ) &&
          left(metric) === left(paper) + 390 &&
          style(metric).width === 200
        ) {
          metric.x = left(paper) + 825;
          metric.y = cursor + rowHeight / 2;
          if (style(metric).textStyle) style(metric).textStyle!.align = "right";
          if (stats && visible(stats)) stats.y = cursor + rowHeight / 2;
        }
        // Once panel details have moved to the summary there is just one line
        // on the right. Align it with the portrait rather than an empty line.
        if (
          b?.kind === "member" &&
          b.slot &&
          !["ranges", "metric", "highestStat", "bonus"].some((key) =>
            visible(field(key)),
          )
        ) {
          for (const key of ["mainStats", "speed"]) {
            const item = field(key);
            if (item && visible(item)) item.y = cursor + rowHeight / 2;
          }
        }
        if (line) line.y = cursor + rowHeight - 1;
        setHeight(group, cursor, rowHeight);
        cursor += rowHeight;
      }
      if (team) {
        toggle(team, cursor > groupTop);
        if (cursor > groupTop) setHeight(team, groupTop, cursor - groupTop);
      }
    };
    const placements = {
      speed: placeSpeed,
      members: placeMembers,
      summary: placeSummary,
    } satisfies Record<GuideSection, () => void>;
    const order: readonly GuideSection[] =
      rules?.order ??
      (focus
        ? ["speed", "summary", "members"]
        : ["speed", "members", "summary"]);
    for (const section of order) placements[section]();
    const note = byName("原码备注"),
      caption = byName("备注标题");
    const hasQr = !!qr && visible(qr),
      hasNote = visible(note);
    toggle(footer, hasNote || hasQr);
    toggle(caption, hasNote);
    const codeTitle = byName("原码标题");
    toggle(codeTitle, hasQr);
    if (codeTitle) codeTitle.y = cursor + 45;
    if (hasQr) {
      const defaultQrX = left(paper) + 767;
      for (const node of [qr, codeTitle]) {
        if (node && !hasNote && node.x === defaultQrX) node.x = paper.x;
        if (node && hasNote && node.x === paper.x) node.x = defaultQrX;
      }
    }
    if (caption) caption.y = cursor + 45;
    if (note && hasNote) {
      const width = hasQr
        ? left(qr) - left(note) - 18
        : style(paper).width - 80;
      const x = left(note);
      style(note).width = width;
      note.x = x + width / 2;
      setHeight(note, cursor + 75, height(note));
    }
    if (hasQr) qr.y = cursor + 78 + style(qr).height / 2;
    if (hasQr || hasNote) {
      const h =
        102 +
        Math.max(
          hasQr ? style(qr).height : 0,
          hasNote ? style(note!).height : 0,
        );
      if (footer) setHeight(footer, cursor, h);
      cursor += h;
    }
    setHeight(paper, paperTop, cursor - paperTop + 16);
  } finally {
    measure?.remove();
  }
}
