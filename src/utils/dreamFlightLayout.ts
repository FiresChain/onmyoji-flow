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

const gold = "#B38A50",
  soft = "#535E76";
const theme = {
  ...linkedTeamTheme(dreamFlightId),
  pvp: { ...linkedTeamTheme("pvp-fwz-40").pvp!, gold },
};
const { ink, accent: blue, paper } = theme;
const art = studioArt["pvp-fwz-40"]!;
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
        sets: icons.length && pref.suits === "icons" ? "" : set,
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

function noteMarkup(value: string) {
  return (
    "<p>" +
    guideEscape(value)
      .replace(
        /^(配速|要求|操作|替换|技能|说明)(?=　)/gm,
        '<strong style="color:' + blue + '">$1</strong>',
      )
      .replace(
        /全队攻击最高|[0-9]+(?:\.[0-9]+)?(?=\s*(?:＞|&gt;|%))/g,
        (m) => '<strong style="color:#AC4736">' + m + "</strong>",
      )
      .replaceAll("\n", "<br>") +
    "</p>"
  );
}

// Vertical sheets share one header. Wide sheets own their header and paper.
// All editable content IDs follow the entry and slot, never the current rank.
export function buildDreamFlight(
  project: DojoProject,
  images: ReadonlyMap<string, string>,
  live?: GraphDocument,
): GraphDocument {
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
  function pic(
    key: string,
    name: string,
    url: string,
    r: Rect,
    opacity = 1,
    z = -9,
  ) {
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
  function header() {
    const cover = settings.cover !== false;
    const title =
      settings.title === false ? "" : line(project.title) || "阵容攻略";
    const sub = settings.subtitle === false ? "" : line(project.note);
    const author = settings.authorContent;
    const enabled = settings.author !== false;
    const byline =
      enabled && settings.authorName !== false
        ? line(author?.name ?? project.byline ?? "")
        : "";
    const bio =
      enabled && settings.authorBio !== false ? line(author?.bio ?? "") : "";
    const avatar =
      enabled && settings.authorAvatar !== false ? author?.avatar : "";
    const credit = !!(byline || bio || avatar);
    const heading = !!(title || sub);
    if (wide) {
      if (cover) {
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
      if (cover)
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
  function team(entry: DojoEntry, index: number, y: number) {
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
    if (wide)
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
    box(
      "wash",
      "编号浅底",
      [0, y - 44, wide ? 940 : W, 88],
      `linear-gradient(90deg,${gold}19 0%,${blue}0C 26%,${blue}00 72%)`,
    );
    const numbered = settings.numbers !== false;
    if (numbered) {
      ornament(
        "crest",
        "编号金菱",
        [0, y - 50, 176, 100],
        '<path d="M3 6H10L7 94H3Z" fill="' +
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
        19,
        y + 1,
        126,
        76,
        blue,
        700,
        digits,
        "center",
      );
    }
    const labelX = numbered ? 176 : pos - 8;
    const titleWidth = (wide ? 666 : 986) - labelX;
    const ts = oneLineSize(title, titleWidth, 45, 23);
    const h = Math.max(92, textHeight(title, titleWidth, ts));
    const duration = title.match(/^(.+?)\s+(\d+(?:\.\d+)?\s*秒)$/u);
    const caption = duration
      ? "<p>" +
        guideEscape(duration[1]) +
        '　<span style="color:#905E2C;font-family:KaiTi,serif">' +
        guideEscape(duration[2]) +
        "</span></p>"
      : title;
    text("team", "阵容名称", [labelX, y - 46, titleWidth, h], caption, ts, {
      font: serif,
      weight: 750,
      rich: !!duration,
    });
    nodes[nodes.length - 1].properties.templateBinding = {
      kind: "text",
      field: "teamName",
    };
    const cy = y + (wide ? 135 : 141) + (h - 92),
      diam = wide ? 142 : 133,
      r = diam / 2;
    let cursor = columns.length ? cy + r + 9 : y - 46 + h;
    if (columns.length > 1)
      box(
        "row",
        "同队头像连带",
        [pos + col / 2, cy - r * 0.76, inner - col, r * 1.52],
        `linear-gradient(90deg,${blue}18,#808ac929 55%,${blue}15)`,
        {},
        -15,
      );
    columns.forEach(({ asset, slot }, j) => {
      const x = pos + col * (j + 0.5);
      ornament(
        "ring" + slot,
        "头像细环",
        [x - r - 6, cy - r - 6, diam + 12, diam + 12],
        '<circle cx="' +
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
      const n = page.node(
        "assetSelector",
        "hero" + slot,
        asset.name,
        [x - r, cy - r, diam, diam],
        5,
        { radius: r, fill: "white", stroke: blue + "50", strokeWidth: 2.5 },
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
    const row = (
      field: "name" | "skills" | "sets" | "stats" | "metric" | "extra",
      name: string,
      size: number,
      color: string,
      weight: number,
    ) => {
      const cells = columns.map((m) => ({
        m,
        value: m[field],
        size: oneLineSize(m[field], col - 2, size, wide ? 20 : 18),
      }));
      const height = Math.max(
        0,
        ...cells.map((c) =>
          c.value ? textHeight(c.value, col - 2, c.size) - (wide ? 13 : 8) : 0,
        ),
      );
      if (!height) return;
      cells.forEach(({ m, value, size }, j) => {
        text(
          field + m.slot,
          name,
          [pos + col * j + 1, cursor - 7, col - 2, height + 14],
          value,
          size,
          { color, weight, align: "center", lineHeight: 1.2 },
        );
      });
      cursor += height;
    };
    row("name", "式神名称", wide ? 34 : 30, ink, 700);
    if (settings.skills !== false)
      row("skills", "技能要求", wide ? 26 : 24, soft, 450);
    if (settings.builds !== false) {
      const band = cursor + 11;
      cursor = band + 6;
      const hasIcons = columns.some((m) => m.icons.length);
      const iconsOnly = project.presentation.suits === "icons";
      if (hasIcons) {
        const size = wide ? 52 : 40;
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
      if (!hasIcons || !iconsOnly)
        row("sets", "御魂组合", wide ? 31 : 25.5, blue, 700);
      row("stats", "二四六号位", wide ? 30 : 26, ink, 520);
      row("metric", "计算指标", wide ? 27 : 24.7, soft, 450);
      row("extra", "属性要求", wide ? 25 : 22, ink, 500);
      if (cursor > band + 6) {
        cursor += 6;
        edge("lowEdge", band + 42, 218, 0.34, true, wide ? 405 : 288);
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
          `linear-gradient(95deg,#45559E0B,#5064AA11 55%,#45559E0A)`,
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
              "#45579b0b",
            );
          if (j)
            box(
              "gutter" + slot,
              "配装列间留白",
              [x - 3, band, 6, cursor - band],
              paper,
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
        ? unit * Math.max(2, Math.round(234 / unit))
        : 234
      : 0;
    const below = qr && settings.qrPosition === "below";
    const width = inner - (qr && !below ? size + (wide ? 47 : 35) : 0);
    const font = wide ? 29 : 28;
    const lineHeight = wide ? 1.52 : 1.55;
    const speedText = speed
      .split("\n")
      .map((part) => {
        if (
          !part.startsWith("配速") ||
          textHeight(part, width + 16, font) <= Math.ceil(font * 1.3) + 17
        )
          return part;
        const at = Math.max(part.lastIndexOf("＞"), part.lastIndexOf(">"));
        return at < 0
          ? part
          : part.slice(0, at + 1) + "\n" + part.slice(at + 1).trimStart();
      })
      .join("\n");
    const runHeight = (value: string, w: number) =>
      value
        ? Math.round((textHeight(value, w + 16, font) - 17) / (1.3 * font)) *
          font *
          lineHeight
        : 0;
    const badgeWidth = badges.length * 56;
    const speedHeight = runHeight(speedText, width);
    const masterHeight = Math.max(
      badges.length ? 58 : 0,
      runHeight(masterText, width - badgeWidth),
    );
    const noteHeight = runHeight(description, width);
    const total = speedHeight + masterHeight + noteHeight;
    const height = Math.max(below ? 0 : size + 12, total + 18);
    cursor += wide ? 16 : 12;
    let rowTop = cursor + (height - total) / 2;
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
          [pos - 5 + indent, rowTop - 9, width + 16 - indent, dh + 18],
          noteMarkup(value),
          font,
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
        [pos + 3 + i * 56, rowTop + masterHeight / 2 - 23, 46, 46],
        5,
        { radius: 23 },
      );
      n.properties.assetLibrary = asset.library;
      n.properties.selectedAsset = asset;
      n.properties.assetName = { visible: false };
    });
    writeLine("master", "阴阳师及技能", masterText, masterHeight, badgeWidth);
    writeLine("notes", "打法说明", description, noteHeight);
    if (qr) {
      const x = below ? Math.floor((W - size) / 2) : W - pos - size - 1,
        yy = Math.round(cursor + (below ? height + 12 : (height - size) / 2));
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
      return cursor - (wide ? 16 : 12);
    return cursor + height + (below ? 12 + size : 0);
  }
  function drawPaper(y: number, h: number) {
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
    edge("tail", h - 66, 132, 0.41, false, 415);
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
      const bottom = team(e, i, header());
      const height = 945;
      const body = nodes.slice(start);
      const qr = body.find(
        (n) => n.properties.templateBinding?.kind === "teamQr",
      );
      const lower = qr && settings.qrPosition === "below";
      const reserved = lower ? qr.height! + 12 : 0;
      const limit =
        height - (endingHeight ? 58 + endingHeight : lower ? 52 : 32);
      const scale = Math.min(1, (limit - reserved) / (bottom - reserved));
      if (scale < 0.6)
        throw Error("「" + e.title + "」内容过长，请精简说明或切换到竖版。");
      for (const n of body) {
        // Never resample the original QR to a fractional module size.
        if (
          qr &&
          (n === qr ||
            n.id.endsWith("_page_qrCorners") ||
            n.id.endsWith("_page_qrLabel"))
        ) {
          if (lower)
            n.y = top + Math.round((bottom - reserved) * (scale - 1)) + n.y!;
          else n.y = top + Math.min(n.y!, limit - qr.height! / 2);
          continue;
        }
        n.x = W / 2 + (n.x! - W / 2) * scale;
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
      footer(top + height);
      drawPaper(top, height);
      top += height + 24;
    }
  return { nodes, edges: [] };
}
