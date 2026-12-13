import type {
  GuideHiddenField,
  GuideRules,
  GuideSection,
  TeamTemplateData,
  TemplateMemberField,
} from "@/types/teamTemplate";

export const DEFAULT_HIGHLIGHT = "#ba481d";
const fields: GuideHiddenField[] = [
  "mainStats",
  "metric",
  "highestStat",
  "ranges",
  "crit",
  "bonus",
  "skills",
  "note",
  "qr",
];
const sections: GuideSection[] = ["speed", "members", "summary"];
const isRecord = (input: unknown): input is Record<string, unknown> =>
  !!input &&
  typeof input === "object" &&
  !Array.isArray(input) &&
  (Object.getPrototypeOf(input) === Object.prototype ||
    Object.getPrototypeOf(input) === null);
const validName = (value: string) =>
  !Object.prototype.hasOwnProperty.call(Object.prototype, value) &&
  /^[\p{L}\p{N}·・&]{1,32}$/u.test(value);

export function isGuideSuitKey(value: string) {
  const parts = value.split("\n");
  return (
    parts.length <= 2 &&
    new Set(parts).size === parts.length &&
    parts.every(
      (part) =>
        validName(part) && !part.includes("两件套") && !part.includes("&"),
    )
  );
}

function aliases(input: unknown, kind: "heroes" | "suits") {
  const label = kind === "heroes" ? "式神" : "御魂";
  if (!isRecord(input) || Object.keys(input).length > 500)
    throw new Error(label + "简称表无效，最多 500 项");
  const result: Record<string, string> = {};
  const used = new Set<string>();
  for (const [source, value] of Object.entries(input)) {
    const key = source.trim();
    if (
      !(kind === "heroes" ? validName(key) : isGuideSuitKey(key)) ||
      Object.prototype.hasOwnProperty.call(result, key)
    )
      throw new Error(label + "原名无效或重复，请使用确定的全名");
    const text = typeof value === "string" ? value.trim() : "";
    if (!/^[\p{L}\p{Nd}·・]{1,12}$/u.test(text) || !/\p{L}/u.test(text))
      throw new Error(label + "简称须为 1–12 个字，可含数字和间隔号");
    if (used.has(text)) throw new Error(label + "简称不能重复");
    used.add(text);
    result[key] = text;
  }
  return result;
}

export function normalizeGuideRules(input: unknown): GuideRules | undefined {
  if (input === undefined) return;
  if (!isRecord(input)) throw new Error("模板自定义规则无效");
  const rules: GuideRules = {};
  for (const key of ["heroes", "suits"] as const) {
    if (input[key] === undefined) continue;
    const entries = aliases(input[key], key);
    if (Object.keys(entries).length) rules[key] = entries;
  }
  if (input.bounds !== undefined) {
    if (input.bounds !== "compact" && input.bounds !== "full")
      throw new Error("属性边界设置无效");
    rules.bounds = input.bounds;
  }
  if (input.crit !== undefined) {
    if (input.crit !== "numeric" && input.crit !== "short")
      throw new Error("暴击表达设置无效");
    rules.crit = input.crit;
  }
  if (input.highlight !== undefined) {
    if (
      typeof input.highlight !== "string" ||
      !/^#[\da-f]{6}$/i.test(input.highlight)
    )
      throw new Error("重点色需要六位十六进制颜色");
    rules.highlight = input.highlight.toLowerCase();
  }
  const { hidden, order } = input;
  if (hidden !== undefined) {
    if (
      !Array.isArray(hidden) ||
      hidden.some((key) => !fields.includes(key)) ||
      new Set(hidden).size !== hidden.length
    )
      throw new Error("隐藏字段无效或重复");
    if (hidden.length) rules.hidden = [...hidden];
  }
  if (order !== undefined) {
    if (
      !Array.isArray(order) ||
      order.length !== sections.length ||
      sections.some((key) => !order.includes(key))
    )
      throw new Error("栏目顺序必须包含配速、成员和全队要点各一次");
    rules.order = [...order];
  }
  return Object.keys(rules).length ? rules : undefined;
}

export const isCritRange = (line: string) =>
  /^(?:暴击\s|(?:满|\d+(?:\.\d+)?)暴$)/.test(line.trim());

export function hiddenMemberField(
  rules: GuideRules | undefined,
  field: TemplateMemberField,
  line = "",
) {
  if (!rules?.hidden || field === "sets" || field === "speed") return false;
  const crit = field === "ranges" && isCritRange(line);
  return rules.hidden.includes(crit ? "crit" : field);
}

// Filtering acts on a separate display copy. Speed inference still needs the
// source's 速度最高 and the original code must survive re-export unmodified.
export function visibleGuideData(
  data: TeamTemplateData,
  rules?: GuideRules,
): TeamTemplateData {
  if (!rules?.hidden?.length) return data;
  return {
    ...data,
    teamQr: rules.hidden.includes("qr") ? undefined : data.teamQr,
    teamDescription: rules.hidden.includes("note") ? "" : data.teamDescription,
    members: data.members.map((member) => {
      if (!member.fields) return member;
      const fields = { ...member.fields };
      for (const field of Object.keys(fields) as TemplateMemberField[]) {
        if (field === "ranges" && fields.ranges) {
          fields.ranges = fields.ranges
            .split(/\r?\n/)
            .filter((line) => !hiddenMemberField(rules, field, line))
            .join("\n");
          if (!fields.ranges) delete fields.ranges;
        } else if (hiddenMemberField(rules, field)) delete fields[field];
      }
      return { ...member, fields };
    }),
  };
}
