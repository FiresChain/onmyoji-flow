import { kai } from "@/configs/originals/card";
import type { LinkedTeamTheme } from "./linkedTeamArt";
import { pageWidth, inset, oneLineSize, type Page } from "./linkedTeamLayout";

// The studio uses a 360-wide design grid. Each edge has its own local SVG
// so its paint servers also work when multiple pages are exported together.
export function paperEdge(
  c: Page,
  t: LinkedTeamTheme,
  key: string,
  center: number,
  height: number,
  opacity = 1,
  left = false,
  sheetWidth = pageWidth,
  span = 600,
) {
  const p = t.pvp;
  if (!p || p.legacy) return;
  const { gold } = p;
  const strokes = p.folded
    ? `<path d="M0 -55L-158 22L-76 8L-106 44L0 -9Z" fill="url(#ink)" opacity=".66"/>
      <path d="M0 -28L-81 39L0 6Z" fill="url(#ink)" opacity=".64"/>
      <path d="M0 -6L-46 34L0 15Z" opacity=".21"/>
      <path d="M0 -45L-102 20L-70 12M0 -39L-57 -3" stroke="${gold}" opacity=".6" stroke-width=".44" fill="none"/>
      <path d="M-64 26l9 -4 -3 7 -9 4Z" opacity=".72"/>`
    : `<path d="M3 -39C-35 23 -82 -41 -190 29C-108 -13 -48 56 3 4Z" fill="url(#ink)" opacity=".68"/>
      <path d="M4 -4C-25 18 -53 0 -112 38C-64 15 -17 54 4 19Z" fill="url(#ink)" opacity=".56"/>
      <path d="M3 -24C-29 12 -59 -16 -134 20M3 -19C-32 13 -54 -10 -94 5M3 23C-21 38 -43 18 -81 32" fill="none" stroke="${gold}" stroke-width=".45" opacity=".62"/>
      <path d="M-67 -8Q-67 -5 -64 -5Q-67 -5 -67 -2Q-67 -5 -70 -5Q-67 -5 -67 -8M-60 -12l1 2 -1 2 -1 -2Z" opacity=".8"/>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="${height}" viewBox="0 0 200 120" preserveAspectRatio="none">
    <defs>
    <linearGradient id="ink" gradientUnits="userSpaceOnUse" x1="-190" x2="0">
      <stop stop-color="${t.tint}" stop-opacity="0"/><stop offset="1" stop-color="${t.accent}" stop-opacity=".39"/>
    </linearGradient>
    <radialGradient id="a" cx="100%" cy="50%" r="50%" gradientTransform="translate(-1 0) scale(2 1)">
      <stop stop-color="${t.accent}" stop-opacity=".14"/><stop offset="1" stop-color="${t.accent}" stop-opacity="0"/>
    </radialGradient></defs>
    <g transform="${left ? "translate(200 0) scale(-1 1)" : ""}">
    <rect width="200" height="120" fill="url(#a)"/>
    <g transform="translate(200 60)" fill="${gold}">${strokes}</g></g></svg>`;
  const item = c.node(
    "imageNode",
    key,
    "页边晕染与金线",
    [
      left ? 0 : sheetWidth - span,
      Math.max(0, center - height / 2),
      span,
      height,
    ],
    -22,
    { opacity },
  );
  item.properties.meta!.pvpOrnament = true;
  item.properties.image = {
    url: "data:image/svg+xml;base64," + btoa(svg),
    fit: "fill",
    effect: "still",
  };
}

export function imageryTitle(
  c: Page,
  t: LinkedTeamTheme,
  top: number,
  height: number,
  title: string,
  size: number,
  width: number,
) {
  const p = t.pvp!;
  const center = top + height / 2 + (p.folded ? 0 : 24);
  paperEdge(c, t, "titleSilk", center + 10, 290);
  c.mark(
    "titleEmblem",
    [pageWidth - 260, Math.max(0, center - 113), 260, 242],
    p.marks[0],
    0.19,
  );
  if (p.folded) {
    paperEdge(c, t, "titleFold", center, 230, 0.58, true);
    if (p.studio) {
      c.mark(
        "titleFoldEmblem",
        [0, Math.max(0, center - 98), 165, 195],
        p.marks[1 % p.marks.length],
        0.14,
      );
      // Leave the full centre column available for long or hand-wrapped titles.
      const gap = title.includes("\n")
        ? width / 2 + 48
        : Math.min(
            width / 2 + 48,
            Math.max(180, (Array.from(title).length * size) / 2 + 61),
          );
      c.mark(
        "titleMark",
        [pageWidth / 2 - gap - 26, center - 26, 52, 52],
        p.titleMark,
        1,
      );
      c.mark(
        "titleMarkRight",
        [pageWidth / 2 + gap - 26, center - 26, 52, 52],
        p.titleMark,
        1,
        true,
      );
      c.text(
        "heading",
        "攻略标题",
        [(pageWidth - width) / 2, top, width, height],
        title,
        Math.min(75, size),
        { align: "center", weight: 800, font: p.studio.titleFont },
      );
      c.text(
        "guideLabel",
        "攻略题签",
        [pageWidth / 2 - 192, top + height - 15, 384, 48],
        "阵  容  攻  略",
        26,
        {
          font: p.studio.titleFont,
          color: t.accent,
          align: "center",
          weight: 600,
          lineHeight: 1.15,
        },
      );
      return;
    }
    c.mark("titleMark", [inset, center - 26, 80, 52], p.titleMark, 0.94);
    c.mark(
      "titleMarkRight",
      [pageWidth - inset - 80, center - 26, 80, 52],
      p.titleMark,
      0.94,
    );
    c.text(
      "heading",
      "攻略标题",
      [(pageWidth - width) / 2, top, width, height],
      title,
      size,
      { align: "center", weight: 800, font: t.font },
    );
    return;
  }
  const short = !title.includes("\n") && oneLineSize(title, 590, 76, 0) >= 68;
  const font = p.studio?.titleFont ?? (p.sectionMark ? kai : t.font);
  const headingSize = short
    ? oneLineSize(title, 590, p.studio ? 84 : 76, 68)
    : size;
  c.text(
    "heading",
    "攻略标题",
    [inset, top + 24, short ? 590 : width, height],
    title,
    headingSize,
    { font, weight: 800, lineHeight: headingSize > 76 ? 1.15 : undefined },
  );
  const branchX = short
    ? Math.min(654, inset + Array.from(title).length * headingSize + 28)
    : pageWidth - 155;
  c.mark(
    "titleMark",
    [branchX, center - 31, p.studio ? 63 : 72, 62],
    p.titleMark,
    p.studio ? 1 : 0.94,
  );
  if (short && title !== "阵容攻略")
    c.text(
      "guideLabel",
      "攻略题签",
      [785, center - 24, 242, 66],
      "阵容攻略",
      37,
      { font, weight: 650, color: t.accent, align: "right" },
    );
  c.ornament(
    "titleStroke",
    "题签金线",
    [22, top + height + 15, 490, 16],
    `<path d="M0 12Q226 -10 490 9Q232 1 0 15Z" fill="${p.gold}" opacity=".44"/>`,
  );
}

export function noteCorners(
  c: Page,
  t: LinkedTeamTheme,
  y: number,
  h: number,
  width: number,
) {
  const p = t.pvp!;
  c.ornament(
    "noteCorners",
    "打法金角",
    [inset, y, width, h],
    `<path d="M1 24V1H31M${width - 1} ${h - 24}V${h - 1}H${width - 31}" fill="none" stroke="${p.gold}" stroke-width="2.4" opacity=".85"/>`,
  );
  c.mark(
    "operationMark",
    [inset + width - 17, y - 16, 34, 32],
    p.cornerMark,
    p.studio ? 1 : 0.92,
    !!p.studio,
  );
  c.mark(
    "noteLowerMark",
    [inset - 17, y + h - 16, 34, 32],
    p.cornerMark,
    p.studio ? 1 : 0.92,
  );
}
