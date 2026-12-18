import { guideHeroKey, type GuideDraft } from "./draft";
import type { GuideDraftItem } from "./draftEditor";
import { commonHeroes } from "./extractor.js";

type Kind = GuideDraftItem["kind"];
type Candidate = {
  subject: string;
  text: string;
  body: string;
  unheaded?: boolean;
};
type ItemEvidence = {
  subject: string;
  score: (candidate: Candidate) => number;
};

const boundary = String.raw`(?<![^\s。；;！？!?】）)])`;
const horizontalSpace = String.raw`[^\S\r\n]`;
const number = String.raw`(?:[0-9０-９]{1,2}[.、．)）]|[（(][0-9０-９]{1,2}[)）]|[-*•])`;
const matchupMarker = String.raw`(?:[rｒ]?[vｖ][sｓ][.．]?(?=$|[\s:：\p{Script=Han}【（(])|对阵(?=[\s:：])|对局(?=[:：]))`;
const buildHeading = String.raw`(?:御魂(?:配置|搭配|推荐|要求|方案)?|式神配置|配装|配置区|配置表)`;
const masterNames = [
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
const nameLabel = String.raw`(?:(?:ur|sp|ssr|sr|r)${horizontalSpace}*)?[\p{Script=Han}a-z][\p{Script=Han}a-z·]{0,15}`;
const qualifier = String.raw`(?:[ \t　]*[（(][^()（）\r\n]{1,30}[）)])?`;
const metaLabel =
  /^(?:属性|优先|指标|词条|面板|要求|备注|配装备注|说明|注意|补充|建议|打法|操作|我方|敌方|对方|对面|当|若|如果|可选|备选|适用|条件|技能|总速|速度|御魂|[二四六]号位|二件套|两件套|主属性|生命|攻击|防御|伤害|治疗量|暴击|暴伤|爆伤|命中|抵抗|效果)/u;

const normalized = (value: string) =>
  value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/\s+/gu, "")
    .replace(/≥/g, ">=")
    .replace(/≤/g, "<=");

const subjectName = (value: string) => guideHeroKey(normalized(value));
const unique = <T>(values: T[]) => [...new Set(values)];
const escapePattern = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function alternatives(values: string[]) {
  return unique(values.filter(Boolean))
    .sort((a, b) => b.length - a.length)
    .map((value) =>
      escapePattern(value).replace(
        /^(ur|sp|ssr|sr|r)(?=\p{Script=Han})/iu,
        "$1[ \\t　]*",
      ),
    )
    .join("|");
}

function conditionKey(text: string) {
  const heading = text
    .trim()
    .replace(new RegExp(`^[【\\[]?${matchupMarker}[:：]?`, "iu"), "");
  return normalized(heading).replace(/^[【\[(]+|[】\])。；;:]+$/gu, "");
}

function sections(original: string) {
  const markers = new RegExp(
    String.raw`${boundary}(?:#{1,6}${horizontalSpace}+)?(?:[【［\[])?(?:` +
      String.raw`(?<matchup>${matchupMarker})${horizontalSpace}*[:：]?|` +
      String.raw`(?<build>${buildHeading})[】］\]]?${horizontalSpace}*(?:[:：]${horizontalSpace}*|(?=$|[\r\n]|${number}|${nameLabel}${qualifier}${horizontalSpace}*[:：]))|` +
      String.raw`(?<onmyoji>阴阳师(?:的)?技能(?:搭配|选择|配置)?|阴阳师(?=${horizontalSpace}*[:：]${horizontalSpace}*(?:${masterNames.join("|")})${horizontalSpace}*[:：]))[】］\]]?${horizontalSpace}*(?:[:：]${horizontalSpace}*|(?=$|[\r\n]|${number}|(?:${masterNames.join("|")})${qualifier}${horizontalSpace}*[:：]))` +
      ")",
    "giu",
  );
  return [...original.matchAll(markers)].map((match) => ({
    start: match.index,
    bodyStart: match.index + match[0].length,
    kind: Object.keys(match.groups!).find((key) => match.groups![key]) as Kind,
  }));
}

function records(
  section: string,
  kind: "build" | "onmyoji",
  names: string[],
  hasHeading: boolean,
): Candidate[] {
  const known = alternatives(names);
  const unnumbered =
    kind === "build" ? String.raw`|(?=[带用穿选]|配(?!置))` : "";
  const unknown =
    kind === "build" && hasHeading
      ? String.raw`|(?<unknown>${nameLabel})${qualifier}${horizontalSpace}*[:：]`
      : "";
  const marker = new RegExp(
    String.raw`${boundary}(?:${number}${horizontalSpace}*)?(?:(?<known>${known})${qualifier}${horizontalSpace}*(?:[:：]${unnumbered})${unknown})`,
    "giu",
  );
  const starts = [...section.matchAll(marker)].filter(
    ({ groups }) => groups?.known || !metaLabel.test(groups?.unknown ?? ""),
  );
  return starts.map((match, index) => {
    const end = starts[index + 1]?.index;
    return {
      subject: subjectName(match.groups?.known ?? match.groups?.unknown ?? ""),
      text: section.slice(match.index, end).trim(),
      body: section.slice(match.index + match[0].length, end).trim(),
      unheaded: !hasHeading,
    };
  });
}

function matchupCandidate(text: string, body: string): Candidate {
  const heading = body.split(
    /[\r\n。；;:：]|(?:我方(?:阵容)?|阵容|翻牌|方案|队伍|备注|说明|操作)[ \t　]*[\d０-９一二三四五六七八九十]*(?:\s*[（(][^\r\n()（）]*[）)])?[ \t　]*[:：]/u,
    1,
  )[0];
  return { subject: conditionKey(heading), text: text.trim(), body };
}

function candidates(original: string, draft: GuideDraft, kind: Kind) {
  const markers = sections(original);
  const buildNames = unique([
    ...commonHeroes,
    ...commonHeroes.map(subjectName),
    ...draft.builds.flatMap(({ hero }) => [hero, subjectName(hero)]),
  ]);
  const skillNames = [
    ...masterNames,
    ...draft.onmyoji.flatMap(({ name }) => [name, subjectName(name)]),
  ];
  const output = markers.flatMap(
    ({ start, bodyStart, kind: sectionKind }, index) => {
      if (kind !== sectionKind) return [];
      const end = markers[index + 1]?.start;
      const body = original.slice(bodyStart, end);
      return kind === "matchup"
        ? [matchupCandidate(original.slice(start, end), body)]
        : records(body, kind, kind === "build" ? buildNames : skillNames, true);
    },
  );
  if (kind === "build") {
    output.unshift(
      ...records(original.slice(0, markers[0]?.start), kind, buildNames, false),
    );
  }
  return output;
}

function literalEvidence(text: string, values: (string | null | undefined)[]) {
  const body = normalized(text);
  return unique(
    values.map((value) => normalized(value ?? "").replace(/[。；;]+$/u, "")),
  ).filter((term) => {
    if (term.length < 2) return false;
    const pattern = escapePattern(term);
    return new RegExp(
      `${/^\d/.test(term) ? "(?<![0-9.])" : ""}${pattern}${/\d$/.test(term) ? "(?![0-9.])" : ""}`,
      "u",
    ).test(body);
  }).length;
}

function speeds(text: string) {
  return [
    ...normalized(text).matchAll(
      /(?:速度|总速|(?<![极速])速)(?:建议|推荐|至少|最低|不低于|不少于|大于等于|大于|超过|为|下限|比|[:=<>])*(\d+(?:\.\d+)?)/gu,
    ),
  ].map(([, value]) => value);
}

function itemEvidence(draft: GuideDraft, kind: Kind): ItemEvidence[] {
  if (kind === "matchup") {
    return draft.matchups.map(({ condition, base, changes, operations }) => {
      const picks = unique(
        [
          ...base.flatMap(({ picks, onmyoji }) => [
            ...picks.flat(),
            ...onmyoji,
          ]),
          ...changes.flatMap(({ fullPicks, pickOverrides }) => [
            ...(fullPicks?.flat() ?? []),
            ...Object.values(pickOverrides).flat(),
          ]),
        ].filter(Boolean),
      );
      return {
        subject: conditionKey(condition),
        score: ({ body }) => {
          const sourceNames = new Set(
            body
              .split(/[\s+＋﹢/／、,:：，\r\n()[\]（）【】。；;]/u)
              .map(subjectName),
          );
          return (
            picks.filter((name) => sourceNames.has(subjectName(name))).length +
            literalEvidence(body, [
              ...operations,
              ...base.map(({ label }) => label),
              ...changes.map(({ when }) => when),
            ])
          );
        },
      };
    });
  }
  if (kind === "onmyoji") {
    return draft.onmyoji.map(({ name, skills, when }) => ({
      subject: subjectName(name),
      score: ({ body }) => literalEvidence(body, [...skills, when]),
    }));
  }
  return draft.builds.map(
    ({ hero, sets, requirements, twoPiece, metric, notes }) => {
      const required = requirements.map(({ value }) => value);
      const speedsWanted = new Set(required.flatMap(speeds));
      return {
        subject: subjectName(hero),
        score: ({ text, body }) => {
          const opening = body.split(/[，,。；;\r\n]/u, 1)[0];
          const speedMatches = unique(speeds(body)).filter((value) =>
            speedsWanted.has(value),
          ).length;
          return (
            4 * literalEvidence(opening, [sets]) +
            2 * speedMatches +
            literalEvidence(text, [
              sets,
              ...required,
              twoPiece,
              metric,
              ...notes,
            ])
          );
        },
      };
    },
  );
}

export function selectGuideExcerpt(
  original: string,
  draft: GuideDraft,
  item: GuideDraftItem,
): string {
  const entries = itemEvidence(draft, item.kind);
  const selected = entries[item.index];
  if (!selected?.subject) return "";

  const matches = candidates(original, draft, item.kind).filter(
    (candidate) =>
      candidate.subject === selected.subject &&
      candidate.body.trim() &&
      (!candidate.unheaded || selected.score(candidate) > 0),
  );
  if (!matches.length) return "";
  const peers = entries.filter(({ subject }) => subject === selected.subject);
  const scores = peers.map(({ score }) => matches.map(score));
  const bestScores = scores.map((row) => Math.max(...row));
  const selectedRow = peers.indexOf(selected);
  const best = scores[selectedRow]
    .map((score, index) => (score === bestScores[selectedRow] ? index : -1))
    .filter((index) => index >= 0);

  // Drafts retain source order. Use it only when every same-name item
  // is accounted for and the positional match agrees with its evidence.
  if (
    matches.length === peers.length &&
    scores.every((row, index) => row[index] === bestScores[index])
  ) {
    return matches[selectedRow].text;
  }
  if (
    best.length === 1 &&
    scores.every(
      (row, index) =>
        index === selectedRow || row[best[0]] < scores[selectedRow][best[0]],
    )
  ) {
    return matches[best[0]].text;
  }
  return "";
}
