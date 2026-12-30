import { kai, serif, type Rect } from "@/configs/originals/card";
import type { ExtraTheme } from "@/configs/themePack";
import type { LinkedTeamTheme } from "./linkedTeamArt";
import { oneLineSize, textHeight, type Page } from "./linkedTeamLayout";

// Position artwork relative to real page and column bounds. The pack only
// supplies raster images, never executable layout code or player content.
export function guideDecorations(
  page: Page,
  images: ExtraTheme,
  theme: LinkedTeamTheme,
  width: number,
  wide: boolean,
) {
  const { node, box, text, ornament } = page;
  const { ink, accent, line, paper, surface, tint } = theme;
  function image(
    key: string,
    name: string,
    url: string | undefined,
    rect: Rect,
    z: number,
    opacity = 1,
  ) {
    if (!url) return;
    const item = node("imageNode", key, name, rect, z, { opacity });
    item.properties.image = { url, fit: "fill", effect: "still" };
    item.properties.meta!.pvpOrnament = true;
  }
  const height = wide ? 238 : 420;
  function heading(
    title: string,
    sub: string,
    cover: string,
    hasAuthor: boolean,
  ) {
    if (!cover) {
      if (!title && !sub && !(wide && hasAuthor)) return 18;
      const end = wide && hasAuthor ? width - 560 : width - 48;
      const split = title && sub ? end * 0.58 : end;
      const size = wide ? 66 : 76;
      const h = wide && hasAuthor ? 206 : size + 44;
      text(
        "title",
        "攻略标题",
        [40, 4, split - 48, h],
        title,
        oneLineSize(title, split - 48, size, 18),
        { font: kai, weight: 750 },
      );
      const x = title ? split : 40;
      text(
        "subtitle",
        "副标题",
        [x, 4, end - x, h],
        sub,
        oneLineSize(sub, end - x, 38, 16),
        {
          font: serif,
          weight: 650,
          color: accent,
          align: title ? "right" : "left",
        },
      );
      return h + 6;
    }
    if (wide) {
      // Keep the silhouette at the right, away from the editable heading.
      // The landscape crop is independent of the team row compression.
      const w = 912,
        x = width - w - (hasAuthor ? 130 : 0);
      box(
        "sky",
        "题图衬底",
        [0, 0, width, height],
        `linear-gradient(104deg,${ink},${accent} 39%,${accent} 48%,${ink} 80%)`,
        {},
        -61,
      );
      // Carry the theme's emblem into the title area as a faint watermark.
      image(
        "headerCrest",
        "题头暗纹",
        images.footerMark,
        [355, 6, 220, 220],
        -60,
        0.075,
      );
      const art = node(
        "imageNode",
        "cover",
        theme.artName,
        [x, 0, w, 355],
        -60,
      );
      art.properties.image = { url: cover, fit: "cover", effect: "still" };
      box(
        "sideFade",
        "题图左侧",
        [x - 3, 0, 242, height],
        `linear-gradient(90deg,${accent},${accent}00)`,
        {},
        -58,
      );
      if (hasAuthor) {
        box(
          "signatureFade",
          "署名衬色",
          [width - 590, 0, 590, height],
          `linear-gradient(90deg,${ink}00,${ink}ed 28%,${ink} 69%,${accent})`,
          {},
          -56,
        );
      }
      box(
        "fadeDown",
        "题图淡出",
        [0, 166, width, height - 165],
        `linear-gradient(180deg,${surface}00,${surface}41 30%,${surface} 100%)`,
        {},
        -50,
      );
      box(
        "crop",
        "题图下沿",
        [x, height - 1, w, 356 - height],
        surface,
        {},
        -51,
      );
      const titleWidth = sub ? 490 : 690;
      const size = oneLineSize(title, titleWidth, 88, 18);
      const right = title
        ? Math.min(535, 62 + Array.from(title).length * size + 36)
        : 57;
      if (title)
        text("title", "攻略标题", [50, 8, titleWidth, 128], title, size, {
          font: kai,
          color: "#fff8e3",
          weight: 750,
          lineHeight: 1.12,
        });
      if (sub) {
        if (title)
          box("subtitleLine", "副题细线", [right - 12, 53, 2, 42], line);
        text(
          "subtitle",
          "副标题",
          [right + 6, 30, 750 - right, 90],
          sub,
          oneLineSize(sub, 750 - right, 42, 15),
          { font: serif, weight: 700, color: "#ffe2aa" },
        );
      }
      if (title || sub)
        image(
          "titleMark",
          "题字下饰",
          images.titleMark,
          [53, 89, 336, 78],
          -8,
          0.87,
        );
      return height;
    }
    const cx = 845;
    const cy = 186;
    const art = node(
      "imageNode",
      "cover",
      theme.artName,
      [0, 0, width, height],
      -60,
    );
    art.properties.image = { url: cover, fit: "cover", effect: "still" };
    if (title || sub) {
      const titleWidth = 368;
      box(
        "titleTint",
        "题字衬色",
        [cx - 241, 0, 476, 350],
        `radial-gradient(ellipse,${ink}ef 3%,${ink}91 46%,${ink}00 72%)`,
        {},
        -54,
      );
      const size = oneLineSize(title, titleWidth, 113, 14);
      const titleY = cy + (sub ? 0 : -18);
      const subY = title ? titleY - 91 : cy;
      const subWidth = title
        ? Math.min(titleWidth - 110, Math.max(100, sub.length * 40))
        : titleWidth;
      if (sub) {
        text(
          "subtitle",
          "副标题",
          [cx - subWidth / 2, subY - 33, subWidth, 66],
          sub,
          oneLineSize(sub, subWidth, 31, 13),
          { color: "#ffe2aa", font: serif, weight: 700, align: "center" },
        );
        if (title) {
          const gap = Math.min(subWidth / 2 + 6, sub.length * 16 + 19),
            half = Math.min(gap + 58, titleWidth / 2);
          ornament(
            "subtitleLine",
            "副题细线",
            [cx - half, subY - 6, 2 * half, 12],
            `<path d="M12 6H${half - gap}M${half + gap} 6H${2 * half - 12}" stroke="${line}" stroke-width="1.6"/><path d="M${half - gap} 1l5 5-5 5-5-5Z M${half + gap} 1l5 5-5 5-5-5Z" fill="#ffe2aa"/>`,
          );
        }
      }
      if (title) {
        text(
          "title",
          "攻略标题",
          [cx - titleWidth / 2, titleY - 79, titleWidth, 158],
          title,
          size,
          {
            color: "#fff8e3",
            font: kai,
            weight: 700,
            lineHeight: 1.14,
            align: "center",
          },
        );
        image(
          "titleMark",
          "题字下饰",
          images.titleMark,
          [cx - 128, titleY + 20, 256, 102],
          -8,
          0.85,
        );
      }
    }
    box(
      "fadeDown",
      "题图淡出",
      [0, height * 0.62, width, height * 0.38 + 1],
      `linear-gradient(180deg,${surface}00,${surface}55 43%,${surface} 100%)`,
      {},
      -50,
    );
    return height;
  }
  function credit(
    start: number,
    name: string,
    bio: string,
    avatar: string,
    cover: boolean,
    diameter: number,
  ) {
    const r = diameter / 2;
    const inset = wide ? 44 : 54;
    const avatarX = wide ? width - inset - diameter : inset;
    const gap = avatar ? diameter + 26 : 0;
    const left = wide ? width - 512 : inset + gap;
    const w = width - inset - left - (wide ? gap : 0);
    let nameSize = oneLineSize(name, w, wide ? 35 : 38, 22);
    let bioSize = oneLineSize(bio, w, wide ? 25 : 27, 18);
    const measure = (value: string, size: number) =>
      value ? textHeight(value, w, size) : 0;
    const gapY = name && bio ? 8 : 0;
    // Fit long signatures above the fade, never across the member portraits.
    if (wide) {
      while (measure(name, nameSize) + measure(bio, bioSize) - gapY > 178) {
        if (bio && bioSize > 15) bioSize--;
        else if (name && nameSize > 16) nameSize--;
        else throw Error("作者信息过长，请精简署名或简介，或切换到竖版。");
      }
    }
    const nameH = measure(name, nameSize);
    const bioH = measure(bio, bioSize);
    const textH = nameH + bioH - gapY;
    const h = Math.max(avatar ? diameter : 0, textH);
    const y = start + (wide ? 106 : h / 2 - (cover ? (avatar ? 42 : 8) : 0));
    if (avatar) {
      const a = node(
        "imageNode",
        "avatar",
        "作者头像",
        [avatarX, y - r, diameter, diameter],
        5,
        { radius: r },
      );
      a.properties.image = { url: avatar, fit: "cover", effect: "still" };
      a.properties.meta!.pvpOrnament = true;
      const c = r + 8;
      ornament(
        "signatureRim",
        "署名金边",
        [avatarX - 8, y - c, 2 * c, 2 * c],
        `<g transform="translate(${c} ${c})" stroke="${wide && cover ? "#FFE5AD" : line}"><circle r="${r + 6}" stroke-width="1.6" fill="${paper}"/><circle r="${r + 2}" fill="none" stroke-width="2.5"/></g>`,
        1,
      );
    }
    const align = wide ? "right" : "left";
    if (name)
      text(
        "author",
        "作者署名",
        [left, y - textH / 2, w, nameH],
        name,
        nameSize,
        {
          font: serif,
          weight: 700,
          color: wide && cover ? "#fff8e3" : ink,
          align,
        },
      );
    if (bio)
      text(
        "bio",
        "作者简介",
        [left, y + textH / 2 - bioH, w, bioH],
        bio,
        bioSize,
        { color: wide && cover ? "#ffe4b1" : accent, weight: 500, align },
      );
    return y + h / 2 + 15;
  }
  function chapter(
    y: number,
    number: string,
    labelWidth: number,
    inBanner: boolean,
  ) {
    if (inBanner) {
      if (number) {
        ornament(
          "crest",
          "编号底纹",
          [59, 141, 88, 45],
          `<path d="M1 11L11 1H77L87 11V34L77 44H11L1 34Z" fill="#f3e3bb"/><path d="M5 13L13 5H75L83 13V32L75 40H13L5 32Z" stroke="${ink}" stroke-opacity=".55" fill="none"/>`,
        );
        text("number", "阵容序号", [59, 132, 88, 64], number, 39, {
          font: "Baskerville,serif",
          weight: 700,
          align: "center",
          italic: true,
          color: ink,
          lineHeight: 1.1,
        });
      }
      const end = (number ? 168 : 56) + labelWidth + 18;
      if (end < 725)
        box("divider", "队名细线", [end, 164, 745 - end, 1.5], "#f1dfaeaa");
      image(
        "dividerMark",
        "队名尾饰",
        images.dividerMark,
        [726, 139, 50, 50],
        -4,
      );
      return;
    }
    if (number) {
      ornament(
        "crest",
        "编号底纹",
        [44, y - 25, 96, 50],
        `<path d="M1 11L11 1H85L95 11V39L85 49H11L1 39Z" fill="${accent}"/><path d="M5 13L13 5H83L91 13V37L83 45H13L5 37Z" stroke="#ffe2aa" stroke-opacity=".78" fill="none"/>`,
      );
      text("number", "阵容序号", [44, y - 34, 96, 68], number, 42, {
        font: '"Baskerville",serif',
        italic: true,
        color: paper,
        weight: 700,
        align: "center",
        lineHeight: 1.1,
      });
    }
    const x = (number ? 157 : 48) + labelWidth + 20;
    if (x < width - 110)
      box("divider", "队名细线", [x, y, width - 89 - x, 1.5], line + "a8");
    image(
      "dividerMark",
      "队名尾饰",
      images.dividerMark,
      [width - 108, y - 27, 54, 54],
      -4,
    );
  }
  const frameRadius = (diam: number) => diam * 0.72;
  function portrait(slot: number, x: number, y: number, diam: number) {
    const r = frameRadius(diam);
    image(
      "ringArt" + slot,
      "头像框",
      images.avatarFrame,
      [x - r, y - r, 2 * r, 2 * r],
      7,
    );
  }
  function kit(x: number, y: number, w: number, h: number, slot: number) {
    box(
      "tone" + slot,
      "配装浅底",
      [x + 3, y, w - 6, h],
      `linear-gradient(180deg,${tint}21,${tint}0c 52%,${tint}10 77%,${tint}00)`,
      {},
      -14,
    );
    box(
      "line" + slot,
      "配装分隔",
      [x + 3, y, w - 6, 1.6],
      `linear-gradient(90deg,${line}20,${line} 30%,${line} 70%,${line}20)`,
      {},
      -12,
    );
  }
  function background(y: number, h: number, cover: boolean) {
    const start = cover ? height - 1 : 0;
    image(
      "paperArt",
      "正文底纹",
      images.paperArt,
      [0, y + start, width, h - start],
      wide && cover ? -49 : -29000,
    );
    ornament(
      "edge",
      "画纸细边",
      [0, y, width, h],
      `<rect x="12" y="12" width="${width - 24}" height="${h - 24}" fill="none" stroke="${line}" stroke-opacity=".46" stroke-width="1.2"/>`,
      -25,
    );
  }
  function foot(h: number) {
    if (!images.footerMark) return;
    const cx = width / 2;
    image(
      "footerMark",
      "页尾纹样",
      images.footerMark,
      [cx - 21, h - 52, 42, 42],
      -9,
    );
    ornament(
      "footerLine",
      "页尾细线",
      [cx - 260, h - 36, 520, 10],
      `<path d="M0 5L215 4L220 0L225 5L220 10L215 6Z M520 5L305 4L300 0L295 5L300 10L305 6Z" fill="${line}" opacity=".82"/>`,
    );
  }
  return {
    heading,
    credit,
    chapter,
    portrait,
    frameRadius,
    kit,
    background,
    foot,
    height,
  };
}
