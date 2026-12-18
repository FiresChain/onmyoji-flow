import { commonHeroes, extractGuide, normalize } from "./extractor.js";
import { scoreGuideSlots } from "./offline-link-marked.js";
import { routeGuideFragment } from "./offline-router.js";

export const GUIDE_LAB_MAX_TEXT_LENGTH = 20_000;
const MAX_FRAGMENT_LENGTH = 1_200;
const MAX_ROWS = 300;
const MAX_NAMES_PER_ROW = 24;
const MAX_EXTRA_NAMES = 2_000;
const MAX_NAME_LENGTH = 40;

const extraHeroes = [
  "八岐大蛇",
  "神堕八岐大蛇",
  "鬼王酒吞童子",
  "酒吞童子",
  "酒吞",
  "天剑韧心鬼切",
  "禅心云外镜",
  "蝉冰雪女",
  "夜溟彼岸花",
  "空相面灵气",
  "面灵气",
  "因幡辉夜姬",
  "孔雀明王",
  "初翎山风",
  "缚骨清姬",
  "鬼童丸",
  "不见岳",
  "妖刀姬",
  "妖刀",
  "UR妖刀",
  "SP妖刀姬",
  "祸津神",
  "SP祸",
  "SSR大蛇",
  "小白",
  "神启荒",
  "骁浪荒川",
  "浪川",
  "荒川之主",
  "咲耶姬",
  "伊邪那美",
  "御怨般若",
  "芋圆",
  "稻荷神御馔津",
  "SP御馔津",
  "言灵",
  "镰鼬",
  "摩托",
  "化鲸",
  "卑弥呼",
  "葛叶",
  "须佐",
  "帝释",
  "日和坊",
  "惠比寿",
  "桃花妖",
  "童男",
  "童女",
  "萤草",
  "花鸟卷",
  "缘结神",
  "丑时之女",
  "山风",
  "久次良",
  "白无常",
  "黑无常",
  "大岳丸",
  "铃彦姬",
  "神乐",
  "晴明",
  "源赖光",
  "源博雅",
  "博雅",
  "八百比丘尼",
  "比丘尼",
  "藤原道长",
  "道长",
];

export interface LabScore {
  hero: string;
  slot: 4 | 5;
  score: number;
  suggested: boolean;
}

export interface LabRow {
  text: string;
  route: ReturnType<typeof routeGuideFragment>;
  names: string[];
  scores: LabScore[];
  rule: { slot: number; hero: string }[];
  warning?: string;
}

interface LabResult {
  draft: ReturnType<typeof extractGuide>;
  rows: LabRow[];
  warning?: string;
}

interface LabScores {
  scores: LabScore[];
  warning?: string;
}

interface Fragment {
  text: string;
  kind: "matchup" | "build" | "skill";
}

interface RuleChange {
  evidence: string;
  pickOverrides: Record<string, string[]>;
}

interface RuleBlock {
  evidence: string;
  changes: RuleChange[];
  base: { picks: string[][] }[];
}

const separators = new RegExp(
  [
    String.raw`(?<vs>(?:(?<![A-Za-z0-9])|(?<=^BV[A-Za-z0-9]{10}))(?:r?vs[.．]?(?=$|[\s:：\u3400-\u9fff])|对阵(?=[\s:：])|对局(?=[:：])))`,
    String.raw`(?<lineup>(?:我方(?:阵容)?|阵容|方案|翻牌|队伍|我队|组合|阵型|主队|守方|进攻方|推荐队伍|推荐阵容)[ \t　]*[A-Za-z0-9０-９一二三四五六七八九十]*(?:[ \t　]*[（(][^）)\r\n]{1,32}[）)])?[ \t　]*[:：])`,
    String.raw`(?<note>(?:备注|说明|操作建议|操作|注意事项|打法说明|Tips?)[ \t　]*[:：])`,
    String.raw`(?<build>[【［]?(?:御魂(?:配置|搭配|推荐|要求|方案)?|式神配置|配装|配置区|配置表|配置码)[ \t　]*[】］]?[ \t　]*[:：]?[ \t　]*(?=(?:[0-9０-９]{1,2}[.、．)]|[A-Za-z\u3400-\u9fff]{1,12}(?:[（(][^）)\r\n]+[）)])?[ \t　]*[:：]|[\r\n]|$)))`,
    String.raw`(?<skill>[【［]?阴阳师(?:的)?技能(?:搭配|选择|配置)?[ \t　]*[】］]?[ \t　]*[:：]?|阴阳师[ \t　]*[:：](?=[ \t　]*(?:神乐|晴明|源赖光|道长|藤原道长|博雅|八百比丘尼)[ \t　]*[:：]))`,
    String.raw`(?<item>(?<![0-9０-９])[0-9０-９]{1,2}[.、．)](?=[ \t　]*[A-Za-z\u3400-\u9fff]))`,
    String.raw`(?<parenthesis>[（(])`,
    String.raw`(?<newline>[\r\n]+)`,
    String.raw`(?<stop>[。；;]|[.．](?=$|[\s\u3400-\u9fff]))`,
  ].join("|"),
  "giu",
);

function splitFragments(text: string): Fragment[] {
  const fragments: Fragment[] = [];
  let kind: Fragment["kind"] = "matchup";
  let start = 0;
  let sectionHeadingEnd = -1;
  let inLineup = false;
  const append = (end: number) => {
    const value = text.slice(start, end).trim();
    if (value) fragments.push({ text: value, kind });
  };

  for (const match of text.matchAll(separators)) {
    const { index, groups } = match;
    const end = index + match[0].length;
    if (groups.newline || groups.stop) {
      append(groups.stop ? end : index);
      start = end;
      inLineup = false;
    } else if (groups.item) {
      const beginsItem =
        index === sectionHeadingEnd ||
        index === 0 ||
        /[\s。；;）)]/.test(text[index - 1]);
      if (kind !== "matchup" && beginsItem) {
        append(index);
        start = index;
      } else if (!beginsItem && /[.．]$/.test(match[0])) {
        append(end);
        start = end;
        inLineup = false;
      }
    } else if (groups.parenthesis) {
      if (inLineup && text.slice(start, index).split(/[+＋﹢]/).length >= 5) {
        append(index);
        start = index;
        inLineup = false;
      }
    } else {
      append(index);
      start = groups.note ? end : index;
      inLineup = Boolean(groups.lineup);
      if (groups.vs) kind = "matchup";
      if (groups.build || groups.skill) {
        kind = groups.build ? "build" : "skill";
        sectionHeadingEnd = end;
      }
    }
  }
  append(text.length);
  return fragments;
}

function nameMatcher(names: string[], allowSingleCharacter: boolean): RegExp {
  const alternatives = [
    ...new Set(
      names
        .map((name) => name.trim())
        .filter((name) => {
          const length = name.replace(/\s+/g, "").length;
          return (
            length >= (allowSingleCharacter ? 1 : 2) &&
            length <= MAX_NAME_LENGTH
          );
        }),
    ),
  ]
    .sort((a, b) => b.length - a.length)
    .map((name) =>
      name
        .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
        .replace(
          /^(ur|sp|ssr|sr|r)[ \t　]*(?=[\u3400-\u9fff])/i,
          "$1[ \\t　]*",
        ),
    );
  return new RegExp(
    alternatives.length ? `(?=(${alternatives.join("|")}))` : "(?!)",
    "giu",
  );
}

function findNames(text: string, matcher: RegExp): string[] {
  const matches = [...text.matchAll(matcher)].sort(
    (a, b) => b[1].length - a[1].length,
  );
  const used = new Uint8Array(text.length);
  const selected = matches.filter((match) => {
    const end = match.index + match[1].length;
    if (used.subarray(match.index, end).includes(1)) return false;
    used.fill(1, match.index, end);
    return true;
  });
  const found = new Map<string, string>();
  for (const [, name] of selected.sort((a, b) => a.index - b.index)) {
    const key = name.replace(/\s+/g, "");
    if (!found.has(key)) found.set(key, name);
    if (found.size > MAX_NAMES_PER_ROW) break;
  }
  return [...found.values()];
}

function scoreNames(text: string, names: string[]): LabScores {
  if (text.length > MAX_FRAGMENT_LENGTH) {
    return {
      scores: [],
      warning: "片段超过 1200 字，已跳过关联模型。",
    };
  }
  if (names.length > MAX_NAMES_PER_ROW) {
    return {
      scores: [],
      warning: "片段的式神候选超过 24 个，已跳过关联模型。",
    };
  }
  if (!names.length) return { scores: [] };

  // The model strips whitespace before masking names. Keep the matched
  // source text in the result, including spacing after rarity prefixes.
  const originalNames = new Map(
    names.map((name) => [name.replace(/\s+/g, ""), name]),
  );
  const modelNames = [...originalNames.keys()];
  const modelText = text.replace(/\s+/g, "");
  return {
    scores: scoreGuideSlots(modelText, modelNames).map((pair) => ({
      ...pair,
      hero: originalNames.get(pair.hero),
    })),
  };
}

export function scoreLine(text: string, names: string[]): LabScores {
  if (names.length > MAX_EXTRA_NAMES) {
    return {
      scores: [],
      warning: "候选词过多，已跳过关联模型。",
    };
  }
  if (text.length > MAX_FRAGMENT_LENGTH) return scoreNames(text, []);
  return scoreNames(text, findNames(text, nameMatcher(names, true)));
}

function overridesFor(text: string, changes: RuleChange[]): LabRow["rule"] {
  const trimEvidence = (value: string) =>
    value.replace(/^[，:；\s(]+|[，。．.:；\s)]+$/g, "");
  const evidence = `，${trimEvidence(text)}，`;
  const pairs = new Map<string, LabRow["rule"][number]>();
  for (const change of changes) {
    // A rule may split a parallel condition at a comma even when the row keeps
    // the entire sentence. Check clause boundaries instead of matching names.
    if (!evidence.includes(`，${trimEvidence(change.evidence)}，`)) continue;
    for (const [slot, heroes] of Object.entries(change.pickOverrides)) {
      for (const hero of heroes) {
        pairs.set(`${slot}:${hero}`, { slot: Number(slot), hero });
      }
    }
  }
  return [...pairs.values()];
}

function indexRuleBlocks(text: string, blocks: RuleBlock[]) {
  let from = 0;
  return blocks.map(({ evidence, changes }) => {
    const start = text.indexOf(evidence, from);
    const end = start + evidence.length;
    if (start !== -1) from = end;
    return { start, end, changes };
  });
}

export function analyzeGuide(text: string, heroes: string[] = []): LabResult {
  if (text.length > GUIDE_LAB_MAX_TEXT_LENGTH) {
    const warning = "文字超过 2 万字，请分段实测。";
    const draft = {
      ...extractGuide(""),
      sourceText: text,
      unresolved: [warning],
    };
    return { draft, rows: [], warning };
  }

  const draft = extractGuide(text);
  const blocks: RuleBlock[] = draft.matchups;
  const normalized = normalize(text);
  const ruleBlocks = indexRuleBlocks(normalized, blocks);
  const names = nameMatcher(
    [
      ...commonHeroes,
      ...extraHeroes,
      ...heroes.slice(0, MAX_EXTRA_NAMES),
      ...blocks.flatMap((block) =>
        block.base.flatMap((lineup) => lineup.picks.flat()),
      ),
      ...draft.builds.map(({ hero }) => hero),
    ],
    false,
  );
  const fragments = splitFragments(text);
  let from = 0;
  const rows = fragments.slice(0, MAX_ROWS).map((fragment): LabRow => {
    const plain = normalize(fragment.text);
    const start = normalized.indexOf(plain, from);
    if (start !== -1) from = start + plain.length;
    const block = ruleBlocks.find(
      (item) => item.start !== -1 && start >= item.start && start < item.end,
    );
    // Free-form input may have had build lines lifted out of its single matchup.
    const changes =
      block?.changes ??
      (ruleBlocks.length === 1 && ruleBlocks[0].start === -1
        ? ruleBlocks[0].changes
        : []);
    const route =
      fragment.text.length > MAX_FRAGMENT_LENGTH
        ? { label: "review" as const, score: 0 }
        : routeGuideFragment(fragment.text);
    // A numbered equipment entry can also be pasted without its heading.
    // Its list marker is not evidence of a fourth or fifth pick.
    const canSuggest =
      fragment.kind === "matchup" &&
      !(route.label === "build" && /^\d{1,2}[.、．)]/.test(plain));
    const rule = canSuggest ? overridesFor(plain, changes) : [];
    if (fragment.text.length > MAX_FRAGMENT_LENGTH) {
      return {
        text: fragment.text,
        route,
        names: [],
        scores: [],
        rule,
        warning: "片段超过 1200 字，已跳过小模型。",
      };
    }
    const candidates = findNames(fragment.text, names);
    return {
      text: fragment.text,
      route,
      names: candidates,
      ...(canSuggest ? scoreNames(fragment.text, candidates) : { scores: [] }),
      rule,
    };
  });
  const warnings = [];
  if (heroes.length > MAX_EXTRA_NAMES)
    warnings.push("目录候选最多读取前 2000 个。");
  if (fragments.length > MAX_ROWS) warnings.push("小模型仅显示前 300 个片段。");
  return {
    draft,
    rows,
    ...(warnings.length ? { warning: warnings.join(" ") } : {}),
  };
}
