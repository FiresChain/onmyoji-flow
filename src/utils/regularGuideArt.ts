import type { GraphNode } from "@/ts/schema";
import type { LinkedTeamTheme } from "./linkedTeamArt";

// All ornaments are inert SVG geometry. Text and character images stay editable.
function fan(x: number, y: number, r: number, color: string) {
  return `<g transform="translate(${x} ${y})" fill="none" stroke="${color}">
    ${[1, 0.94, 0.73, 0.68].map((k) => `<circle r="${r * k}" stroke-width="${k === 0.94 ? 4 : 1.3}"/>`).join("")}
    ${Array.from({ length: 48 }, (_, i) => `<path transform="rotate(${i * 7.5})" d="M0 -${r * 0.73}Q${r * 0.12} -${r * 0.84} 0 -${r * 0.94}Q-${r * 0.12} -${r * 0.84} 0 -${r * 0.73}Z"/>`).join("")}
    </g>`;
}
function flame(color: string, accent: string) {
  return `<path fill="${color}" d="M0 32C-42 17-9-4-23-13Q-12-11-12 0C-6-19 9-18 4-38C26-20 5-7 15-2Q23-7 21-16C44 15 17 28 8 31C24 16 14 11 10 6C10 16-2 15 4 27C-9 19 8 5 2-6C-3 6-19 10 0 32Z"/><path d="M1 33Q-10 22-4 14Q-3 23 1 23Q6 17 6 13Q12 23 1 33Z" fill="${accent}"/>`;
}

export function guideBanner(t: LinkedTeamTheme, wide: boolean) {
  const w = wide ? 1680 : 1080,
    h = wide ? 300 : 540;
  const gold = "#F6CC84";
  const sparks = Array.from({ length: 65 }, (_, i) => {
    const x = (i * 199 + 27) % w,
      y = (i * i * 53 + 39) % h;
    return `<path d="M${x} ${y}l${(i % 7) + 3} -${(i % 5) + 2}l-3 5Z" opacity="${0.18 + (i % 8) * 0.07}"/>`;
  }).join("");
  const rim = wide ? 258 : 460;
  const waves = Array.from(
    { length: 8 },
    (_, i) =>
      `<path d="M0 ${rim - 104 + i * 7} Q${w * 0.13} ${rim + 14 + i * 6} ${w * 0.32} ${rim - 24 + i * 8} T${w * 0.71} ${rim - 4 + i * 5} Q${w * 0.87} ${rim + 30 - i * 4} ${w} ${rim - 86 + i * 9}" stroke-width="${i === 6 ? 3 : 1}" opacity="${0.23 + i * 0.075}"/>`,
  ).join("");
  return `<g opacity=".18">${fan(wide ? 244 : 237, wide ? 108 : 204, wide ? 205 : 261, gold)}</g>
 <g fill="${gold}">${sparks}</g>
 <path d="M24 ${rim - 82}V48L48 24H${w - 48}L${w - 24} 48V${rim - 87}M34 90V34H90M${w - 34} 90V34H${w - 90}" fill="none" stroke="${gold}" stroke-width="1.6" opacity=".66"/>
 <path d="M0 ${rim - 62}C${w * 0.21} ${rim + 76} ${w * 0.44} ${rim - 43} ${w * 0.64} ${rim - 11}S${w * 0.87} ${rim + 19} ${w} ${rim - 60}V${h}H0Z" fill="${t.accent}" opacity=".9"/>
 <g fill="none" stroke="${gold}">${waves}</g>
 <path fill="${t.paper}" stroke="${gold}" stroke-width="4" d="M-2 ${rim - 26}Q${w * 0.1} ${rim + 36} ${w * 0.35} ${rim + 11}T${w * 0.75} ${rim + 12}Q${w * 0.9} ${rim + 35} ${w + 2} ${rim - 37}V${h + 8}H-2Z"/>
 <g transform="translate(${wide ? 90 : 234} ${wide ? 122 : 89}) scale(${wide ? 0.9 : 0.64})">${flame(gold, "#fff3cf")}</g>
 ${wide ? "" : `<path d="M65 90H198 M270 90H403 M78 96H176 M292 96H390" stroke="${gold}" stroke-width="1.6"/>`}`;
}

export function guideBadge(t: LinkedTeamTheme) {
  return `<path d="M18 50L52 8H121L155 50L121 92H52Z" fill="${t.accent}"/>
 <path d="M26 50L55 14H118L147 50L118 86H55Z" fill="none" stroke="#FFDA98" stroke-width="1.8"/>
 <path d="M8 50L18 44L28 50L18 56Z M145 50L155 44L165 50L155 56Z" fill="${t.line}"/>`;
}
export function guideRing(t: LinkedTeamTheme, r: number) {
  return `<g transform="translate(${r + 6} ${r + 6})"><circle r="${r + 5}" fill="${t.paper}" stroke="${t.line}" stroke-width="2"/>
 <circle r="${r + 2}" fill="white" stroke="${t.accent}" stroke-width="3"/>
 <path d="M-${r + 5} 0 A${r + 5} ${r + 5} 0 0 0 ${r + 5} 0" fill="none" stroke="${t.accent}" stroke-width="3"/>
 <path d="M-12 ${r - 1}l12 8 12-8 -12-5Z" fill="${t.line}"/></g>`;
}
export function guideBorder(t: LinkedTeamTheme, w: number, h: number) {
  const mid = w / 2;
  return `<path d="M0 ${h}V4Q90 52 244 ${h - 9}H${w - 244}Q${w - 90} 52 ${w} 4V${h}Z" fill="${t.ink}"/>
 <g stroke="${t.line}" fill="none">${Array.from({ length: 5 }, (_, i) => `<path d="M0 ${i * 7}Q90 ${42 + i * 6} 275 ${h - 8 + i * 2}M${w} ${i * 7}Q${w - 90} ${42 + i * 6} ${w - 275} ${h - 8 + i * 2}"/>`).join("")}
 <path d="M112 ${h - 22}H${mid - 30}m60 0H${w - 112}" opacity=".6"/></g>
 <g transform="translate(${mid} ${h - 27}) scale(.52)">${flame(t.accent, t.line)}</g>`;
}

// Keep all columns spread across the sheet. Portraits and icons scale uniformly.
export function fitGuideLayer(
  n: GraphNode,
  body: GraphNode[],
  top: number,
  scale: number,
  fixedCover = true,
) {
  const key = n.id.slice(n.id.lastIndexOf("_page_") + 6);
  const style = n.properties.style;

  const square = /^(hero|ring|masterIcon|soul|avatar|dividerMark)/.test(key);
  const stretch = !square;

  // Inline suit names and their icons share the same column center. Keep
  // that center as the anchor when a dense page is fitted vertically.
  const suit = key.match(/^(?:soul|sets)(\d+)/);
  if (suit) {
    const slot = suit[1];
    const hero = body.find((n) => n.id.endsWith("_page_hero" + slot));
    if (hero) n.x = hero.x! + (n.x! - hero.x!) * scale;
  }
  n.y = top + n.y! * scale;
  const inset = n.type === "textNode" ? 16 * (1 - scale) : 0;
  if (!stretch) style.width = n.width = n.width! * scale;
  style.height = n.height = n.height! * scale + inset;
  if (key === "cover" && fixedCover) {
    // The lower edge is concealed by the page wash. Keep the original art proportional.
    style.height = n.height = 354;
    n.y = top + 177;
  }

  if (key === "coverFoot") {
    style.height = n.height = 356 - 298 * scale;
    n.y = top + 356 - n.height / 2;
  }
  if (style.textStyle) style.textStyle.fontSize *= scale;

  if (typeof style.radius === "number") style.radius *= scale;
  // LogicFlow restores its node bounds from properties, including for export.
  Object.assign(n.properties, { width: style.width, height: style.height });
  const v = n.properties.vector;
  if (v?.svgContent) {
    v.svgContent = `<g transform="scale(${stretch ? 1 : scale} ${scale})">${v.svgContent}</g>`;
    v.tileWidth = n.width;
    v.tileHeight = n.height;
  }
}
