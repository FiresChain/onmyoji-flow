type BuildRefs = Record<string, (string | null)[]>;

export interface GuideDraft {
  title: string;
  matchups: {
    condition: string;
    base: {
      label?: string;
      picks: string[][];
      onmyoji: string[];
      buildRefs?: BuildRefs;
    }[];
    changes: {
      when: string;
      pickOverrides: Record<string, string[]>;
      fullPicks?: string[][] | null;
      buildRefs?: BuildRefs;
      baseRef?: number;
      inferredSlot?: boolean;
      unplaced?: string[];
    }[];
    operations: string[];
  }[];
  builds: {
    buildId?: string;
    hero: string;
    sets: string;
    main246: (string[] | null)[];
    twoPiece: string | null;
    metric: string | null;
    requirements: { value: string; kind: string }[];
    notes: string[];
  }[];
  onmyoji: { name: string; skills: string[]; when: string }[];
  unresolved: string[];
}

type Matchup = GuideDraft["matchups"][number];
type Change = Matchup["changes"][number];

const MAX_JSON_LENGTH = 200_000;
const MAX_TEXT_LENGTH = 60_000;
const MAX_NAME_LENGTH = 60;
const MAX_LINE_LENGTH = 1_000;
const MAX_MATCHUP_OPERATIONS = 110;
const MAX_LEGACY_CHANGES = 40;
// An older matchup can contain twelve base rows and forty conditional rows.
export const MAX_GUIDE_LINEUPS = 52;
// Workspace migration expands conditional rows into full lineups, repeating
// inherited names and turning unplaced choices into operation notes.
const MAX_EXPANDED_TEXT_LENGTH = MAX_TEXT_LENGTH * (MAX_GUIDE_LINEUPS + 1);
const PICK_SLOTS = ["1", "2", "3", "4", "5"];
const buildIdPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const htmlTag = /<!--|<!doctype\b|<\?|<\/?[a-z][\w:-]*(?:[\s/][^<>]*)?>/i;
const externalUrl =
  /\b[a-z][a-z\d+.-]*:\/\/|(?:^|[\s(\["'=：:])\/\/(?=[\p{L}\d\[])|\b(?:https?|ftp|file|javascript|vbscript|data|blob|mailto|tel)\s*:|\bwww\./iu;

const aliases = new Map([
  ["sp祸津神", "笼梦祸津神"],
  ["鬼吞", "鬼王酒吞童子"],
  ["禅镜", "禅心云外镜"],
  ["sp雪女", "蝉冰雪女"],
  ["奶切", "天剑韧心鬼切"],
  ["ssr蛇", "八岐大蛇"],
  ["ur妖刀姬", "妖刀姬·绯夜猎刃"],
  ["ur妖刀", "妖刀姬·绯夜猎刃"],
  ["孔雀", "孔雀明王"],
  ["sp星熊", "神酿星熊童子"],
  ["道长", "藤原道长"],
  ["博雅", "源博雅"],
  ["比丘尼", "八百比丘尼"],
]);

const normalizeName = (name: string) => name.toLowerCase().replace(/\s/g, "");

export function guidePortraitName(name: string) {
  return aliases.get(normalizeName(name)) ?? name;
}

export function guideHeroKey(name: string) {
  return normalizeName(guidePortraitName(name));
}

function invalid(path: string, detail: string): never {
  throw new Error(`${path} ${detail}`);
}

function readBuildId(value: unknown, path: string) {
  if (
    typeof value !== "string" ||
    value.length !== 36 ||
    !buildIdPattern.test(value)
  ) {
    invalid(path, "御魂配置标识必须是小写 UUID。");
  }
  return value;
}

function readJson(input: unknown): unknown {
  if (typeof input !== "string") return input;
  if (input.length > MAX_JSON_LENGTH) {
    invalid("草稿", `超过 ${MAX_JSON_LENGTH} 字符，请拆分后分别导入。`);
  }
  let source = input.trim();
  if (source.startsWith("```")) {
    const fenced = /^```(?:json)?[^\S\r\n]*\r?\n([\s\S]*?)\r?\n```$/i.exec(
      source,
    );
    if (!fenced) invalid("草稿", "请粘贴 JSON，或只保留一层 JSON 代码围栏。");
    source = fenced[1];
  }
  try {
    return JSON.parse(source);
  } catch {
    invalid(
      "草稿",
      "无法读取 JSON，请检查引号、逗号和括号，移除其余说明后重试。",
    );
  }
}

function readOwn(object: object, key: string, path: string): unknown {
  const property = Object.getOwnPropertyDescriptor(object, key);
  if (!property) return undefined;
  if (!("value" in property)) invalid(path, "必须是普通 JSON 值。");
  return property.value;
}

function readFields(input: unknown, path: string) {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    invalid(path || "草稿", "必须是 JSON 对象。");
  }
  const prototype = Object.getPrototypeOf(input);
  if (prototype !== Object.prototype && prototype !== null) {
    invalid(path || "草稿", "必须是 JSON 对象。");
  }
  return (key: string) => readOwn(input, key, path ? `${path}.${key}` : key);
}

function readList(input: unknown, path: string, max: number): unknown[] {
  if (input == null) return [];
  if (!Array.isArray(input)) invalid(path, "必须是数组，缺失时请留空数组。");
  if (input.length > max) invalid(path, `最多允许 ${max} 项，请删减后重试。`);
  return Array.from({ length: input.length }, (_, index) =>
    readOwn(input, String(index), `${path}[${index}]`),
  );
}

function readPlainText(input: unknown, path: string, max: number): string {
  if (input == null) return "";
  if (typeof input !== "string") invalid(path, "必须是文本。");
  if (input.length > max) invalid(path, `最多允许 ${max} 字符，请缩短文本。`);
  const value = input.trim();
  if (htmlTag.test(value) || externalUrl.test(value)) {
    invalid(path, "只支持纯文本，请移除 HTML 标签或链接。");
  }
  return value;
}

function hasGuideContent(draft: GuideDraft): boolean {
  return Boolean(
    draft.unresolved.length ||
    draft.matchups.some(
      ({ condition, base, changes, operations }) =>
        condition ||
        operations.length ||
        base.some(
          ({ picks, onmyoji }) =>
            onmyoji.length || picks.some((slot) => slot.length),
        ) ||
        changes.some(
          ({ when, pickOverrides, fullPicks, unplaced }) =>
            when ||
            Object.keys(pickOverrides).length ||
            fullPicks ||
            unplaced?.length,
        ),
    ) ||
    draft.builds.some(
      ({ hero, sets, main246, twoPiece, metric, requirements, notes }) =>
        hero ||
        sets ||
        main246.some(Boolean) ||
        twoPiece ||
        metric ||
        requirements.some(({ value }) => value) ||
        notes.length,
    ) ||
    draft.onmyoji.some(
      ({ name, skills, when }) => name || skills.length || when,
    ),
  );
}

// Keep the first spelling and its canvas identity. Repeated rows can carry
// complementary skills, including old annotations from an earlier workspace.
export function mergeGuideMasters(rows: GuideDraft["onmyoji"]) {
  const result: GuideDraft["onmyoji"] = [];
  const indices: number[] = [];
  const firstByName = new Map<string, number>();
  for (const [index, row] of rows.entries()) {
    const name = guideHeroKey(row.name);
    const existing = name ? firstByName.get(name) : undefined;
    if (existing === undefined) {
      if (name) firstByName.set(name, result.length);
      indices.push(index);
      result.push({ ...row, skills: [...new Set(row.skills)] });
      continue;
    }
    const first = result[existing];
    first.skills = [...new Set([...first.skills, ...row.skills])];
    if (row.when && !first.when.split("\n").includes(row.when))
      first.when = [first.when, row.when].filter(Boolean).join("\n");
    if (first.skills.length > 12 || first.when.length > MAX_LINE_LENGTH)
      invalid(
        "阴阳师技能",
        first.name + " 的重复配置合并后过长，请精简后重试。",
      );
  }
  return { rows: result, indices };
}

export function parseGuideDraft(
  input: unknown,
  options: {
    projectRefs?: boolean;
    preserveMasterRows?: boolean;
    expandedLineups?: boolean;
  } = {},
): GuideDraft {
  let totalText = 0;
  const buildHeroes = new Map<string, string>();
  const maxTextLength = options.expandedLineups
    ? MAX_EXPANDED_TEXT_LENGTH
    : MAX_TEXT_LENGTH;
  const maxOperations = options.expandedLineups
    ? MAX_MATCHUP_OPERATIONS + MAX_LEGACY_CHANGES
    : MAX_MATCHUP_OPERATIONS;

  function readText(
    input: unknown,
    path: string,
    max = MAX_LINE_LENGTH,
  ): string {
    const value = readPlainText(input, path, max);
    totalText += value.length;
    if (totalText > maxTextLength) {
      invalid("草稿", `文本总量超过 ${maxTextLength} 字符，请拆分后导入。`);
    }
    return value;
  }

  function readStrings(
    input: unknown,
    path: string,
    max: number,
    maxLength: number,
    readItem: typeof readPlainText = readText,
  ) {
    return readList(input, path, max)
      .map((value, index) => {
        const itemPath = `${path}[${index}]`;
        if (typeof value !== "string") invalid(itemPath, "必须是文本。");
        return readItem(value, itemPath, maxLength);
      })
      .filter(Boolean);
  }

  function readPicks(input: unknown, path: string): string[][] {
    const slots = readList(input, path, PICK_SLOTS.length);
    return PICK_SLOTS.map((_, index) =>
      readStrings(slots[index], `${path}[${index}]`, 12, MAX_NAME_LENGTH),
    );
  }

  function readOverrides(
    input: unknown,
    path: string,
  ): Record<string, string[]> {
    if (input == null) return {};
    const read = readFields(input, path);
    if (Object.keys(input).some((slot) => !PICK_SLOTS.includes(slot))) {
      invalid(path, '只接受 "1" 至 "5" 的手位键，请核对换人位置。');
    }
    const overrides: Record<string, string[]> = {};
    for (const slot of PICK_SLOTS) {
      const choices = readStrings(
        read(slot),
        `${path}.${slot}`,
        12,
        MAX_NAME_LENGTH,
      );
      if (choices.length) overrides[slot] = choices;
    }
    return overrides;
  }

  function readBuildRefs(
    input: unknown,
    path: string,
    picks: string[][] | Record<string, string[]>,
    rawPicks: unknown,
  ): BuildRefs | undefined {
    if (input === undefined) return;
    const read = readFields(input, path);
    const refs: BuildRefs = {};
    for (const slot of Reflect.ownKeys(input as object)) {
      if (typeof slot !== "string" || !PICK_SLOTS.includes(slot)) {
        invalid(path, '只接受 "1" 至 "5" 的手位键。');
      }
      const slotPath = `${path}.${slot}`;
      const inputRefs = read(slot);
      if (!Array.isArray(inputRefs)) invalid(slotPath, "必须是数组。");
      const slotRefs = readList(inputRefs, slotPath, 12);
      const key = Array.isArray(picks) ? String(Number(slot) - 1) : slot;
      const names = Array.isArray(picks)
        ? picks[Number(key)]
        : (picks[key] ?? []);
      const rawNames =
        rawPicks && typeof rawPicks === "object"
          ? readOwn(rawPicks, key, slotPath)
          : undefined;
      if (
        slotRefs.length !== names.length ||
        (Array.isArray(rawNames) && rawNames.length !== names.length)
      ) {
        invalid(slotPath, "必须与本手候选逐项对应。");
      }
      refs[slot] = slotRefs.map((value, index) => {
        if (value === null) return null;
        const itemPath = `${slotPath}[${index}]`;
        // Only a canvas owns decoded teams. Standalone drafts must remain self-contained.
        if (
          options.projectRefs &&
          typeof value === "string" &&
          /^code:[a-zA-Z0-9_-]{1,96}:[1-6]$/.test(value)
        )
          return value;
        const id = readBuildId(value, itemPath);
        const hero = buildHeroes.get(id);
        if (hero === undefined) invalid(itemPath, "引用的御魂配置不存在。");
        if (hero !== guideHeroKey(names[index])) {
          invalid(itemPath, "御魂配置的式神与翻牌候选不匹配。");
        }
        return id;
      });
    }
    return refs;
  }

  function readChange(input: unknown, path: string, baseCount: number): Change {
    const read = readFields(input, path);
    const overrides = read("pickOverrides");
    const change: Change = {
      when: readText(read("when"), `${path}.when`),
      pickOverrides: readOverrides(overrides, `${path}.pickOverrides`),
    };
    const fullPicks = read("fullPicks");
    if (fullPicks !== undefined) {
      const picks = readPicks(fullPicks, `${path}.fullPicks`);
      change.fullPicks = picks.some((slot) => slot.length) ? picks : null;
    }
    if (change.fullPicks && Object.keys(change.pickOverrides).length) {
      invalid(path, "完整变阵和局部换人同时有值，请只填写其中一项。");
    }
    const buildRefs = readBuildRefs(
      read("buildRefs"),
      `${path}.buildRefs`,
      change.fullPicks ?? change.pickOverrides,
      change.fullPicks ? fullPicks : overrides,
    );
    if (buildRefs) change.buildRefs = buildRefs;

    const baseRef = read("baseRef");
    if (baseRef != null) {
      if (
        typeof baseRef !== "number" ||
        !Number.isInteger(baseRef) ||
        baseRef < 0 ||
        baseRef >= baseCount
      ) {
        invalid(
          `${path}.baseRef`,
          "必须引用本对局已有的基础阵容（从 0 开始），不确定时请留空。",
        );
      }
      change.baseRef = baseRef;
    }
    const inferredSlot = read("inferredSlot");
    if (inferredSlot != null) {
      if (typeof inferredSlot !== "boolean")
        invalid(`${path}.inferredSlot`, "必须是布尔值 true 或 false。");
      change.inferredSlot = inferredSlot;
    }
    const unplaced = read("unplaced");
    if (unplaced != null)
      change.unplaced = readStrings(
        unplaced,
        `${path}.unplaced`,
        12,
        MAX_NAME_LENGTH,
      );
    return change;
  }

  function readMatchup(input: unknown, path: string): Matchup {
    const read = readFields(input, path);
    const base = readList(read("base"), `${path}.base`, MAX_GUIDE_LINEUPS).map(
      (value, index) => {
        const basePath = `${path}.base[${index}]`;
        const readBase = readFields(value, basePath);
        const label = readText(readBase("label"), `${basePath}.label`);
        const rawPicks = readBase("picks");
        const picks = readPicks(rawPicks, `${basePath}.picks`);
        const buildRefs = readBuildRefs(
          readBase("buildRefs"),
          `${basePath}.buildRefs`,
          picks,
          rawPicks,
        );
        return {
          ...(label && { label }),
          picks,
          ...(buildRefs && { buildRefs }),
          onmyoji: readStrings(
            readBase("onmyoji"),
            `${basePath}.onmyoji`,
            12,
            MAX_NAME_LENGTH,
          ).filter(
            (name, index, names) =>
              names.findIndex(
                (other) => guideHeroKey(other) === guideHeroKey(name),
              ) === index,
          ),
        };
      },
    );
    return {
      condition: readText(read("condition"), `${path}.condition`),
      base,
      changes: readList(
        read("changes"),
        `${path}.changes`,
        Math.min(MAX_LEGACY_CHANGES, MAX_GUIDE_LINEUPS - base.length),
      ).map((value, index) =>
        readChange(value, `${path}.changes[${index}]`, base.length),
      ),
      operations: readStrings(
        read("operations"),
        `${path}.operations`,
        maxOperations,
        6000,
      ),
    };
  }

  function readBuild(
    input: unknown,
    path: string,
  ): GuideDraft["builds"][number] {
    const read = readFields(input, path);
    const rawBuildId = read("buildId");
    const buildId =
      rawBuildId === undefined
        ? undefined
        : readBuildId(rawBuildId, `${path}.buildId`);
    const hero = readText(read("hero"), `${path}.hero`, MAX_NAME_LENGTH);
    if (buildId) {
      if (buildHeroes.has(buildId))
        invalid(`${path}.buildId`, "御魂配置标识重复。");
      buildHeroes.set(buildId, guideHeroKey(hero));
    }
    const sets = read("sets");
    const main246 = readList(read("main246"), `${path}.main246`, 3);
    return {
      ...(buildId && { buildId }),
      hero,
      sets: Array.isArray(sets)
        ? readText(
            readStrings(
              sets,
              `${path}.sets`,
              12,
              MAX_NAME_LENGTH,
              readPlainText,
            ).join("/"),
            `${path}.sets`,
          )
        : readText(sets, `${path}.sets`),
      main246: Array.from({ length: 3 }, (_, index) => {
        const slot = main246[index];
        const options = readStrings(
          typeof slot === "string" ? [slot] : slot,
          `${path}.main246[${index}]`,
          12,
          MAX_NAME_LENGTH,
        );
        return options.length ? options : null;
      }),
      twoPiece:
        readText(read("twoPiece"), `${path}.twoPiece`, MAX_NAME_LENGTH) || null,
      metric:
        readText(read("metric"), `${path}.metric`, MAX_NAME_LENGTH) || null,
      requirements: readList(
        read("requirements"),
        `${path}.requirements`,
        20,
      ).map((value, index) => {
        const requirementPath = `${path}.requirements[${index}]`;
        const readRequirement = readFields(value, requirementPath);
        return {
          value: readText(readRequirement("value"), `${requirementPath}.value`),
          kind: readText(
            readRequirement("kind"),
            `${requirementPath}.kind`,
            MAX_NAME_LENGTH,
          ),
        };
      }),
      notes: readStrings(read("notes"), `${path}.notes`, 30, MAX_LINE_LENGTH),
    };
  }

  function readOnmyoji(
    input: unknown,
    path: string,
  ): GuideDraft["onmyoji"][number] {
    const read = readFields(input, path);
    const skills = read("skills");
    const skillList =
      typeof skills === "string"
        ? readPlainText(skills, `${path}.skills`, 400).split(/[+＋、]/)
        : skills;
    return {
      name: readText(read("name"), `${path}.name`, MAX_NAME_LENGTH),
      skills: readStrings(skillList, `${path}.skills`, 12, MAX_NAME_LENGTH),
      when: readText(read("when"), `${path}.when`),
    };
  }

  const read = readFields(readJson(input), "");
  const title = readText(read("title"), "title", 160);
  const builds = readList(read("builds"), "builds", 100).map((value, index) =>
    readBuild(value, `builds[${index}]`),
  );
  const draft: GuideDraft = {
    title,
    matchups: readList(read("matchups"), "matchups", 40).map((value, index) =>
      readMatchup(value, `matchups[${index}]`),
    ),
    builds,
    onmyoji: readList(read("onmyoji"), "onmyoji", 20).map((value, index) =>
      readOnmyoji(value, `onmyoji[${index}]`),
    ),
    unresolved: readStrings(
      read("unresolved"),
      "unresolved",
      100,
      MAX_LINE_LENGTH,
    ),
  };
  if (!options.preserveMasterRows)
    draft.onmyoji = mergeGuideMasters(draft.onmyoji).rows;
  if (!hasGuideContent(draft)) {
    invalid("草稿", "没有可用内容，请提供对局、配装、阴阳师技能或待核对事项。");
  }
  return draft;
}
