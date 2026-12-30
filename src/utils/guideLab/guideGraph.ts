import { themeLayout } from "@/configs/themePack";
import { guideHeightLimit, guideNodeLimit } from "@/types/dojo";
import { kai, serif } from "@/configs/originals/card";
import type { GraphDocument } from "@/ts/schema";
import { linkedTeamTheme } from "../linkedTeamArt";
import {
  bodyWidth as width,
  inset as x,
  linkedPage,
  oneLineSize,
  pageWidth,
  textHeight,
} from "../linkedTeamLayout";
import type { LinkedGroup } from "../linkedTeams";
import { guideBuildSummary } from "./buildSummary";
import { guideHeroKey, type GuideDraft } from "./draft";
import { guidePortraits } from "./guidePortraits";
import type { GuideProject } from "./guideProject";

type Match = GuideDraft["matchups"][number];
type Change = Match["changes"][number];
type Build = GuideDraft["builds"][number];
const hands = ["一手", "二手", "三手", "四手", "五手"];
const statLabels = new Map([
  ["速度", "速"],
  ["攻击", "攻"],
  ["生命", "生"],
  ["防御", "防"],
  ["命中", "命"],
  ["效果命中", "命"],
  ["抵抗", "抗"],
  ["效果抵抗", "抗"],
  ["暴击", "暴"],
  ["暴击伤害", "暴伤"],
]);
const number = (n: number) => String(n + 1).padStart(2, "0");
function tooLong(): never {
  throw new RangeError("攻略内容过长，请拆成多张画布后生成。");
}
function labelOf(base: Match["base"][number], i: number, total: number) {
  const raw = base.label?.trim() ?? "";
  const match = /^(\d+)\s*(?:[·.、]\s*|$)/.exec(raw);
  const suffix = match ? raw.slice(match[0].length) : raw;
  const no = match?.[1] ?? (total > 1 ? String(i + 1) : "");
  return "我方翻牌" + no + (suffix ? "（" + suffix + "）" : "");
}
function changeText(
  c: Change,
  labels: string[],
  buildLabels: (string[] | undefined)[],
) {
  const parts: string[] = [];
  if (c.baseRef != null && labels.length > 1) parts.push(labels[c.baseRef]);
  if (c.when) parts.push(c.when);
  const lineup = c.fullPicks;
  if (lineup) {
    parts.push(
      lineup
        .map((names, i) => (buildLabels[i] ?? names).join("/") || "待定")
        .join(" + "),
    );
  } else
    for (const [i, hand] of hands.entries()) {
      const choices = buildLabels[i] ?? c.pickOverrides[String(i + 1)];
      if (choices?.length)
        parts.push(
          hand + (c.inferredSlot ? "（待确认）" : "") + " " + choices.join("/"),
        );
    }
  if (c.unplaced?.length) parts.push("手位待确认 · " + c.unplaced.join("/"));
  return parts.join(" → ");
}

// The local extractor retains the author's sentences alongside the changes.
// Prefer the author's prose when it already expresses the same change. Never
// drop an extra full lineup or a hand that the source did not actually name.
function inNotes(c: Change, notes: string[]) {
  if (!c.when || c.fullPicks || c.unplaced?.length) return false;
  const picks = Object.entries(c.pickOverrides);
  if (!picks.length) return false;
  const norm = (s: string) => s.replace(/[\s，,：:]/g, "").toLowerCase();
  return notes.some((note) => {
    const text = norm(note);
    const offset = text.indexOf(norm(c.when));
    if (offset < 0) return false;
    const after = text.slice(offset + norm(c.when).length);
    return picks.every(([slot, names]) =>
      names.every((name) => {
        const pos = after.indexOf(norm(name));
        if (pos < 0) return false;
        if (c.inferredSlot) return true;
        const preceding = after.slice(0, pos);
        const matches = preceding.match(/[1-5一二三四五]/g);
        const last = matches?.[matches.length - 1];
        return last === slot || last === hands[Number(slot) - 1][0];
      }),
    );
  });
}
function joinNotes(notes: string[]) {
  return notes
    .map((s, i) =>
      i < notes.length - 1 && !/[。？！!?；;]$/.test(s) ? s + "。" : s,
    )
    .join("");
}
function equipment(build: Build) {
  const stats = build.main246.map((group) =>
    group?.length ? group.map((v) => statLabels.get(v) ?? v).join("或") : "X",
  );
  const main = stats.some((s) => s !== "X") ? stats.join("/") : "";
  const pair = build.twoPiece?.replace(/(?:加成)?两件套$/, "2");
  const desc = [
    build.sets,
    [main, pair].filter(Boolean).join(" + "),
    build.metric && build.metric + "优先",
  ]
    .filter(Boolean)
    .join("　");
  const demands = build.requirements.map((r) => {
    const label =
      r.kind === "soft" ? "建议" : r.kind === "fallback" ? "备选" : "";
    return !label || r.value.startsWith(label) ? r.value : label + r.value;
  });
  const extras = build.notes.filter(
    (n) => !build.requirements.some((r) => r.value === n),
  );
  return { desc, demands: demands.join(" · "), extras: extras.join("；") };
}

function referencedBuildLabels(builds: Build[]) {
  const labels = new Map<string, { hero: string; label: string }>();
  for (const build of builds) {
    if (!build.buildId) continue;
    const hero = guideHeroKey(build.hero);
    const label = guideBuildSummary(build);
    if (
      label &&
      builds.some((b) => b !== build && guideHeroKey(b.hero) === hero)
    )
      labels.set(build.buildId, { hero, label });
  }
  return labels;
}

export function buildGuideGraph(
  draft: GuideDraft,
  themeId = "builtin-sakura",
  project?: Pick<GuideProject, "id" | "keys">,
): GraphDocument {
  const theme = linkedTeamTheme(themeId);
  const dark =
    themeLayout(themeId) === "builtin-moon" ||
    themeLayout(themeId) === "builtin-pulse";
  const blue = dark ? "#95cfff" : "#1459b3";
  const violet = dark ? "#d2bbff" : "#6543a1";
  const bronze = dark ? "#efca8b" : "#815224";
  const gold = dark ? "#cda970" : "#ad7c41";
  const paper = dark
    ? theme.paper
    : themeLayout(themeId) === "builtin-ink"
      ? "#fffdf8"
      : theme.surface;
  const owner: LinkedGroup = {
    title: "",
    scene: "",
    speed: "",
    operation: "",
    members: [],
  };
  let count = 0;
  let entryId: string | undefined;
  let part = "cover";
  const page = linkedPage({ ...theme, paper }, owner, ({ node, key }) => {
    if (++count > guideNodeLimit) tooLong();
    if (project) {
      node.id = `guide_${entryId ?? project.id}_${part}_${key}`;
      node.properties.meta = {
        ...node.properties.meta,
        ...(entryId ? { dojoEntryId: entryId } : { dojoShared: true }),
      };
    }
    if (node.type === "assetSelector") {
      node.zIndex = 20 + count;
      node.properties.assetFit = "cover";
      node.properties.style.fill = paper;
    }
  });
  const portraits = guidePortraits(page, theme, violet);
  const buildLabels = referencedBuildLabels(draft.builds);
  function labelPicks(picks: string[][], refs: Change["buildRefs"]) {
    if (!refs) return [];
    return picks.map((names, slot) => {
      const candidates = refs[String(slot + 1)];
      if (!candidates) return;
      const labeled = names.map((name, index) => {
        const id = candidates[index];
        const build = id ? buildLabels.get(id) : undefined;
        return build?.hero === guideHeroKey(name)
          ? `${name}（${build.label}）`
          : name;
      });
      if (labeled.some((name, index) => name !== names[index])) return labeled;
    });
  }
  const title = draft.title.trim() || "斗技攻略";
  let y = 0;
  function check() {
    if (y + 58 > guideHeightLimit || !Number.isFinite(y)) tooLong();
  }
  function text(
    key: string,
    name: string,
    value: string,
    size: number,
    options: Parameters<typeof page.text>[5] = {},
    left = x,
    w = width,
  ) {
    if (!value.trim()) return;
    const h = textHeight(value, w, size);
    page.text(key, name, [left, y, w, h], value, size, options);
    y += h;
    check();
  }
  function divider() {
    page.ornament(
      "line",
      "对局分隔线",
      [x, y + 18, width, 4],
      `<path d="M0 2H${width}" stroke="${gold}" stroke-width="2" opacity=".56" stroke-dasharray="3 7"/>`,
    );
    y += 54;
  }
  function section(label: string) {
    const line = (width - 356) / 2;
    page.ornament(
      "chapter",
      "卷尾题花",
      [x, y, width, 80],
      `<path d="M4 40H${line - 15}M${width - 4} 40H${width - line + 15}" stroke="${gold}" stroke-width="2"/>
      <path d="M${line} 40l8-8 8 8-8 8z M${width - line} 40l-8-8-8 8 8 8z" fill="${gold}"/>`,
    );
    page.text("section", "章节标题", [x, y, width, 80], label, 50, {
      align: "center",
      weight: 800,
      font: kai,
      color: bronze,
    });
    y += 102;
  }
  function frame(top: number) {
    const h = y - top;
    const corner = '<path d="M2 31V13H23V2H13V23H2M2 13H13V2H31"/>';
    page.ornament(
      "corners",
      "回纹边框",
      [x, top, width, h],
      `<g fill="none" stroke="${gold}" stroke-width="1.8" opacity=".85">
      <path d="M28 2H${width - 28}M28 ${h - 2}H${width - 28}M2 28V${h - 28}M${width - 2} 28V${h - 28}"/>
      ${corner}<g transform="translate(${width} 0) scale(-1 1)">${corner}</g>
      <g transform="translate(0 ${h}) scale(1 -1)">${corner}</g>
      <g transform="translate(${width} ${h}) scale(-1 -1)">${corner}</g></g>`,
    );
  }
  function noteBox(notes: string[], lines: { key: string; value: string }[]) {
    if (!notes.length && !lines.length) return;
    text("noteHeading", "备注题签", "备注", 40, {
      font: kai,
      color: bronze,
      weight: 780,
    });
    y += 6;
    const top = y;
    y += 20;
    for (const { key, value } of lines)
      text(
        key,
        "条件变阵",
        value,
        32,
        { color: theme.accent, weight: 650 },
        x + 24,
        width - 48,
      );
    if (notes.length)
      text(
        "operations",
        "操作要点",
        joinNotes(notes),
        35,
        { weight: 540 },
        x + 24,
        width - 48,
      );
    y += 20;
    frame(top);
  }
  function battle(m: Match, i: number) {
    const keys = project?.keys.matchups[i];
    entryId = keys?.id;
    part = "battle";
    divider();
    const raw = m.condition.trim() || "通用打法";
    const split = raw.match(/^(.+?)[(（]([^()（）]+)[)）]$/);
    const heading = (split?.[1] ?? raw).replace(/^vs[. ]*/i, "");
    const main =
      !m.base.length && raw === "通用" ? "通用打法" : "vs " + heading;
    const size = oneLineSize(main, width - 96, 48, 39);
    page.ornament(
      "numberRing",
      "对局笔圈",
      [x, y + 3, 76, 76],
      `<path d="M68 49C59 80 7 76 5 39C3 5 49 -5 65 19C36 -2 11 16 13 40C16 69 53 74 68 49" fill="${blue}"/>
     <path d="M19 13C54 -9 89 33 62 59C72 29 54 8 19 13" fill="${theme.accent}"/>
     <path d="M9 48Q21 77 55 63M24 7Q65 -2 73 39" stroke="${gold}" stroke-width="2" fill="none"/>`,
    );
    page.text("matchNo", "对局序号", [x, y + 2, 76, 76], number(i), 31, {
      weight: 800,
      font: serif,
      align: "center",
    });
    const h = Math.max(82, textHeight(main, width - 96, size));
    page.text("match", "对局条件", [x + 91, y, width - 96, h], main, size, {
      font: kai,
      weight: 800,
    });
    y += h;
    if (split)
      text(
        "matchDetail",
        "对局补充",
        "（" + split[2] + "）",
        35,
        { color: blue, font: kai, weight: 650 },
        x + 80,
        width - 80,
      );
    const labels = m.base.map((base, j) => labelOf(base, j, m.base.length));
    for (const [j, base] of m.base.entries()) {
      part = `base_${keys?.base[j] ?? j}`;
      y += 20;
      const available = base.onmyoji.length ? width - 360 : width;
      text(
        "route",
        "翻牌方案",
        labels[j],
        40,
        { color: blue, font: kai, weight: 750 },
        x,
        available,
      );
      y += 13;
      y = portraits.lineup(base, y) + 14;
      const builds = labelPicks(base.picks, base.buildRefs).flatMap(
        (names, slot) => (names ? [`${hands[slot]} ${names.join("/")}`] : []),
      );
      text("buildRefs", "翻牌御魂配置", builds.join(" · "), 30, {
        color: theme.accent,
        weight: 600,
      });
      check();
    }
    part = "battle";
    y += 14;
    const changes = m.changes.flatMap((change, index) => {
      const picks =
        change.fullPicks ??
        hands.map((_, slot) => change.pickOverrides[String(slot + 1)] ?? []);
      const builds = labelPicks(picks, change.buildRefs);
      if (!builds.some(Boolean) && inNotes(change, m.operations)) return [];
      const value = changeText(change, labels, builds);
      return value
        ? [{ key: `change_${keys?.changes[index] ?? index}`, value }]
        : [];
    });
    noteBox(m.operations, changes);
    y += 22;
  }

  // A single full-width illustration leaves the rest of the page for the guide.
  const art = page.node(
    "imageNode",
    "art",
    theme.artName,
    [0, 0, pageWidth, 432],
    -60,
  );
  art.properties.image = { url: theme.art, fit: "cover", effect: "still" };
  page.box(
    "wash",
    "题图淡边",
    [0, 340, pageWidth, 92],
    `linear-gradient(180deg,${paper}00,${paper})`,
    {},
    -50,
  );
  y = 434;
  if (title !== "斗技攻略" && draft.matchups.length) {
    page.ornament(
      "headingLine",
      "卷首题线",
      [x, y, width, 54],
      `<path d="M285 27H385M587 27H687" stroke="${gold}" stroke-width="2"/><path d="M384 27l6-6 6 6-6 6z M588 27l-6-6-6 6 6 6z" fill="${gold}"/>`,
    );
    text("category", "栏目", "斗技攻略", 29, {
      color: bronze,
      weight: 700,
      align: "center",
      font: serif,
    });
  }
  text("title", "攻略标题", title, oneLineSize(title, width, 84, 54), {
    weight: 800,
    font: kai,
    align: "center",
  });
  y += 16;
  draft.matchups.forEach(battle);

  if (draft.builds.length) {
    entryId = undefined;
    part = "builds";
    y += 30;
    section("御魂配置");
    const top = y;
    y += 22;
    for (const [index, build] of draft.builds.entries()) {
      entryId = project?.keys.builds[index];
      const { desc, demands, extras } = equipment(build);
      const name = number(index) + "  " + (build.hero || "未指定");
      const start = y;
      const font = oneLineSize(name, 236, 32, 26);
      const h = textHeight(name, 236, font);
      page.text("hero", "配装式神", [x + 22, y, 236, h], name, font, {
        color: blue,
        weight: 700,
      });
      const col = x + 264,
        w = width - 286;
      text("equipment", "御魂与主属性", desc, 32, { weight: 650 }, col, w);
      text(
        "requirements",
        "属性要求",
        demands,
        30,
        { color: theme.accent, weight: 600 },
        col,
        w,
      );
      y = Math.max(y, start + h);
      if (extras)
        text(
          "buildNotes",
          "配装备注",
          extras,
          30,
          { weight: 500 },
          x + 22,
          width - 44,
        );
      if (index + 1 < draft.builds.length) {
        y += 11;
        page.box(
          "buildRule",
          "配装分隔线",
          [x + 28, y, width - 56, 1],
          theme.line,
        );
        y += 13;
      }
      check();
    }
    y += 22;
    entryId = undefined;
    frame(top);
  }
  if (draft.onmyoji.length) {
    entryId = undefined;
    part = "onmyoji";
    y += 52;
    section("阴阳师技能");
    const top = y;
    y += 22;
    for (const [i, o] of draft.onmyoji.entries()) {
      entryId = project?.keys.onmyoji[i];
      const face = portraits.master(o.name);
      if (face.asset) portraits.draw(face, x + 30, y + 4, 84);
      const col = x + (face.asset ? 126 : 24),
        w = x + width - 24 - col;
      const start = y;
      const skills = [o.name, o.skills.join(" + ")].filter(Boolean).join("　");
      text(
        "skills",
        "阴阳师技能",
        skills || (project && !o.when ? "阴阳师待定" : ""),
        34,
        { color: blue, weight: 700 },
        col,
        w,
      );
      text("scene", "适用场景", o.when, 32, { weight: 500 }, col, w);
      y = Math.max(y, start + 90) + (i === draft.onmyoji.length - 1 ? 0 : 18);
    }
    y += 22;
    entryId = undefined;
    frame(top);
  }
  if (draft.unresolved.length) {
    entryId = undefined;
    part = "unresolved";
    y += 44;
    section("待核实");
    for (const [index, item] of draft.unresolved.entries())
      text(
        `item_${project?.keys.unresolved[index] ?? index}`,
        "待核实",
        item,
        30,
      );
  }
  y += 26;
  check();
  entryId = undefined;
  part = "paper";
  return page.finish(title, y, true);
}
