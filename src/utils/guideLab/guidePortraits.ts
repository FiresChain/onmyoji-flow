import {
  getAssetDataSource,
  isAssetCatalogLoaded,
} from "@/configs/assetCatalog";
import type { TemplateAsset } from "@/types/teamTemplate";
import {
  bodyWidth,
  inset,
  oneLineSize,
  textHeight,
  type Page,
} from "../linkedTeamLayout";
import type { LinkedTeamTheme } from "../linkedTeamArt";
import { guidePortraitName, type GuideDraft } from "./draft";

export { guidePortraitName } from "./draft";

type Base = GuideDraft["matchups"][number]["base"][number];
type Face = { name: string; asset?: TemplateAsset };
function catalog(library: "shikigami" | "onmyoji") {
  const index = new Map<string, TemplateAsset | null>();
  if (isAssetCatalogLoaded())
    for (const { id, name, avatar } of getAssetDataSource(library, "zh")) {
      if (!name || !id || !avatar) continue;
      index.set(
        name,
        index.has(name)
          ? null
          : { id, name, avatar, library, assetId: library + ":" + id },
      );
    }
  return (name: string): Face => {
    const key = guidePortraitName(name);
    return { name, asset: index.get(key) ?? undefined };
  };
}

// Neighbours in one hand overlap. Unknown names need their own readable tile.
function steps(faces: Face[]) {
  let x = 0;
  return faces.map(({ asset }, i) => {
    if (i) x += asset && faces[i - 1].asset ? 0.58 : 1;
    return x;
  });
}

function pack(groups: Face[][]) {
  const gap = 22,
    separator = 30;
  const room =
    bodyWidth - (groups.length - 1) * gap - (groups.length > 5 ? separator : 0);
  // Wrap inside a hand first, so even a long candidate list cannot shuffle slots.
  for (const cap of [12, 6, 4, 3, 2, 1]) {
    const columns = groups.map((group) => {
      const rows: { faces: Face[]; offsets: number[]; units: number }[] = [];
      for (let i = 0; i < group.length; i += cap) {
        const faces = group.slice(i, i + cap);
        const offsets = steps(faces);
        rows.push({ faces, offsets, units: offsets[offsets.length - 1] + 1 });
      }
      return { rows, units: Math.max(...rows.map((row) => row.units)) };
    });
    const units = columns.reduce((n, c) => n + c.units, 0);
    const size = Math.min(126, Math.floor(room / units));
    if (size >= 86)
      return {
        columns,
        size,
        gap: gap + (room - size * units) / (columns.length - 1),
        separator,
      };
  }
  throw new Error("无法排下翻牌候选，请拆分阵容");
}

export function guidePortraits(
  page: Page,
  theme: LinkedTeamTheme,
  ink: string,
) {
  const hero = catalog("shikigami"),
    master = catalog("onmyoji");
  function draw(
    face: Face,
    x: number,
    y: number,
    size: number,
    key = "portrait",
  ) {
    if (!face.asset) return;
    page.portrait(
      key,
      {
        name: face.name,
        asset: face.asset,
        skills: "",
        sets: "",
        twoPiece: "",
        mainStats: "",
        metric: "",
        requirements: "",
      },
      [x, y, size, size],
    );
  }
  function lineup(base: Base, top: number) {
    const groups = Array.from({ length: 5 }, (_, i) =>
      base.picks[i]?.length ? base.picks[i].map(hero) : [{ name: "待定" }],
    );
    if (base.onmyoji.length) groups.push(base.onmyoji.map(master));
    const { columns, size, gap, separator } = pack(groups);
    let left = inset,
      bottom = top;
    for (const [slot, col] of columns.entries()) {
      const seen = new Map<string, number>();
      if (slot === 5) left += separator;
      const w = col.units * size;
      let y = top;
      for (const { faces, offsets, units } of col.rows) {
        const keys = faces.map(({ name }) => {
          const number = seen.get(name) ?? 0;
          seen.set(name, number + 1);
          const code = Array.from(name, (char) =>
            char.codePointAt(0)!.toString(36),
          ).join("_");
          return `candidate_${slot}_${code}_${number}`;
        });
        const x = left + ((col.units - units) * size) / 2;
        let height = size;
        if (slot === 5) {
          const label = faces.map((f) => f.name).join("　");
          const labelWidth = Math.min(
            350,
            Math.max(w + 16, faces.length * 90 + 22),
          );
          const font = oneLineSize(label, labelWidth, 28, 23);
          const h = textHeight(label, labelWidth, font);
          // The first caption shares the vertical space of the blue route heading.
          if (y === top) y -= Math.min(h, 60);
          page.text(
            keys[0] + "_master",
            "阴阳师候选",
            [left + w + 8 - labelWidth, y, labelWidth, h],
            label,
            font,
            { color: ink, weight: 700, align: "center" },
          );
          y += h;
        }
        faces.forEach((face, i) => {
          const px = x + size * offsets[i];
          if (face.asset) draw(face, px, y, size, keys[i] + "_portrait");
          else {
            const font = oneLineSize(face.name, size, 29, 22);
            const h = Math.max(size, textHeight(face.name, size, font));
            page.box(
              keys[i] + "_fallback",
              "未匹配头像底色",
              [px, y, size, h],
              theme.tint,
              {
                radius: h === size ? size / 2 : 10,
                stroke: theme.line,
                strokeWidth: 1.5,
              },
            );
            page.text(
              keys[i] + "_name",
              "翻牌候选",
              [px, y, size, h],
              face.name,
              font,
              {
                weight: 650,
                align: "center",
              },
            );
            height = Math.max(height, h);
          }
        });
        bottom = Math.max(bottom, y + height);
        y += height + 12;
      }
      left += w + gap;
    }
    return bottom;
  }
  return { lineup, master, draw };
}
