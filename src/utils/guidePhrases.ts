import type {
  GuideMode,
  GuideRules,
  TemplateAsset,
  TeamTemplateData,
  TemplateMemberField,
} from "@/types/teamTemplate";
import { compactPanelRange } from "./guideBounds";
import { guideSpeed, speedLimit, speedMembers } from "./guideSpeed";

// Only unambiguous, attested pairs. Keep alternatives, three-set combinations
// and two-piece stat effects verbatim rather than guessing from initials.
const suits = new Map(
  Object.entries({
    "隐念\n荒骷髅": "隐荒",
    "隐念\n鬼灵歌伎": "隐歌",
    "狂骨\n荒骷髅": "狂荒",
    "狂骨\n鬼灵歌伎": "狂歌",
    "海月火玉\n荒骷髅": "海荒",
    "海月火玉\n鬼灵歌伎": "海歌",
    "破势\n荒骷髅": "破荒",
    "心眼\n荒骷髅": "心荒",
    "针女\n鬼灵歌伎": "针歌",
    "片叶之苇\n荒骷髅": "片荒",
    "恶楼\n土蜘蛛": "恶土",
    "隐念\n土蜘蛛": "隐土",
    "片叶之苇\n土蜘蛛": "片土",
    "狂骨\n土蜘蛛": "狂土",
  }),
);
const names = new Map(
  Object.entries({
    瑶音紧那罗: "SP紧",
    晨晖惠比寿: "SP惠比寿",
    龙吟铃鹿御前: "SP铃鹿",
    因幡辉夜姬: "因幡",
    须佐之男: "须佐",
    鬼王酒吞童子: "鬼吞",
    梦引蝴蝶精: "SP蝴蝶",
    流光追月神: "SP追月",
    云间不见岳: "SP岳",
    炼狱茨木童子: "茨林",
    丑时之女: "丑女",
    座敷童子: "座敷",
    纺愿缘结神: "SP缘",
    神堕八岐大蛇: "SP蛇",
    绘世花鸟卷: "SP花鸟",
    渺念萤草: "SP草",
    伊邪那美: "那美",
    少羽大天狗: "SP小天狗",
    缚骨清姬: "腹肌",
    福悦座敷童子: "SP座敷",
    大夜摩天阎魔: "SP阎魔",
    空相面灵气: "SP面",
    本真三尾狐: "SP三尾",
  }),
);

export const guideName = (value: string) => names.get(value) ?? value;
export const guideSuits = (value: string, rules?: GuideRules) =>
  rules?.suits && Object.prototype.hasOwnProperty.call(rules.suits, value)
    ? rules.suits[value]
    : (suits.get(value) ?? value);

// Use the same collision policy on the portrait, in the speed chain and in
// grouped requirements. Only actual duplicate members may share a label.
export function guideAlias(
  data: TeamTemplateData,
  style: "full" | "short",
  rules?: GuideRules,
) {
  if (style === "full") return (name: string) => name;
  return shortGuideAlias(
    data.members
      .slice(1)
      .flatMap((m) => (m.occupied && m.main ? [m.main.name.trim()] : [])),
    rules,
  );
}

export function shortGuideAlias(names: string[], rules?: GuideRules) {
  const choices = new Map(
    [...new Set(names)].map((name) => [
      name,
      rules?.heroes && Object.prototype.hasOwnProperty.call(rules.heroes, name)
        ? rules.heroes[name]
        : guideName(name),
    ]),
  );
  return (name: string) => {
    const full = name.trim();
    const label = choices.get(full) ?? full;
    if (
      [...choices].some(
        ([other, short]) =>
          other !== full && (other === label || short === label),
      )
    )
      return full;
    return label;
  };
}

// Legacy v1 templates receive "（攻/速）攻暴/爆伤". Parse only the known
// form. A creator's unrelated text must survive intact.
export function guideMainStats(value: string) {
  const parts = value.match(
    /^(（[攻生防速/]+）|[攻生防速X])(（[攻生防命抗/]+）|[攻生防命抗X])((?:[攻生防暴X]|爆伤|暴伤)(?:\/(?:[攻生防暴X]|爆伤|暴伤))*)$/,
  );
  if (!parts) return value;
  return parts
    .slice(1)
    .map((part) =>
      part
        .replace(/[（）]/g, "")
        .replaceAll("/", "·")
        .replaceAll("爆伤", "暴伤"),
    )
    .join("/");
}

// Shift the decimal point as text. No rounded-up thresholds and no invented
// percentage units for opaque scores.
export function guideMetric(value: string) {
  return value
    .replace(/^伤害输出/, "输出")
    .replaceAll("暴击伤害", "暴伤")
    .replace(
      /≥([1-9]\d{0,3})(\d{2})00$/,
      (_, whole: string, decimal: string) => {
        const fraction = decimal.replace(/0+$/, "");
        return "≥" + whole + (fraction ? "." + fraction : "") + "w";
      },
    );
}

/** A card can name the cap's source, but cannot know its rolled speed yet. */
export function memberSpeedLabels(
  data: TeamTemplateData,
  alias = guideName,
  fullBounds = false,
) {
  const active = speedMembers(data, alias, fullBounds);
  const speeds = data.members.map((m) => m.fields?.speed);
  for (const m of active) {
    if (m.boundBy === null) {
      if (m.defaultLower || m.defaultUpper) {
        const limit = speedLimit(m);
        speeds[m.slot] = limit ? "速度 " + limit : undefined;
      }
      continue;
    }
    const source = active.find((a) => a.slot === m.boundBy)!;
    speeds[m.slot] =
      m.min === null || m.defaultLower
        ? "慢于" + source.name
        : m.min + "≤速<" + source.name;
  }
  return speeds;
}

// Keep the original mode lossless. Only suggested cards use the community's
// broad-crit shorthand. Exact cards omit only matching default endpoints.
export function guideRanges(
  value: string,
  mode: GuideMode,
  main?: TemplateAsset | null,
  rules?: GuideRules,
) {
  if (mode === "original") return value;
  return value
    .split(/\r?\n/)
    .map((line) => {
      const raw = guideMetric(line);
      if (rules?.bounds === "full") return raw;
      const shortened = compactPanelRange(raw, main);
      if (!shortened || mode !== "suggested" || rules?.crit === "numeric")
        return shortened;
      const crit = /^暴击 (\d+(?:\.\d+)?)–(\d+(?:\.\d+)?)%$/.exec(raw);
      if (!crit || shortened.includes("≤")) return shortened;
      const [, min, cap] = crit;
      if (
        Number(cap) < 200 ||
        Number(min) <= 0 ||
        Number(min) > 100 ||
        Number(min) >= Number(cap)
      )
        return shortened;
      return Number(min) === 100 ? "满暴" : min + "暴";
    })
    .filter(Boolean)
    .join("\n");
}

export const isCritLabel = (text: string) =>
  /^(满|\d+(?:\.\d+)?)暴$/.test(text);

export function guideMemberField(
  field: TemplateMemberField,
  value: string,
  mode: GuideMode = "exact",
  main?: TemplateAsset | null,
  rules?: GuideRules,
) {
  switch (field) {
    case "sets":
      return guideSuits(value, rules);
    case "mainStats":
      return guideMainStats(value);
    case "metric":
    case "highestStat":
    case "bonus":
      return guideMetric(value);
    case "ranges":
      return guideRanges(value, mode, main, rules);
    default:
      return value;
  }
}

export const guideEscape = (value = "") =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");

// A slot stays together. If the three slots do not fit, break at a slash
// instead of separating candidates belonging to the same position.
export function guideStatsHtml(value: string, width: number, fontSize: number) {
  const raw = guideMainStats(value);
  if (!raw || raw === value) return guideEscape(value);
  const measure = (v: string) =>
    Array.from(v).reduce(
      (w, c) => w + (c === "/" || c === "·" ? 0.46 : c === "X" ? 0.8 : 1),
      0,
    );
  const max = width - 19;
  const parts = raw.split("/");
  let lines = [raw];
  if (measure(raw) * Math.min(fontSize, 13) > max) {
    const cuts = [1, 2].map((i) => [
      parts.slice(0, i).join("/") + "/",
      parts.slice(i).join("/"),
    ]);
    const longest = (rows: string[]) => Math.max(...rows.map(measure));
    lines = longest(cuts[0]) < longest(cuts[1]) ? cuts[0] : cuts[1];
  }
  const scale = Math.min(
    100,
    Math.floor((100 * max) / (fontSize * Math.max(...lines.map(measure)))),
  );
  return (
    '<span style="white-space:nowrap;font-size:' +
    scale +
    '%">' +
    lines.map(guideEscape).join("<br>") +
    "</span>"
  );
}

export function guideSpeedHtml(
  data: TeamTemplateData,
  mode: Exclude<GuideMode, "original">,
  color: string,
  alias = guideName,
  fullBounds = false,
) {
  const speed = guideSpeed(data, mode, alias, fullBounds);
  if (!speed.text) return "";
  const colorNumbers = (text: string) =>
    guideEscape(text).replace(
      /\d+(?:\.\d+)?/g,
      (value) => '<span style="color:' + color + '">' + value + "</span>",
    );
  const nowrap = (chunk: string) =>
    '<span style="display:inline-block;white-space:nowrap">' +
    colorNumbers(chunk) +
    "</span>";
  // Wrap a long chain between names, never between a name and its copy number.
  const chain = speed.inferred
    ? speed.text.split(" > ").map(nowrap).join(" &gt; ")
    : speed.text
        .split(/(（[^）]+）)/)
        .map((chunk) =>
          chunk.startsWith("（") ? nowrap(chunk) : colorNumbers(chunk),
        )
        .join("");
  return (
    (speed.inferred
      ? '<span style="font-size:85%;color:' + color + '">建议 </span>'
      : "") +
    chain +
    (speed.note
      ? '<br><span style="font-size:82%">' +
        colorNumbers(speed.note) +
        "</span>"
      : "")
  );
}
