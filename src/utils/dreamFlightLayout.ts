import {
  fitGuideLayer,
  guideBanner,
  guideRing,
  guideBorder,
  guideBadge,
} from "./regularGuideArt";
import { guideDecorations } from "./guideDecorations";
import { extraTheme } from "@/configs/themePack";
import { dreamFlightId } from "@/configs/originals";
import { kai, sans, serif, type Rect } from "@/configs/originals/card";
import closeUp from "@/configs/originals/art/dream-flight-wide.webp?inline";
import { studioArt } from "@/configs/pvpArt";
import type { GraphDocument, GraphNode } from "@/ts/schema";
import type { DojoEntry, DojoProject } from "@/types/dojo";
import type { DisplayField, TeamTemplateData } from "@/types/teamTemplate";
import { createDisplayProjection } from "./displayFields";
import { visibleGuideData } from "./guideRules";
import { guideEscape } from "./guidePhrases";
import { linkedTeamTheme } from "./linkedTeamArt";
import { linkedPage, oneLineSize, textHeight } from "./linkedTeamLayout";
import { paperEdge } from "./pvpOrnaments";
import { resolveTeamCodeFormation } from "./teamCodeProjection";

const digits = '"Baskerville","Times New Roman",serif';
const line = (s: string) => s.replace(/\s+/g, " ").trim();

function copy(
  entry: DojoEntry,
  project: DojoProject,
  source: TeamTemplateData,
) {
  const settings = project.regular ?? {};
  const pref = project.presentation,
    rules = pref.mode === "original" ? undefined : pref.rules;
  const visible = visibleGuideData(source, rules);
  const display = createDisplayProjection(
    source,
    visible,
    { ...pref, rules, details: "member" },
    new Set(),
  );
  const read = (field: DisplayField, slot?: number) =>
    display({ kind: "display", field, slot });
  const columns = visible.members.flatMap((m, slot) => {
    if (!slot || !m.occupied || !m.main) return [];
    const note = entry.columnNotes?.[slot];
    const custom =
      !entry.edited && note?.heroId === Number(m.main.id) ? note : undefined;
    const set = custom?.sets || read("sets", slot).replaceAll("\n", "＋");
    const groups = m.fields?.sets?.split("\n") ?? [];
    // A missing target is not a loose build. Only use the loose-set icon
    // when the author actually wrote 散件.
    if (!groups.length && set === "散件") groups.push(set);
    // Multiple candidate sets cannot be represented by a single stack of icons.
    const icons =
      pref.suits !== "text" &&
      !m.yuhunDisabled &&
      groups.length > 0 &&
      groups.length <= 2 &&
      groups.every((label, i) => {
        const asset = m.yuhun[i];
        if (!asset?.avatar || asset.type === "team-code-set-group")
          return false;
        return (
          asset.name === label ||
          (asset.type === "team-code-two-piece-effect" &&
            label === asset.name + "两件套")
        );
      })
        ? m.yuhun.slice(0, groups.length)
        : [];
    const showLimits = settings.requirements !== false;
    const rawMain = custom?.mainStats || read("mainStats", slot);
    const limit = rawMain.match(/\s*·\s*(满暴|\d+暴)$/u);
    const stats = [
      settings.mainStats === false || rules?.hidden?.includes("mainStats")
        ? ""
        : limit
          ? rawMain.slice(0, limit.index)
          : rawMain,
      showLimits &&
        !rules?.hidden?.includes("crit") &&
        (limit?.[1] || read("crit", slot)),
    ]
      .filter(Boolean)
      .join(" · ");
    return [
      {
        asset: m.main,
        slot,
        icons,
        name: project.showNames
          ? pref.names === "short"
            ? read("name", slot)
            : custom?.name || read("name", slot)
          : "",
        skills: rules?.hidden?.includes("skills")
          ? ""
          : custom?.skills || read("skills", slot),
        sets:
          icons.length && pref.suits === "icons"
            ? ""
            : extraTheme(project.theme)?.ornament === "overlay" &&
                !custom?.sets &&
                pref.suits === "both" &&
                icons.length > 1 &&
                icons.every(
                  (a) => a.name && a.type !== "team-code-two-piece-effect",
                )
              ? icons.map((a) => a.name).join("＋")
              : set,
        stats,
        metric:
          settings.metric === false || rules?.hidden?.includes("metric")
            ? ""
            : custom?.metric || read("metric", slot),
        extra: !showLimits
          ? ""
          : [
              read("ranges", slot),
              read("highestStat", slot),
              read("bonus", slot),
            ]
              .filter(Boolean)
              .join("\n"),
      },
    ];
  });
  const speed = project.showSpeed
    ? entry.speed?.trim() || read("speedChain")
    : "";
  const master = visible.members[0];
  const caster = master?.main
    ? [read("name", 0), read("skills", 0)].filter(Boolean).join("　")
    : "";
  const description =
    settings.tactics === false || rules?.hidden?.includes("note")
      ? ""
      : (entry.operation ?? visible.teamDescription);
  const mode = settings.master ?? "auto";
  const showMaster =
    !!caster &&
    mode !== "hidden" &&
    (mode !== "auto" ||
      !!read("skills", 0) ||
      ![speed, description].some((s) => s.includes(read("name", 0))));
  const badges =
    showMaster && master.main?.avatar && (mode === "icons" || mode === "both")
      ? [master.main, ...master.skill.filter((s) => !!s.avatar)]
      : [];
  const needsText =
    mode !== "icons" ||
    !badges.length ||
    badges.length !== master.skill.length + 1;
  const masterText = showMaster && needsText ? caster : "";
  return {
    columns,
    speed: speed && "配速　" + speed,
    masterText,
    badges,
    description,
  };
}

function noteMarkup(value: string, blue: string, emphasize = false) {
  return (
    "<p>" +
    guideEscape(value)
      .replace(
        /^(配速|要求|操作|替换|技能|说明)(?=　)/gm,
        '<strong style="color:' + blue + '">$1</strong>',
      )
      .replace(
        emphasize
          ? /全队攻击最高|[一二三四五六七八九十0-9]技能(?:满级|不满)|\d+(?:\.\d+)?(?:[–-]\d+(?:\.\d+)?)?(?=\s*(?:＞|&gt;|%|，全队一速|。))/g
          : /全队攻击最高|[0-9]+(?:\.[0-9]+)?(?=\s*(?:＞|&gt;|%))/g,
        (m) => '<strong style="color:#AC4736">' + m + "</strong>",
      )
      .replaceAll("\n", "<br>") +
    "</p>"
  );
}

// Vertical sheets share one header. Wide sheets own their header and paper.
// All editable content IDs follow the entry and slot, never the current rank.
export function buildRegularGuide(
  project: DojoProject,
  images: ReadonlyMap<string, string>,
  live?: GraphDocument,
  mode: "layout" | "baseline" = "layout",
): GraphDocument {
  const original = project.theme === dreamFlightId;
  const extra = extraTheme(project.theme);
  const flame = extra?.ornament === "flame";
  const base = linkedTeamTheme(project.theme);
  const { ink, accent: blue, paper, line: gold } = base;
  const soft = original ? "#535E76" : ink;
  const theme = {
    ...base,
    pvp: { ...linkedTeamTheme("pvp-fwz-40").pvp!, gold },
  };
  const art = studioArt["pvp-fwz-40"]!;
  // Clearing the words should leave the existing text layer available for
  // refilling, without allocating blank rows for teams that never had notes.
  const retainedNotes = new Set(
    live?.nodes
      .filter((n) => n.type === "textNode" && n.id.endsWith("_page_notes"))
      .map((n) => n.id),
  );
  const settings = project.regular ?? {};
  const wide = project.layout === "cover",
    W = wide ? 1680 : 1080;
  const nodes: GraphNode[] = [];
  if (!project.entries.length) return { nodes, edges: [] };
  const group = { title: "", scene: "", speed: "", operation: "", members: [] };
  let owner = "",
    top = 0;
  const page = linkedPage(theme, group, ({ node, key }) => {
    node.id =
      "regular_dream_" +
      (owner ? encodeURIComponent(owner) : "shared") +
      "_" +
      key;
    if (owner) node.properties.meta!.teamCardId = owner;
    nodes.push(node);
  });
  const { box, text, ornament } = page;
  const decor =
    extra?.ornament === "overlay"
      ? guideDecorations(page, extra, theme, W, wide)
      : undefined;
  const columnsLayout = !!decor || flame;
  const bannerTeam =
    !!decor &&
    wide &&
    settings.cover !== false &&
    project.entries.every((entry) => {
      const name = entry.title || "";
      return textHeight(name, 458, oneLineSize(name, 458, 45, 23)) <= 132;
    });
  function pic(
    key: string,
    name: string,
    url: string,
    r: Rect,
    opacity = 1,
    z = -9,
  ) {
    if (!original && key !== "cover" && key !== "avatar") return;
    const n = page.node("imageNode", key, name, r, z, { opacity });
    n.properties.image = {
      url,
      fit: key === "cover" && settings.coverUrl ? "cover" : "fill",
      effect: "still",
    };
    if (key === "avatar") n.properties.style.radius = r[2] / 2;
    if (z !== -60) n.properties.meta!.pvpOrnament = true;
  }
  function label(
    key: string,
    name: string,
    value: string,
    x: number,
    y: number,
    w: number,
    size: number,
    color: string,
    weight = 600,
    font = sans,
    align: "left" | "center" | "right" = "left",
  ) {
    if (!value) return;
    const h = Math.ceil(size * 1.2) + 18;
    text(
      key,
      name,
      [x - 8, y - h / 2, w + 16, h],
      value,
      oneLineSize(value, w + 16, size, 14),
      { color, font, weight, align, lineHeight: 1.16 },
    );
  }
  function edge(
    key: string,
    y: number,
    h: number,
    strength: number,
    left = false,
    span = 600,
  ) {
    paperEdge(page, theme, key, y, h, strength, left, W, span);
  }
  const author = settings.authorContent;
  const enabled = settings.author !== false;
  const byline =
    enabled && settings.authorName !== false
      ? line(author?.name ?? project.byline ?? "")
      : "";
  const bio =
    enabled && settings.authorBio !== false ? line(author?.bio ?? "") : "";
  const avatar =
    enabled && settings.authorAvatar !== false ? (author?.avatar ?? "") : "";
  const credit = !!(byline || bio || avatar);
  // An untouched byline in an older local guide must not be mistaken for
  // a manual resize or drag when comparing its drawing with the new layout.
  const priorByline =
    decor &&
    mode === "baseline" &&
    credit &&
    !!live &&
    !live.nodes.some((n) => n.id.endsWith("_page_signatureRim")) &&
    live.nodes.some(
      (n) =>
        (n.id.endsWith("_page_avatar") &&
          [38, 42, 58].includes(n.properties.style.width)) ||
        (n.id.endsWith("_page_author") && n.properties.style.width === 356) ||
        (n.id.endsWith("_page_bio") && n.properties.style.width === W - 492),
    );
  const widePortrait = 156;
  function header() {
    const cover = settings.cover !== false;
    const title =
      settings.title === false ? "" : line(project.title) || "阵容攻略";
    const sub = settings.subtitle === false ? "" : line(project.note);
    const heading = !!(title || sub);
    if (decor && priorByline && cover) {
      const height = decor.heading(
        title,
        sub,
        settings.coverUrl || theme.art,
        false,
      );
      const y = height + 12;
      if (avatar) pic("avatar", "作者头像", avatar, [48, y - 21, 42, 42], 1, 5);
      label(
        "author",
        "作者署名",
        byline,
        avatar ? 106 : 48,
        y,
        340,
        25,
        ink,
        600,
        serif,
      );
      label(
        "bio",
        "作者简介",
        bio,
        460,
        y,
        W - 508,
        22,
        soft,
        400,
        sans,
        "right",
      );
      return height + (wide ? 114 : 103) - (bannerTeam ? 137 : 0);
    }
    if (decor && !priorByline) {
      const start = decor.heading(
        title,
        sub,
        cover ? settings.coverUrl || theme.art : "",
        credit,
      );
      // Wide credits share the banner with the title. Draw them once the
      // actual member diameter is known, without reducing the roster.
      if (wide) return bannerTeam ? start - 75 : start + 60;
      return (
        (credit
          ? decor.credit(start, byline, bio, avatar, cover, 132)
          : start) + 60
      );
    }
    if (flame && cover) {
      const h = wide ? 300 : 540;
      const w = wide ? 628 : 960;
      pic(
        "cover",
        theme.artName,
        settings.coverUrl || theme.art,
        [W - w, 0, w, wide ? 354 : h],
        1,
        -60,
      );
      if (wide)
        box("coverFoot", "题图下沿", [W - w, h - 2, w, 126], paper, {}, -46);
      box(
        "fadeLeft",
        "绛红底色",
        [0, 0, W, h],
        `linear-gradient(105deg,${ink} 0%,${blue} 15%,${ink} ${wide ? 62 : 37}%,${ink} ${wide ? 77 : 49}%,${ink}00 ${wide ? 83 : 57}%)`,
        {},
        -48,
      );

      ornament(
        "banner",
        "赤焰流金",
        [0, 0, W, h],
        guideBanner(theme, wide),
        -41,
      );
      const light = "#FFE0A0";
      label(
        "title",
        "攻略标题",
        title,
        wide ? 148 : 39,
        wide ? 119 : 209,
        wide ? 430 : 393,
        wide ? 112 : 123,
        "#FFF3D6",
        800,
        kai,
        "center",
      );
      if (sub) {
        const sx = wide ? 613 : 101,
          sy = wide ? 120 : 335,
          sw = wide ? 220 : 262;
        ornament(
          "sealFrame",
          "朱印题签",
          [sx, sy - 35, sw, 70],
          `<path d="M12 2H${sw - 12}L${sw - 2} 12V58L${sw - 12} 68H12L2 58V12Z" stroke="${light}" stroke-width="2" fill="${blue}"/><path d="M16 8H${sw - 16}M16 62H${sw - 16}" stroke="${light}"/>`,
        );
        label(
          "subtitle",
          "副标题",
          sub,
          sx + 10,
          sy,
          sw - 20,
          42,
          light,
          700,
          serif,
          "center",
        );
      }
      if (credit) {
        const y = wide ? 203 : 401;
        if (avatar)
          pic("avatar", "作者头像", avatar, [54, y - 20, 40, 40], 1, 5);
        label(
          "author",
          "作者署名",
          byline,
          avatar ? 109 : 59,
          y,
          wide ? 353 : 174,
          23,
          paper,
        );
        label(
          "bio",
          "作者简介",
          bio,
          wide ? 485 : 288,
          y,
          wide ? 476 : 181,
          21,
          paper,
        );
      }
      return wide ? 307 : 546;
    }
    if (!original && cover) {
      // Keep the left side quiet for editable text, away from the subject.
      const x = wide ? 790 : 120,
        w = W - x,
        h = wide ? 500 : 540;
      const depth = 540;
      pic(
        "cover",
        theme.artName,
        settings.coverUrl || theme.art,
        [x, 0, w, h],
        1,
        -60,
      );
      const left = wide ? paper : ink;
      box(
        "fadeLeft",
        "题图衬色",
        [0, 0, W, h],
        `linear-gradient(90deg,${left} ${wide ? 68 : 45}%,${left}00 ${wide ? 76 : 54}%)`,
        {},
        -48,
      );
      box(
        "fadeDown",
        "题图淡出",
        [0, 0, W, h],
        `linear-gradient(180deg,${paper}00 ${wide ? 31 : 62}%,${paper} ${wide ? 58 : 99}%)`,
        {},
        -47,
      );
      if (!wide) {
        const headerColor = paper;
        if (heading) {
          ornament(
            "stroke",
            "题签金线",
            [54, 100, 342, 18],
            '<path d="M0 9H133L158 9M185 9H342M171 1L179 9L171 17L163 9Z" fill="' +
              gold +
              '" stroke="' +
              gold +
              '" stroke-width="2"/>',
          );
          label(
            "title",
            "攻略标题",
            title,
            49,
            209,
            385,
            90,
            headerColor,
            800,
            kai,
          );
          label(
            "subtitle",
            "副标题",
            sub,
            53,
            305,
            365,
            42,
            theme.tint,
            600,
            serif,
          );
        }
        if (!credit) return depth + 56;
        if (avatar)
          pic("avatar", "作者头像", avatar, [55, depth - 39, 52, 52], 1, 5);
        label(
          "author",
          "作者署名",
          byline,
          avatar ? 125 : 55,
          depth - 12,
          315,
          28,
          ink,
        );
        label(
          "bio",
          "作者简介",
          bio,
          460,
          depth - 12,
          563,
          24,
          soft,
          400,
          sans,
          "right",
        );
        return depth + 99;
      }
    }
    if (wide) {
      if (cover && original) {
        pic(
          "cover",
          "雪月结守 · 双人近景",
          settings.coverUrl || closeUp,
          [608, 0, 1072, 299],
          1,
          -60,
        );
        box(
          "fadeLeft",
          "题图左侧让白",
          [604, 0, 424, 302],
          `linear-gradient(104deg,${paper} 7%,${paper}eb 23%,${paper}77 44%,${paper}00 70%)`,
          {},
          -48,
        );
        box(
          "fadeDown",
          "题图转入队伍",
          [605, 179, 1075, 122],
          `linear-gradient(180deg,${paper}00 2%,${paper}21 31%,${paper}aa 62%,${paper}fa 88%,${paper} 100%)`,
          {},
          -47,
        );
      }
      label(
        "title",
        "攻略标题",
        title,
        55,
        credit ? 58 : 72,
        sub ? 332 : 540,
        77,
        ink,
        800,
        kai,
      );
      label(
        "subtitle",
        "副标题",
        sub,
        title ? 399 : 55,
        credit ? 66 : 80,
        title ? 244 : 490,
        38,
        blue,
        700,
        kai,
      );
      const cy = heading ? 124 : 63;
      if (avatar)
        pic("avatar", "作者头像", avatar, [55, cy - 19, 38, 38], 1, 5);
      const x = avatar ? 105 : 63;
      const nameWidth = bio ? Math.min(240, byline.length * 26 + 12) : 616 - x;
      label("author", "作者署名", byline, x, cy, nameWidth, 25, soft);
      const bioX = x + (byline ? nameWidth + 12 : 0);
      label("bio", "作者简介", bio, bioX, cy, 640 - bioX, 22, soft, 400);
      if (heading) {
        pic("wand", "梦钥覆羽 · 星杖", art.title, [634, 28, 100, 82]);
        ornament(
          "stroke",
          "题签金线",
          [32, credit ? 94 : 122, 539, 13],
          '<path d="M0 10Q236 -10 539 10Q252 0 0 13Z" fill="' +
            gold +
            '" opacity=".63"/>',
        );
      }
      if (cover && original)
        ornament(
          "arc",
          "题图金弧",
          [364, 0, 705, 246],
          '<path d="M24 240C412 219 403 79 572 0M125 237C439 224 487 41 612 -7" fill="none" stroke="' +
            gold +
            '" stroke-width="1.5" opacity=".59"/><path d="M377 132l4 11 10 3-10 3-4 11-3-11-10-3 10-3Z" fill="' +
            gold +
            '"/>',
          -29,
        );
      return cover || heading ? 202 : credit ? 160 : 63;
    }
    if (cover) {
      pic(
        "cover",
        theme.artName,
        settings.coverUrl || theme.art,
        [0, 0, W, 540],
        1,
        -60,
      );
      box(
        "fadeDown",
        "题图淡出",
        [0, 269, W, 274],
        `linear-gradient(180deg,${paper}00 0%,${paper}50 28%,${paper}f5 78%,${paper} 99%)`,
        {},
        -49,
      );
    }
    const cy = cover ? 491 : 78;
    if (heading) {
      edge("titleEdge", cy + 2, cover ? 246 : 150, 1, false, 636);
      pic(
        "emblem",
        "小纸人出场 · 法阵",
        art.marks[2],
        [833, Math.max(0, cy - 90), 208, 208],
        0.17,
        -21,
      );
      const size = oneLineSize(title, 620, 79, 22);
      label("title", "攻略标题", title, 55, cy, 604, size, ink, 800, kai);
      if (title)
        pic("wand", "梦钥覆羽 · 星杖", art.title, [
          Math.min(640, 66 + title.length * size),
          cy - 50,
          106,
          90,
        ]);
      label(
        "subtitle",
        "副标题",
        sub,
        title ? 729 : 55,
        cy + 8,
        295,
        41,
        blue,
        700,
        kai,
        title ? "right" : "left",
      );
      ornament(
        "stroke",
        "题签金线",
        [25, cy + 44, 532, 14],
        '<path d="M0 11 Q265 -11 532 9 Q270 2 0 14Z" fill="' +
          gold +
          '" opacity=".58"/>',
      );
    }
    const ay = heading ? cy + 60 : cover ? 540 : 12;
    if (!credit) return ay + 66;
    const ah = byline && bio ? 102 : 69;
    box(
      "credit",
      "作者淡带",
      [0, ay, W, ah],
      `linear-gradient(90deg,${blue}16,${blue}00 80%)`,
      {},
      -18,
    );
    ornament(
      "tag",
      "署名题签",
      [0, ay, 25, ah],
      '<path d="M0 0H24L14 ' + ah + 'H0Z" fill="' + blue + '"/>',
    );
    if (avatar)
      pic("avatar", "作者头像", avatar, [48, ay + (ah - 58) / 2, 58, 58], 1, 5);
    const nameX = avatar ? 121 : 57;
    label(
      "author",
      "作者署名",
      byline,
      nameX,
      ay + (bio ? 30 : ah / 2),
      873 - nameX,
      27,
      soft,
    );
    label(
      "bio",
      "作者简介",
      bio,
      nameX,
      ay + (byline ? 73 : ah / 2),
      873 - nameX,
      24,
      soft,
      400,
    );
    pic(
      "feather",
      "梦钥覆羽 · 银羽",
      art.author,
      [909, ay + (ah - 37) / 2, 88, 37],
      0.95,
    );
    return ay + ah + 68;
  }
  function team(entry: DojoEntry, index: number, y: number, authorBottom = 0) {
    const raw = resolveTeamCodeFormation(entry.source);
    const { columns, speed, masterText, badges, description } = copy(
      entry,
      project,
      { ...raw, teamCode: "" },
    );
    const pos = wide ? 60 : 48,
      inner = W - 2 * pos,
      col = inner / Math.max(1, columns.length);
    const title = (entry.title || raw.teamName).trim(),
      number = String(index + 1).padStart(2, "0");
    const mark = index % 2 ? art.marks[2] : art.marks[1];
    const numbered = settings.numbers !== false;
    if (decor) {
      decor.chapter(
        y,
        numbered ? number : "",
        Math.min(W - 276, Array.from(title).length * 46),
        bannerTeam,
      );
    } else if (flame) {
      ornament(
        "sash",
        "队名金线",
        [0, y - 40, W, 80],
        `<path d="M0 40H21M157 40H174M${wide ? 870 : 752} 40H${W - 46}m-18 -6H${wide ? 910 : 795}" fill="none" stroke="${gold}" stroke-width="2"/><path d="M${W - 53} 40l12 -8 12 8 -12 8Z" fill="${gold}"/>`,
        -13,
      );
    } else if (wide)
      pic(
        "seal",
        "星印",
        mark,
        [528, Math.max(0, y - 111), 174, 174],
        0.2,
        -21,
      );
    else {
      edge("veil", y + 24, 258, 0.74, false, 566);
      pic(
        "seal",
        "星印",
        mark,
        [W - 243, Math.max(0, y - 74), 226, 226],
        0.19,
        -21,
      );
    }
    if (!columnsLayout)
      box(
        "wash",
        "编号浅底",
        [0, y - 44, wide ? 940 : W, 88],
        `linear-gradient(90deg,${gold}19 0%,${blue}0C 26%,${blue}00 72%)`,
      );
    if (numbered && !decor) {
      ornament(
        "crest",
        "编号金菱",
        [0, y - 50, 176, 100],
        flame
          ? guideBadge(theme)
          : '<path d="M3 6H10L7 94H3Z" fill="' +
              blue +
              '"/><path d="M151 16V38M151 62V84" stroke="' +
              gold +
              '" stroke-width="2"/><path d="M151 39L157 50L151 61L145 50Z" fill="' +
              gold +
              '"/><path d="M151 45L154 50L151 55L148 50Z" fill="#fff"/>',
      );
      label(
        "number",
        "阵容序号",
        number,
        flame ? 23 : 19,
        y + 1,
        126,
        flame ? 58 : 76,
        flame ? paper : blue,
        700,
        digits,
        "center",
      );
    }
    const labelX = bannerTeam
      ? numbered
        ? 160
        : 48
      : numbered
        ? decor
          ? 149
          : 176
        : pos - 8;
    const titleWidth = bannerTeam
      ? 720 - labelX
      : (decor ? W - 122 : flame ? (wide ? 846 : 735) : wide ? 666 : 986) -
        labelX;
    const ts = oneLineSize(title, titleWidth, 45, 23);
    const h = Math.max(92, textHeight(title, titleWidth, ts));
    const parts = decor && title.match(/^([^　]+)　([^　]+)$/u);
    const duration = title.match(/^(.+?)\s+(\d+(?:\.\d+)?\s*秒)$/u);
    const caption = parts
      ? "<p>" +
        guideEscape(parts[1]) +
        '　<span style="color:' +
        (bannerTeam ? "#ffe2aa" : "#896646") +
        ';font-size:0.65em;font-family:KaiTi,serif">' +
        guideEscape(parts[2]) +
        "</span></p>"
      : duration
        ? "<p>" +
          guideEscape(duration[1]) +
          '　<span style="color:#905E2C;font-family:KaiTi,serif">' +
          guideEscape(duration[2]) +
          "</span></p>"
        : title;
    text(
      "team",
      "阵容名称",
      [labelX, bannerTeam ? 118 : y - 46, titleWidth, h],
      caption,
      ts,
      {
        ...(bannerTeam && { color: paper }),
        font: serif,
        weight: 750,
        rich: !!duration || !!parts,
      },
    );
    nodes[nodes.length - 1].properties.templateBinding = {
      kind: "text",
      field: "teamName",
    };
    const spread = !!decor && wide;
    const diam = spread ? widePortrait : wide ? 142 : decor ? 125 : 133;
    // The whole frame must clear the fixed credit row, even after fitting.
    const cy = Math.max(
        y + (wide ? 135 : 141) + (h - 92),
        authorBottom && decor ? authorBottom + 10 + decor.frameRadius(diam) : 0,
      ),
      r = diam / 2;
    let cursor = columns.length ? cy + r + 9 : y - 46 + h;
    if (columns.length > 1 && !decor)
      box(
        "row",
        "同队头像连带",
        [pos + col / 2, cy - r * 0.76, inner - col, r * 1.52],
        `linear-gradient(90deg,${blue}18,${original ? "#808ac9" : blue}29 55%,${blue}15)`,
        {},
        -15,
      );
    columns.forEach(({ asset, slot }, j) => {
      const x = pos + col * (j + 0.5);
      ornament(
        "ring" + slot,
        "头像细环",
        [x - r - 6, cy - r - 6, diam + 12, diam + 12],
        flame
          ? guideRing(theme, r)
          : '<circle cx="' +
              (r + 6) +
              '" cy="' +
              (r + 6) +
              '" r="' +
              (r + 4) +
              '" fill="white" stroke="' +
              blue +
              '" stroke-width="1.6" stroke-opacity=".35"/>',
        -5,
      );
      decor?.portrait(slot, x, cy, diam);
      const n = page.node(
        "assetSelector",
        "hero" + slot,
        asset.name,
        [x - r, cy - r, diam, diam],
        5,
        {
          radius: r,
          fill: decor ? theme.surface : "white",
          stroke: blue + "50",
          strokeWidth: 2.5,
        },
      );
      n.properties.assetLibrary = "shikigami";
      n.properties.selectedAsset = asset;
      n.properties.assetName = { visible: false };
      n.properties.templateBinding = {
        kind: "asset",
        role: "main",
        slot,
        index: 0,
      };
    });
    if (decor) {
      for (const m of columns) {
        const crit = m.stats.match(/ · (满暴|\d+暴)$/u);
        if (crit && m.metric) {
          m.stats = m.stats.slice(0, crit.index);
          m.metric += " · " + crit[1];
        }
      }
    }
    const row = (
      field: "name" | "skills" | "sets" | "stats" | "metric" | "extra",
      name: string,
      size: number,
      color: string,
      weight: number,
    ) => {
      const cells = columns.map((m) => {
        let value = m[field];
        if (
          columnsLayout &&
          field === "stats" &&
          value.split("/").length === 3 &&
          !value.includes("\n")
        ) {
          const [main, crit] = value.split(" · ");
          const slots = main.split("/");
          if (slots.length === 3 && value.split(" · ").length <= 2)
            value =
              slots.map((v, i) => ["②", "④", "⑥"][i] + " " + v).join("\n") +
              (crit ? "\n" + crit : "");
        }
        if (decor && !wide && field === "extra")
          value = value.replace(/攻击 (\d+–\d+)/g, "攻击\n$1");
        if (columnsLayout && field === "extra")
          value = value
            .replace(/计算加成　/g, "计算加成\n")
            .replace(/、(?=暴伤 )/g, "\n")
            .replace(/(攻击|生命|暴伤|固定攻击) (?=[+≤≥0-9])/g, "$1");
        if (spread && field === "extra")
          value = value
            .replace(/计算加成\n/g, "")
            .replace(/固定攻击\+/g, "固定攻击 +")
            .replace(/暴伤\+/g, "暴伤加成 +");
        const compact =
          columnsLayout && (field === "stats" || field === "extra");
        const font = compact
          ? Math.min(
              ...value
                .split("\n")
                .map((v) =>
                  oneLineSize(
                    v,
                    col - 2,
                    wide ? (spread ? 26 : 29) : 23,
                    wide ? 22 : 17,
                  ),
                ),
            )
          : oneLineSize(value, col - 2, size, wide ? 20 : 18);
        return { m, value, size: font };
      });
      if (
        columnsLayout &&
        field === "stats" &&
        cells.some((c) => c.value.includes("② "))
      ) {
        const f = Math.min(...cells.map((c) => c.size));
        cells.forEach((c) => {
          c.size = f;
        });
      }
      const height = Math.max(
        0,
        ...cells.map((c) =>
          c.value ? textHeight(c.value, col - 2, c.size) - (wide ? 13 : 8) : 0,
        ),
      );
      if (!height) return;
      if (flame && field === "metric")
        box(
          "metricTint",
          "计算指标底色",
          [pos, cursor, inner, height],
          gold + "23",
          {},
          -8,
        );
      cells.forEach(({ m, value, size }, j) => {
        const cellH =
          columnsLayout && field === "stats" && value
            ? height -
              Math.max(
                0,
                Math.max(...cells.map((c) => c.value.split("\n").length)) -
                  value.split("\n").length,
              ) *
                1.2 *
                size
            : height;
        const accentMetric =
          decor && field === "metric" && / · (满暴|\d+暴)$/.test(value);
        text(
          field + m.slot,
          name,
          [pos + col * j + 1, cursor - 7, col - 2, cellH + 14],
          accentMetric
            ? "<p>" +
                guideEscape(value).replace(
                  /(满暴|\d+暴)$/,
                  '<strong style="color:#ac3824">$1</strong>',
                ) +
                "</p>"
            : value,
          size,
          {
            color,
            weight,
            align: "center",
            lineHeight: 1.2,
            rich: !!accentMetric,
            ...(decor && field === "name" && { font: serif }),
          },
        );
      });
      cursor += height;
    };
    row("name", "式神名称", wide ? 34 : 30, ink, 700);
    if (settings.skills !== false)
      row("skills", "技能要求", wide ? 26 : 24, soft, 450);
    if (settings.builds !== false) {
      const band = cursor + (spread ? 6 : columnsLayout ? 18 : 11);
      cursor = band + (columnsLayout ? 12 : 6);
      const hasIcons = columns.some((m) => m.icons.length);
      const iconsOnly = project.presentation.suits === "icons";
      // Wide columns have room for a suit icon and its name on one line.
      const inline =
        spread &&
        hasIcons &&
        !iconsOnly &&
        columns.every((m) => m.sets.length <= 7 && !m.sets.includes("\n"));
      if (inline) {
        columns.forEach((m, j) => {
          const iconSize = 42;
          const iconsWidth = m.icons.length
            ? iconSize * (1 + 0.8 * (m.icons.length - 1)) + 12
            : 0;
          const size = Math.min(
            31,
            Math.floor((col - iconsWidth - 12) / Math.max(m.sets.length, 1)),
          );
          const labelWidth = m.sets.length * size;
          const left = pos + col * j + (col - iconsWidth - labelWidth) / 2;
          m.icons.forEach((asset, i) =>
            page.soul(
              "soul" + m.slot + "_" + i,
              "御魂图标",
              [left + i * iconSize * 0.8, cursor + 1, iconSize, iconSize],
              asset,
              5 - i,
            ),
          );
          text(
            "sets" + m.slot,
            "御魂组合",
            [left + iconsWidth - 8, cursor - 8, labelWidth + 18, 60],
            m.sets,
            size,
            { color: blue, weight: 700, align: "center", lineHeight: 1.1 },
          );
        });
        cursor += 51;
      } else if (hasIcons) {
        const size = wide ? 52 : columnsLayout ? 49 : 40;
        const fallbackSize = wide ? 23 : 20;
        const iconHeight = Math.max(
          size + 3,
          ...columns.map((m) =>
            iconsOnly && m.sets ? textHeight(m.sets, col - 2, fallbackSize) : 0,
          ),
        );
        columns.forEach((m, j) =>
          m.icons.forEach((asset, k) => {
            const cx = pos + col * (j + 0.5);
            page.soul(
              "soul" + m.slot + "_" + k,
              "御魂图标",
              [
                cx - size / 2 + (k - (m.icons.length - 1) / 2) * size * 0.8,
                cursor + (iconHeight - size) / 2,
                size,
                size,
              ],
              asset,
              5 - k,
            );
          }),
        );
        // Keep a fallback label in the same row as the other members' icons.
        if (iconsOnly) {
          columns.forEach((m, j) => {
            if (m.sets)
              text(
                "sets" + m.slot,
                "御魂组合",
                [pos + col * j + 1, cursor, col - 2, iconHeight],
                m.sets,
                fallbackSize,
                { color: blue, weight: 700, align: "center" },
              );
          });
        }
        cursor += iconHeight;
      }
      if (!inline && (!hasIcons || !iconsOnly))
        row("sets", "御魂组合", wide ? 31 : 25.5, blue, 700);
      row("stats", "二四六号位", wide ? 30 : 26, ink, 520);
      row(
        "metric",
        "计算指标",
        wide ? 27 : 24.7,
        columnsLayout ? blue : soft,
        columnsLayout ? 650 : 450,
      );
      row("extra", "属性要求", wide ? 25 : 22, ink, 500);
      if (decor) {
        if (cursor > band + 12) {
          cursor += 12;
          columns.forEach(({ slot }, j) =>
            decor.kit(pos + col * j, band, col, cursor - band, slot),
          );
        } else cursor = band - 18;
      } else if (cursor > band + 6) {
        cursor += 6;
        if (flame) {
          const height = cursor - band;
          ornament(
            "kitFrame",
            "配装金边",
            [pos, band, inner, height],
            `<path d="M0 0H${inner}M0 ${height}H${inner}" stroke="${gold}" stroke-width="3"/>
          ${columns.map((_, i) => `<path d="M${(i + 0.5) * col - 9} 0l9 7 9-7Z" fill="${gold}"/>`).join("")}`,
            -4,
          );
        } else edge("lowEdge", band + 42, 218, 0.34, true, wide ? 405 : 288);
        pic(
          "crystal",
          "梦钥覆羽 · 晶星",
          art.notes,
          [4, band - 57, 127, 127],
          0.14,
          -20,
        );
        box(
          "sets",
          "配装通栏浅底",
          [pos, band, inner, cursor - band],
          `linear-gradient(95deg,${original ? "#45559E" : blue}0B,${original ? "#5064AA" : blue}11 55%,${original ? "#45559E" : blue}0A)`,
          {},
          -14,
        );
        columns.forEach(({ slot }, j) => {
          const x = pos + col * j;
          if (j % 2)
            box(
              "tone" + slot,
              "隔列浅染",
              [x, band, col, cursor - band],
              original ? "#45579b0b" : blue + "0b",
            );
          if (j)
            box(
              "gutter" + slot,
              "配装列间留白",
              flame
                ? [x - 0.6, band + 15, 1.2, cursor - band - 30]
                : [x - 3, band, 6, cursor - band],
              flame ? gold + "66" : paper,
              {},
              -5,
            );
        });
      } else cursor = band - 11;
    }
    const qr =
      project.showQr &&
      !project.presentation.rules?.hidden?.includes("qr") &&
      images.get(entry.id);
    const emptyNote =
      !description &&
      settings.tactics !== false &&
      (project.presentation.mode === "original" ||
        !project.presentation.rules?.hidden?.includes("note")) &&
      retainedNotes.has(
        "regular_dream_" + encodeURIComponent(entry.id) + "_page_notes",
      );
    if (
      !qr &&
      !speed &&
      !masterText &&
      !badges.length &&
      !description &&
      !emptyNote
    )
      return cursor;
    const unit = entry.qrModules;
    const size = qr
      ? unit
        ? unit * Math.max(2, Math.round((decor && !wide ? 280 : 234) / unit))
        : 234
      : 0;
    const below = qr && settings.qrPosition === "below";
    const width = inner - (qr && !below ? size + (wide ? 47 : 35) : 0);
    const split =
      spread &&
      !!description &&
      !!(speed || masterText || badges.length) &&
      width >= 1120 &&
      textHeight(description, width * 0.45, 32) < 250 &&
      (!speed || textHeight(speed, width * 0.51, 32) < 250);
    const gap = split ? 52 : 0;
    const leftWidth = split ? Math.floor((width - gap) * 0.53) : width;
    const rightWidth = split ? width - leftWidth - gap : width;
    const font = split ? 29 : wide ? (columnsLayout ? 35 : 29) : 28;
    const lineHeight = split
      ? 1.54
      : wide
        ? columnsLayout
          ? 1.28
          : 1.52
        : 1.55;
    const speedText = speed
      .split("\n")
      .map((part) => {
        if (
          !part.startsWith("配速") ||
          textHeight(part, width + 16, font) <= Math.ceil(font * 1.3) + 17
        )
          return part;
        if (columnsLayout && wide && part.length <= 57 && width >= 1200)
          return part;
        if (columnsLayout && part.includes("、")) {
          const positions = Array.from(
            part.matchAll(/、/g),
            (m) => m.index! + 1,
          );
          const near = positions.sort(
            (a, b) =>
              Math.abs(a - part.length / 2) - Math.abs(b - part.length / 2),
          )[0];
          return part.slice(0, near) + "\n" + part.slice(near);
        }
        const at = Math.max(part.lastIndexOf("＞"), part.lastIndexOf(">"));
        return at < 0
          ? part
          : part.slice(0, at + 1) + "\n" + part.slice(at + 1).trimStart();
      })
      .join("\n");
    const runHeight = (value: string, w: number, textSize = font) =>
      value
        ? Math.round(
            (textHeight(value, w + 16, textSize) - 17) / (1.3 * textSize),
          ) *
          textSize *
          lineHeight
        : 0;
    const badgeStep = split ? 46 : 56;
    const badgeWidth = badges.length * badgeStep;
    const speedFont =
      columnsLayout && wide
        ? Math.min(
            font,
            ...speedText
              .split("\n")
              .map((l) => oneLineSize(l, leftWidth + 16, 35, 29)),
          )
        : font;
    const speedHeight = runHeight(
      speedText,
      leftWidth,
      split ? speedFont : font,
    );
    const casterLine =
      decor || (flame && wide) ? masterText.replaceAll("\n", "　") : masterText;
    const masterSize =
      decor && (!wide || split)
        ? oneLineSize(casterLine, leftWidth - badgeWidth + 16, font, 22)
        : font;
    const masterHeight = Math.max(
      badges.length ? 58 : 0,
      runHeight(casterLine, leftWidth - badgeWidth, masterSize),
    );
    const noteHeight = runHeight(description, rightWidth);
    const total = split
      ? Math.max(speedHeight + masterHeight, noteHeight)
      : speedHeight + masterHeight + noteHeight;
    const scene = decor && qr && !below && entry.scene?.trim();
    const qrHeight = size + (scene ? 40 : 0);
    const height = Math.max(below ? 0 : qrHeight + 12, total + 18);
    const detailsGap = authorBottom ? 20 : columnsLayout ? 28 : wide ? 16 : 12;
    cursor += detailsGap;
    let rowTop =
      cursor + (height - (split ? speedHeight + masterHeight : total)) / 2;
    if (spread)
      box(
        "notesLine",
        "配速区上沿",
        [pos, cursor - 11, inner, 1.6],
        blue + "50",
      );
    if (split)
      box(
        "notesGutter",
        "说明分隔",
        [pos + leftWidth + gap / 2, cursor + 16, 1.6, height - 32],
        gold + "70",
      );
    function writeLine(
      key: string,
      name: string,
      value: string,
      dh: number,
      indent = 0,
    ) {
      if (value || (key === "notes" && emptyNote))
        text(
          key,
          name,
          [
            pos - 5 + indent + (split && key === "notes" ? leftWidth + gap : 0),
            rowTop - 9,
            (key === "notes" ? rightWidth : leftWidth) + 16 - indent,
            dh + 18,
          ],
          noteMarkup(value, blue, !!decor),
          key === "speed" ? speedFont : key === "master" ? masterSize : font,
          { font: sans, rich: true, weight: 420, lineHeight },
        );
      rowTop += dh;
    }
    writeLine("speed", "配速", speedText, speedHeight);
    badges.forEach((asset, i) => {
      const n = page.node(
        "assetSelector",
        "masterIcon" + i,
        asset.name || "阴阳师技能",
        [
          pos + 3 + i * badgeStep,
          rowTop + masterHeight / 2 - (split ? 19 : 23),
          split ? 38 : 46,
          split ? 38 : 46,
        ],
        5,
        { radius: 23 },
      );
      n.properties.assetLibrary = asset.library;
      n.properties.selectedAsset = asset;
      n.properties.assetName = { visible: false };
    });
    writeLine("master", "阴阳师及技能", casterLine, masterHeight, badgeWidth);
    if (split) rowTop = cursor + (height - noteHeight) / 2;
    writeLine("notes", "打法说明", description, noteHeight);
    if (qr) {
      const x = below ? Math.floor((W - size) / 2) : W - pos - size - 1,
        yy = Math.round(
          cursor + (below ? height + 12 : (height - qrHeight) / 2),
        );
      if (below) {
        label(
          "qrLabel",
          "阵容码归属",
          (numbered ? number + "　" : "") + title,
          pos,
          yy + size / 2,
          x - pos - 22,
          30,
          blue,
          650,
          serif,
          "right",
        );
      }
      const n = page.node(
        "imageNode",
        "qr",
        "本队阵容码",
        [x, yy, size, size],
        10,
      );
      n.properties.image = { url: qr, fit: "contain", effect: "still" };
      n.properties.templateBinding = { kind: "teamQr" };
      if (scene)
        label(
          "qrScene",
          "阵容码场景",
          "原码场景 · " + scene,
          x,
          yy + size + 25,
          size,
          21,
          ink,
          500,
          kai,
          "center",
        );
      ornament(
        "qrCorners",
        "阵容码外角",
        [x - 2, yy - 2, size + 4, size + 4],
        '<path d="M1 22V1H24 M' +
          (size + 3) +
          " " +
          (size - 18) +
          "V" +
          (size + 3) +
          "H" +
          (size - 20) +
          '" stroke="' +
          gold +
          '" stroke-width="2.4" fill="none"/>',
        11,
      );
    }
    if (!qr && !speed && !masterText && !badges.length && emptyNote)
      return cursor - detailsGap;
    return cursor + height + (below ? 12 + size : 0);
  }
  // Old sheets placed the top of the frame on the bottom edge of the banner.
  // Reproduce that geometry only for the previous side of a three-way merge,
  // so reflow does not mistake the old placement for a hand-dragged offset.
  function legacyCredits(id: string) {
    if (mode !== "baseline" || !bannerTeam || !live) return false;
    const own = live.nodes.filter((n) => n.properties.meta?.teamCardId === id);
    const sky = own.find((n) => n.id.endsWith("_page_sky"));
    if (!sky) return false;
    const edge = sky.y! + sky.properties.style.height / 2;
    return own.some(
      (n) =>
        /_page_ringArt\d+$/.test(n.id) &&
        Math.abs(n.y! - n.properties.style.height / 2 - edge) < 1,
    );
  }
  function drawPaper(y: number, h: number) {
    decor?.background(y, h, settings.cover !== false);
    const n = box(
      "page",
      "画纸",
      [0, y, W, Math.ceil(h)],
      theme.paper,
      {},
      -30000,
    );
    // Each wide sheet goes through Flow's individual-page export path.
    n.id = (wide ? "linkedPaper_regular_" : "linkedPaper_long_") + n.id;
    nodes.splice(nodes.length - 1, 1);
    nodes.splice(
      nodes.findIndex((item) => item.y! >= y),
      0,
      n,
    );
  }
  const ending = settings.footer === false ? "" : settings.footerText?.trim();
  const endingHeight = ending ? textHeight(ending, W - 108, 25) : 0;
  function footer(h: number) {
    if (settings.footer === false) return;
    if (ending)
      text(
        "footerText",
        "页尾文字",
        [54, h - 50 - endingHeight, W - 108, endingHeight],
        ending,
        25,
        { color: soft, align: "center" },
      );
    if (decor) decor.foot(h);
    else if (flame)
      ornament(
        "tail",
        "流火收边",
        [0, h - 61, W, 61],
        guideBorder(theme, W, 61),
        -5,
      );
    else edge("tail", h - 66, 132, 0.41, false, 415);
    pic("wings", "梦钥覆羽 · 羽翼与金星", art.foot, [
      W / 2 - 52,
      h - 42,
      104,
      33,
    ]);
  }
  if (!wide) {
    let y = header();
    const intro = settings.prefaceText?.trim();
    if (settings.preface !== false && intro) {
      const introHeight = textHeight(intro, W - 96, 28);
      text("preface", "前言", [48, y - 52, W - 96, introHeight], intro, 28, {
        color: ink,
      });
      y += introHeight + 24;
    }
    project.entries.forEach((e, i) => {
      owner = e.id;
      y = team(e, i, y) + (i === project.entries.length - 1 ? 0 : 84);
    });
    owner = "";
    const height = y + (settings.footer === false ? 20 : 65 + endingHeight);
    footer(height);
    drawPaper(0, height);
  } else
    for (const [i, e] of project.entries.entries()) {
      owner = e.id;
      const start = nodes.length;
      const headingBottom = header();
      const contentStart = nodes.length;
      const headerNodes = nodes.slice(start, contentStart);
      // These layers stay at their original size when the roster is fitted.
      const authorBottom =
        decor && credit && !legacyCredits(e.id)
          ? priorByline
            ? Math.max(
                0,
                ...headerNodes
                  .filter((n) => /_page_(?:author|bio|avatar)$/.test(n.id))
                  .map((n) => n.y! + n.height! / 2),
              )
            : settings.cover === false
              ? headingBottom - 60
              : decor.height
          : 0;
      const bottom = team(e, i, headingBottom, authorBottom);
      const height = 945;
      const body = nodes.slice(start);
      const qr = body.find(
        (n) => n.properties.templateBinding?.kind === "teamQr",
      );
      const lower = qr && settings.qrPosition === "below";
      const reserved = lower ? qr.height! + 12 : 0;
      const limit =
        height - (endingHeight ? 58 + endingHeight : lower ? 52 : 32);
      const qrScene = body.find((n) => n.id.endsWith("_page_qrScene"));
      const sideQR =
        qr && !lower && decor ? qr.height! + (qrScene ? 44 : 0) : 0;
      const fixed = Math.max(
        authorBottom,
        decor && settings.cover !== false ? decor.height : 0,
      );
      // Reserve natural-size notes when possible. Only shrink the entire
      // content area when the roster would otherwise become too small.
      const lowerIndex =
        decor && !lower
          ? body.findIndex((n) => n.id.endsWith("_page_notesLine"))
          : -1;
      const lowerEdge = body[lowerIndex];
      const bandStart = lowerEdge ? lowerEdge.y! - (authorBottom ? 0 : 12) : 0;
      const bandScale =
        bandStart > fixed
          ? (limit - fixed - (bottom - bandStart)) / (bandStart - fixed)
          : 0;
      // With a credit row, use the available margin before reducing note text.
      const keepNotes = bandScale >= (authorBottom ? 0.6 : 0.64);
      const scale = keepNotes
        ? Math.min(1, bandScale)
        : Math.min(
            1,
            (limit - reserved - fixed) / (bottom - reserved - fixed),
            sideQR
              ? (limit - sideQR - fixed) / (qr!.y! - qr!.height! / 2 - fixed)
              : 1,
          );
      const qrTop = sideQR
        ? Math.round(fixed + (qr!.y! - qr!.height! / 2 - fixed) * scale)
        : 0;
      if (scale < 0.6)
        throw Error("「" + e.title + "」内容过长，请精简说明或切换到竖版。");
      const fixedNodes = new Set(headerNodes);
      const fullSizeNotes = new Set(keepNotes ? body.slice(lowerIndex) : []);
      for (const n of body) {
        if (fullSizeNotes.has(n)) {
          n.y! += top + Math.round((bandStart - fixed) * (scale - 1));
          continue;
        }
        if (
          decor &&
          (fixedNodes.has(n) ||
            (bannerTeam &&
              /_page_(team|crest|number|divider|dividerMark)$/.test(n.id)))
        ) {
          n.y! += top;
          continue;
        }
        // Never resample the original QR to a fractional module size.
        if (
          qr &&
          (n === qr ||
            n === qrScene ||
            n.id.endsWith("_page_qrCorners") ||
            n.id.endsWith("_page_qrLabel"))
        ) {
          if (lower)
            n.y =
              top +
              Math.round((bottom - reserved - fixed) * (scale - 1)) +
              n.y!;
          else if (decor) {
            n.y =
              top + qrTop + (n === qrScene ? qr.height! + 25 : qr.height! / 2);
            n.x = W - 61 - qr.width! / 2;
          } else if (!original) {
            n.y =
              top + Math.round(Math.min(n.y! * scale, limit - qr.height! / 2));
            n.x = flame
              ? W - 61 - qr.width! / 2
              : Math.round(
                  W / 2 +
                    (W / 2 - 61) * scale -
                    qr.width! / 2 +
                    Math.max(0, qr.width! * (1 - scale) - 42 * scale),
                );
          } else n.y = top + Math.min(n.y!, limit - qr.height! / 2);
          continue;
        }
        if (columnsLayout) {
          fitGuideLayer(n, body, top + fixed * (1 - scale), scale, flame);
          continue;
        }
        const anchor =
          !original && /_page_(cover|fadeLeft|fadeDown)$/.test(n.id)
            ? W
            : W / 2;
        n.x = anchor + (n.x! - anchor) * scale;
        n.y = top + n.y! * scale;
        const s = n.properties.style;
        // The editor applies a fixed 8px text inset even on a scaled sheet.
        const inset = n.type === "textNode" ? 16 * (1 - scale) : 0;
        s.width = n.width = s.width * scale + inset;
        s.height = n.height = s.height * scale + inset;
        if (n.y! - n.height / 2 < top + 0.01) n.y = top + n.height / 2;
        if (s.textStyle) s.textStyle.fontSize *= scale;
        s.radius = typeof s.radius === "number" ? s.radius * scale : s.radius;
      }
      if (decor && credit && !priorByline) {
        decor.credit(
          top,
          byline,
          bio,
          avatar,
          settings.cover !== false,
          Math.ceil(widePortrait * scale * 1.06),
        );
      }
      footer(top + height);
      drawPaper(top, height);
      top += height + 24;
    }
  return { nodes, edges: [] };
}
