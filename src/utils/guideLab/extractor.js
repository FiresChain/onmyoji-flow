/* No-Ban Guide Draft | local deterministic extractor | no network, no eval.
 * Canonical values are deliberately conservative: short names, missing speed basis
 * and alternative equipment are not translated into game IDs or default stats.
 * evidence is punctuation-normalized. sourceText remains exactly as pasted.
 */
const splitChoices = (s) =>
  s.split(/\s*(?:\/|或(?:者)?|、|\|)\s*/).filter(Boolean);
const strip = (s) =>
  (s || "").replace(/^[\s:，。；、·•#【】\-]+|[\s:，。；、·•#【】\-]+$/g, "");
const unique = (a) => [...new Set(a)];
const trimNote = (s) => s.trim().replace(/^[，:；\s]+|[，。:；\s]+$/g, "");
const shortName = (s) =>
  s
    .trim()
    .replace(/\s/g, "")
    .replace(/^(ur|sp|ssr|sr|r)(?=[\u3400-\u9fff])/i, (v) => v.toLowerCase());
const escape = (s) => s.replace(/[.*+?^$()|[\]\\]/g, "\\$&");
const byLength = (a) => unique(a).sort((x, y) => y.length - x.length);
export const normalize = (s) =>
  s
    .replace(/[Ａ-Ｚａ-ｚ０-９]/g, (c) =>
      String.fromCharCode(c.charCodeAt(0) - 65248),
    )
    .replace(/\r\n?/g, "\n")
    .replace(/[＋﹢]/g, "+")
    .replace(/／/g, "/")
    .replace(/［/g, "【")
    .replace(/］/g, "】")
    .replace(/[（]/g, "(")
    .replace(/[）]/g, ")")
    .replace(/[：]/g, ":")
    .replace(/;/g, "；")
    .replace(/,/g, "，")
    .replace(/＞/g, ">")
    .replace(/＜/g, "<")
    .replace(/[ \t\u3000\u00a0]+/g, " ")
    .replace(/[\u200b\ufeff]/g, "")
    .trim();
const omRe =
  /^(?:神乐|晴明|源赖光|博雅|源博雅|八百比丘尼|比丘尼|藤原道长|道长)$/;
const omName = (s) =>
  ({ 道长: "藤原道长", 博雅: "源博雅", 比丘尼: "八百比丘尼" })[s] || s;
const alias = {
  sp祸: "sp祸津神",
  思: "思金神",
  石: "石长姬",
  阎: "阎魔",
  咲: "咲耶",
  吞: "鬼吞",
  ur妖刀: "ur妖刀姬",
};
export const commonHeroes =
  "sp祸津神 思金神 石长姬 阎魔 咲耶 ssr蛇 鬼吞 禅镜 sp雪女 ur妖刀姬 大蛇 sp星熊 孔雀 帝释天 奶切 山兔 白藏主 天照 须佐之男 须佐 不知火 一目连 千姬 追月 追月神 鬼切 孟婆 蛇神 星熊 御馔津 辉夜姬 妖琴师 玉藻前 阿修罗 食灵 因幡 铃鹿御前 青行灯 云外镜 雪女 sp阎魔 sp蛇 sp大蛇 sp妖刀 骁浪荒川之主 平将门 茨木童子 黑童子 大天狗 茨木 荒 天井下 白镜 镜子 川猿 龙珏 猫川 骷髅".split(
    " ",
  );
const knownSets = byLength(
  "散件 套装 招财猫 招财 地藏像 地藏 薙魂 蚌精 网切 网切套 破势 针女 出世螺 共潜 狂骨 火灵 返魂香 油赤子 青女房 魅妖 木魅 轮入道 伤魂鸟 狰 三味 遗念火 招财猫 阴摩罗 兵主部 心眼 雪幽魂 蛤蜊精 涂佛 薙魂 薙魂套 钟灵 海月火玉 海月 招财套 日女巳时 日女 速招 火灵套 随意".split(
    " ",
  ),
);
const slots = ["2", "4", "6"];
const statMap = {
  速: "速度",
  攻: "攻击",
  生: "生命",
  防: "防御",
  命: "效果命中",
  抗: "效果抵抗",
  暴: "暴击",
  暴伤: "暴击伤害",
};
const shorthand =
  "(?:爆击伤害|暴击伤害|爆伤|暴伤|暴击|爆击|效果命中|效果抵抗|[速生防攻命抗暴爆xX?])";
const shortRx = new RegExp(
  "(" +
    shorthand +
    ")\\s*(" +
    shorthand +
    ")\\s*(" +
    shorthand +
    "(?:\\s*/\\s*" +
    shorthand +
    ")*)",
  "g",
);
const abbreviate = (a) =>
  /^(x|\?)$/i.test(a)
    ? null
    : /伤/.test(a)
      ? "暴伤"
      : /命中/.test(a)
        ? "命"
        : /抵抗/.test(a)
          ? "抗"
          : a[0].replace(/爆/, "暴");
function getSlots(s) {
  let m = null;
  shortRx.lastIndex = 0;
  while ((m = shortRx.exec(s))) {
    if (/^[xX?]$/.test(m[1]) && /[a-z]/i.test(s[m.index - 1] || "")) continue;
    if (/[命中]/.test(m[3]) && /^中/.test(s.slice(m.index + m[0].length)))
      continue;
    if (/[速度]/.test(m[3])) continue;
    const arr = m.slice(1).map((x) => {
      const opts = unique(splitChoices(x).map(abbreviate).filter(Boolean));
      return opts.length ? opts : null;
    });
    return { main246: arr, slotText: m[0] };
  }
  const arr = [null, null, null];
  for (const a of s.matchAll(
    /([二四六246])号?位(?:用|选|做|堆|选择)?(速度|攻击|生命|防御|效果命中|命中|抵抗|暴击伤害|暴伤|爆伤|暴击)/g,
  )) {
    const index = "二四六".includes(a[1])
      ? "二四六".indexOf(a[1])
      : slots.indexOf(a[1]);
    arr[index] = [abbreviate(a[2])];
  }
  const others =
    /(?:另[外两]+位|四六号?位)(生命|攻击|防御)(?:或|\/)(生命|攻击|防御)/.exec(
      s,
    );
  if (others) arr[1] = arr[2] = others.slice(1).map(abbreviate);
  return { main246: arr, slotText: null };
}
const setPattern = new RegExp(
  "(?:" +
    knownSets.map(escape).join("|") +
    ")(?:\\s*(?:>|/|或|、)\\s*(?:" +
    knownSets.map(escape).join("|") +
    "))*",
  "g",
);
const setCanonical = (x) => ({ 地藏: "地藏像", 招财: "招财猫" })[x] || x;
const statCanonical = (x) =>
  ({
    命中: "效果命中",
    抵抗: "效果抵抗",
    速: "速度",
    爆伤: "暴击伤害",
    暴伤: "暴击伤害",
  })[x] || x;
function requirements(s, metric) {
  const a = [];
  const push = (kind, value, rest = {}) => {
    if (!a.some((e) => e.value === value)) a.push({ kind, value, ...rest });
  };
  if (/无速度要求|速度(?:随意|不限|无要求)|不要求速度/.test(s))
    push("unspecified", "无速度要求", { stat: "速度", op: null });
  if (/(?:不要|不是必须|不用|无需|不要求|不需要)满[暴爆]/.test(s))
    push("unspecified", "不要求满暴", { stat: "暴击率", op: null });
  else if (/满[暴爆]/.test(s))
    push("hard", "满暴", { stat: "暴击率", op: ">=", number: 100, unit: "%" });
  const relative =
    /(?:速度|速)?(?:要|需|需要|必须)?(比|超过|快于|慢于|低于|高于)([a-zA-Z\u3400-\u9fff]{1,10}?)(?:更|要)?(快|慢|高|低|$|(?=[，。；、\s)]))/g;
  for (const m of s.matchAll(relative)) {
    if (m[1] === "比" && !m[3].trim()) continue;
    if (m[1] === "比" && m[2].startsWith("较")) continue;
    if (
      /^(?:快|慢|高|低|较|如)/.test(m[2]) ||
      (!m[0].startsWith("速") &&
        m[1] !== "比" &&
        !s.slice(0, m.index).endsWith("速度"))
    )
      continue;
    const op = /慢|低/.test(m[3] || m[1]) ? "<" : ">";
    push("relative", m[0].trim(), {
      stat: "速度",
      op,
      reference: shortName(m[2]),
    });
  }
  let last = null;
  const nums =
    /(总速|御魂速度|速度|生命|效果命中|命中|效果抵抗|抵抗|攻击|防御|暴击伤害|暴伤|爆伤|暴击率|暴击|速)?\s*(优先|建议|比较稳|最慢|实在不行|做不到可以降到|差一点接受|最低|最好)?\s*(大于等于|小于等于|不低于|不高于|不少于|不超过|至少|不小于|大于|小于|超过|高于|低于|快于|慢于|等于|是|为|>=|<=|>|<|=|≥|≤|:)?\s*(\d+(?:\.\d+)?)\s*(万|%)?\s*(\+|以上|以下|起)?/g;
  for (const m of s.matchAll(nums)) {
    const [raw, st, level, operator, num, unit, suffix] = m;
    if (!st && !level && !operator && !suffix) continue;
    const tail = s.slice(m.index + raw.length);
    if (/^(?:件|号位|技能|手|星|级)/.test(tail)) continue;
    if (Number(num) < 10 && !suffix && !operator) continue;
    let stat = st || ((level || operator) && last) || metric;
    if (!stat && /最慢/.test(raw)) stat = "速度";
    if (!stat && suffix && Number(num) > 100 && /速/.test(s)) stat = "速度";
    if (!stat) continue;
    stat = statCanonical(stat);
    if (/^(?:总速|御魂速度)$/.test(stat)) stat = "速度";
    const op =
      /^(?:>=|≥|大于等于|不低于|不小于|不少于|至少)$/.test(operator) ||
      /^(?:\+|以上|起)$/.test(suffix)
        ? ">="
        : /^(?:<=|≤|小于等于|不高于|不超过)$/.test(operator) ||
            suffix === "以下"
          ? "<="
          : /^(?:大于|超过|高于|快于|>)$/.test(operator)
            ? ">"
            : /^(?:小于|低于|慢于|<)$/.test(operator)
              ? "<"
              : /^(?:=|是|为|等于)$/.test(operator)
                ? "="
                : null;
    const number = Number(num) * (unit === "万" ? 10000 : 1);
    const kind = /实在不行|降到|差一点/.test(level)
      ? "fallback"
      : /优先|建议|最好/.test(level) || /^比较稳/.test(tail)
        ? "soft"
        : "hard";
    if (a.some((r) => r.stat === stat && r.number === number && r.op === op))
      continue;
    last = stat;
    const prefix =
      stat === "效果命中" ? "命中" : stat === "效果抵抗" ? "抵抗" : stat;
    const value =
      !st && suffix && level
        ? prefix + (operator || "") + num + (unit || "") + suffix
        : raw.trim();
    const info = {
      stat,
      op,
      number,
      evidence: raw.trim(),
      unit: unit === "%" ? "%" : null,
    };
    if (stat === "速度")
      info.basis = st === "总速" ? "total" : st === "御魂速度" ? "bonus" : null;
    push(kind, value, info);
  }
  return a;
}
function getBuild(line, explicit) {
  line = strip(line);
  if (!line) return null;
  const h = /^([A-Za-z\u3400-\u9fff·]{1,12})(?:\(([^)]*)\))?\s*:\s*/.exec(line);
  let hero = h ? shortName(h[1]) : "",
    body = h ? line.slice(h[0].length) : line;
  if (!h) {
    const a = byLength(commonHeroes).find((x) =>
      line.toLowerCase().startsWith(x),
    );
    if (a) {
      hero = a;
      body = line.slice(a.length);
    } else {
      const prefix =
        /^([A-Za-z\u3400-\u9fff·]{1,10}?)(?:带|配|用|选|穿|，|\s+)/.exec(line);
      if (prefix) {
        hero = shortName(prefix[1]);
        body = line.slice(prefix[0].length);
      }
      const setFirst = knownSets.find((x) => line.startsWith(x));
      if (setFirst) {
        const target = byLength(commonHeroes).find((x) =>
          line.toLowerCase().slice(setFirst.length).startsWith(x),
        );
        if (target) {
          hero = target;
          body = setFirst + line.slice(setFirst.length + target.length);
        }
      }
    }
  }
  if (
    !hero ||
    omRe.test(hero) ||
    /^(?:对面|自己|对方|我方|我没|遇到|攻略|条件|备注|速度|阵容|优先|没有|如果|技能|操作|阴阳师|配置|御魂)/.test(
      hero,
    )
  )
    return null;
  // In free prose the text before a comma can be a matchup or a priority,
  // not a hero. If we can't bind equipment to one speaker, keep the whole note.
  if (!explicit) {
    if (
      /^(?:对|打|遇|见|打算|本局|面对|敌|缺|没有|优先|比|当|只要|若|先|推荐)/.test(
        hero,
      ) ||
      /(?:[一二三四五六七八九\d]速|号位|拿到|分配|给|对局|出场|要用|上场)/.test(
        hero,
      ) ||
      knownSets.some((set) => hero.startsWith(set))
    )
      return null;
    if (
      !h &&
      !commonHeroes.includes(hero) &&
      (hero.length > 7 ||
        /(?:[，。；].{1,7}(?:用|带|穿|拿|配|换成))/.test(body))
    )
      return null;
    if (
      commonHeroes.some(
        (n) =>
          n !== hero &&
          new RegExp(
            "(?:^|[，；。])" + escape(n) + "(?:用|带|穿|拿|配|换成)",
          ).test(body),
      )
    )
      return null;
  }
  const { main246, slotText } = getSlots(body);
  const matchingSets = [...body.matchAll(setPattern)].map((m) =>
    m[0].replace(/\s/g, ""),
  );
  let sets = matchingSets[0] || "";
  if (matchingSets.length > 1 && /优先.*(?:再用|备选|其次)/.test(body))
    sets = unique(matchingSets).join(">");
  if (!sets && explicit && slotText) {
    const x = strip(body.split(slotText)[0]);
    if (/^[A-Za-z\u3400-\u9fff·/>]{1,12}$/.test(x)) sets = x;
  }
  const metric =
    /(?:属性\s*:|优先堆|只堆|主堆|指标\s*:|优先属性\s*:)\s*(效果命中|效果抵抗|暴击伤害|治疗量|速度|伤害|命中|攻击|生命|防御|抵抗|暴击)/.exec(
      body,
    )?.[1] || null;
  const req = requirements(body, metric);
  if (!sets && !main246.some(Boolean) && !metric && !req.length) return null;
  const tp =
    /\+\s*(防御|生命|攻击|抵抗|命中|暴击|防|生|攻|抗|命|暴)\s*(?:2|二)(?:件套?)?(?!\d)/.exec(
      body,
    );
  const notes = [
    ...(h && h[2] ? [h[2]] : []),
    ...Array.from(body.matchAll(/\(([^)]+)\)/g), (m) => m[1]),
  ];
  for (const q of body.split(/[。；]/)) {
    if (
      !q.includes("(") &&
      /(?:建议|不够|比较稳|不行|放弃|做不到|再用|注意|需要|不达|可以|重要|凑不齐)/.test(
        q,
      )
    )
      notes.push(q.trim());
  }
  const setGroups = sets
    ? sets.split(">").map((g) => splitChoices(g).map(setCanonical))
    : [];
  return {
    hero,
    sets,
    setGroups,
    main246,
    slotText,
    mainStats: main246.map((x) => x && x.map((v) => statMap[v] || v)),
    twoPiece: tp ? tp[1] + "2" : null,
    metric,
    requirements: req,
    notes: unique(notes),
    evidence: line,
  };
}
function parseBuilds(s, draft) {
  s = strip(s).replace(/\s*阴阳师\s*$/, "");
  // Do not split decimals such as 1.8万 or the middle of a speed requirement.
  const numbered =
    /(?:^|[\s。；)])\s*\d{1,2}[.、．)]\s*(?=[a-zA-Z\u3400-\u9fff])/;
  let lines;
  if (numbered.test(s))
    lines = s
      .replace(
        /(^|[\s。；)])\s*\d{1,2}[.、．)]\s*(?=[a-zA-Z\u3400-\u9fff])/g,
        "$1\n\u0002",
      )
      .split("\u0002");
  else
    lines = s.split(
      /\n+|[。；]\s*(?=[A-Za-z\u3400-\u9fff]{1,9}(?:\([^)]+\))?\s*:)(?!属性|指标)/,
    );
  for (const line of lines.map(strip).filter(Boolean)) {
    const build = getBuild(line, true);
    if (build) draft.builds.push(build);
    else draft.unresolved.push("御魂条目待核对：" + line);
  }
}
function parseSkills(s, draft) {
  const marks = [
    ...s.matchAll(
      /(神乐|晴明|源赖光|源博雅|博雅|八百比丘尼|比丘尼|藤原道长|道长)\s*:\s*/g,
    ),
  ];
  if (!marks.length && strip(s))
    draft.unresolved.push("阴阳师技能待核对：" + strip(s));
  for (let i = 0; i < marks.length; i++) {
    const m = marks[i];
    const text = strip(
      s
        .slice(m.index + m[0].length, marks[i + 1]?.index)
        .replace(/\s*阴阳师\s*$/g, ""),
    );
    const [first, ...when] = text.split(/[。，；\n]/);
    if (!first) {
      draft.unresolved.push(m[1] + "技能缺失");
      continue;
    }
    draft.onmyoji.push({
      name: omName(m[1]),
      skills: first.split(/\s*[+、]\s*/).filter(Boolean),
      when: strip(when.join("。")).replace(/^适用于?/, ""),
      evidence: m[0] + text,
    });
  }
}
const ordinal = (s) =>
  ({ 一: "1", 二: "2", 三: "3", 四: "4", 五: "5" })[s] || s;
function parseTeam(s, label, roster) {
  const first = s
    .split(/[。；\n(]/)[0]
    .trim()
    .replace(
      /(?:\s*，)?(?:带|配|阴阳师:?)\s*(?=(?:神乐|晴明|源赖光|藤原道长|道长|博雅|八百比丘尼))/,
      "+",
    );
  const tokens = first.includes("+")
    ? first.split(/\s*\+\s*/)
    : first.includes("，")
      ? first.split("，")
      : first.replace(/\s*\/\s*/g, "/").split(/\s+/);
  if (tokens.length < 5 || tokens.length > 6) return null;
  const opts = tokens.map((t) => splitChoices(strip(t)).map(shortName));
  let om = [];
  if (opts.length === 6) {
    if (!opts[5].length || !opts[5].every((n) => omRe.test(n))) return null;
    om = unique(opts.pop());
  }
  if (
    opts.some(
      (g) =>
        !g.length ||
        g.some(
          (n) =>
            !n ||
            n.length > 11 ||
            omRe.test(n) ||
            /[:；，。=<>!?]|(?:技能|手补|抢速|妖术|大招|普攻|降速|击杀|开大|对方|对面|超过|位置|不用|换成|备选|翻牌|其他|任意|看情况|起手)/.test(
              n,
            ),
        ),
    )
  )
    return null;
  const picks = opts.map((g) =>
    unique(g.map((n) => (alias[n] && roster.has(alias[n]) ? alias[n] : n))),
  );
  return {
    label: label || "",
    picks,
    onmyoji: om,
    onmyojiCanonical: om.map(omName),
    evidence: first,
  };
}
const cue = /(?:对方|对面|敌方|对手)/;
const us = /(?:我们|我方|己方|咱们|这边|我就|我出|我补|我上)/;
function classifyCond(when) {
  if (
    /(?:我方|自己|我)?(?:没有|缺少|缺|没养|未养|没有练|无)(?:[A-Za-z\u3400-\u9fff])/.test(
      when,
    ) &&
    !cue.test(when)
  )
    return "missing";
  if (cue.test(when)) return "opponent";
  if (/一速|速度|抢速|跑不过|快|慢/.test(when)) return "speed";
  return "other";
}
function pickChanges(sentence, block, roster, draft) {
  const result = block.changes,
    bases = block.base;
  const parallel = sentence.split(
    /，(?=(?:自己|我方|对方|对面|敌方|如果|若|遇到)(?:缺|没有|没养|无|有|出|亮|上))/,
  );
  if (
    parallel.length > 1 &&
    /(?:就|才|则|时)(?:选|上|翻|换|补|出)/.test(parallel[0])
  ) {
    for (const clause of parallel) pickChanges(clause, block, roster, draft);
    return;
  }
  const known = byLength([
    ...roster,
    ...bases.flatMap((b) => b.picks.flat()),
    ...commonHeroes,
  ]);
  const cleanName = (name) =>
    alias[name] && known.includes(alias[name]) ? alias[name] : name;
  function add(when, over, full = null, other = {}) {
    when = strip(when)
      .replace(/^(?:如果|若是|若|当)/, "")
      .replace(/(?:可以|直接|我们|我方|自己|就|的话|，|那么|还是|则)+$/g, "");
    if (!when && !full && !Object.keys(over).length) return;
    const valid = bases
      .map((b, i) => ({ i, b }))
      .filter(({ b }) => {
        const selected = b.picks
          .map((g, i) => over[i + 1] || g)
          .filter((g) => g.length === 1)
          .flat();
        return selected.length === unique(selected).length;
      });
    const matches = valid.filter(({ b }) =>
      Object.entries(over).every(([k, g]) =>
        g.every((n) => b.picks[k - 1].includes(n)),
      ),
    );
    const baseRef =
      matches.length === 1
        ? matches[0].i
        : valid.length === 1
          ? valid[0].i
          : undefined;
    if (!full && bases.length && !valid.length) {
      draft.unresolved.push("变阵位置可能重复：" + sentence);
      return;
    }
    const entry = {
      when: when || "未说明条件",
      pickOverrides: over,
      fullPicks: full,
      conditionType: classifyCond(when),
      evidence: sentence,
      ...other,
    };
    if (!full && baseRef !== undefined) entry.baseRef = baseRef;
    if (
      !result.some(
        (r) =>
          r.when === entry.when &&
          JSON.stringify(r.pickOverrides) === JSON.stringify(over) &&
          JSON.stringify(r.fullPicks) === JSON.stringify(full),
      )
    )
      result.push(entry);
  }
  if (sentence.length > 2400) {
    draft.unresolved.push(
      "长句请加句号以便提取变阵：" + sentence.slice(0, 32) + "…",
    );
    return;
  }
  if ((sentence.match(/\+/g) || []).length >= 4) {
    const teamRx =
      /^(.*?)(?:直接|改成|换成|翻牌|翻|换|上|用|出|:|，)\s*([^，。；:()]+(?:\+[^，。；:()]+){4,5})$/;
    const x = teamRx.exec(sentence);
    if (x) {
      const t = parseTeam(x[2], null, roster);
      if (t) {
        add(x[1], {}, t.picks, { onmyoji: t.onmyoji });
        return;
      }
    }
  }
  if (
    /(?:不要|不用|别|不必|无需|不需要|不建议)(?:再)?(?:补|选|上|换|出|翻|带)|(?:不换人|不换阵|不变阵|不翻|不出)/.test(
      sentence,
    )
  )
    return;
  const nameRE = known.map(escape).join("|");
  const duo = new RegExp(
    "^(.*?)(?:直接|选择|出|选|补|改成|换成|翻|上)(" +
      nameRE +
      ")\\+?(" +
      nameRE +
      ")$",
    "i",
  ).exec(sentence);
  if (
    duo &&
    duo[1] &&
    !(cue.test(duo[1].split("，").pop()) && !us.test(duo[1]))
  ) {
    const last = duo.slice(2).map(shortName).map(cleanName);
    if (bases.some((b) => last.every((v, i) => b.picks[i + 3].includes(v)))) {
      add(duo[1], { 4: [last[0]], 5: [last[1]] }, null, { inferredSlot: true });
      return;
    }
  }
  const rx = new RegExp(
    "(?:第)?([1-5一二三四五])(?:手|号位|位)?\\s*(?:换成|换上|换为|改成|改为|补个|上个|补|选|上|翻|出|用|带)?\\s*(" +
      nameRE +
      ")(?:\\s*[/或]\\s*(?:" +
      nameRE +
      "))*",
    "gi",
  );
  const over = {};
  let first = -1,
    when = "",
    collision = false;
  for (const p of sentence.matchAll(rx)) {
    const left = sentence.slice(0, p.index);
    const active = left.split("，").pop();
    if (
      cue.test(active) &&
      !us.test(active) &&
      !/(?:可以|就|则|的话|再|考虑|选择)$/.test(active)
    )
      continue;
    if (
      /(?:猜|可能|大概率|预计|大概|会|先看|如果|防|怕|没|别|前|不要)$/.test(
        active,
      )
    )
      continue;
    if (
      /^手?(?:按|开大|操作|平A|普攻|拉|杀)/.test(
        sentence.slice(p.index + p[0].length),
      )
    )
      continue;
    const name = shortName(p[2]),
      key = ordinal(p[1]);
    if (first === -1) {
      first = p.index;
      when = left;
    }
    if (over[key]) {
      collision = true;
      continue;
    }
    const group = splitChoices(p[0].slice(p[0].toLowerCase().indexOf(name)))
      .map(shortName)
      .map(cleanName);
    if (group.length) over[key] = group;
  }
  if (collision) {
    draft.unresolved.push("同一手出现多个条件，待分开：" + sentence);
    return;
  }
  if (first !== -1) {
    add(when, over);
    return;
  }
  // Never turn bare mentions, target names, spell use, or enemy predictions into picks.

  const indirect = new RegExp(
    "^(.*?)(?:，|就|直接|局|可以)(?:我们|我方|那我们|可以|还是|出|上|翻|补|就|用)*(" +
      nameRE +
      ")(?:拉|挖|单拉|打|，|开大|普攻)",
  ).exec(sentence);
  if (
    indirect &&
    bases.length &&
    !/操作|技能|平A|按了|秒|杀|击杀|标记|抓/.test(indirect[1]) &&
    /(?:出|我们|我方|上|翻|补|用|就|还是)$/.test(
      indirect[0].split(indirect[2])[0],
    )
  ) {
    const name = shortName(indirect[2]);
    const positions = unique(
      bases.flatMap((b) =>
        b.picks.flatMap((g, i) =>
          g.length > 1 && g.includes(name) ? [String(i + 1)] : [],
        ),
      ),
    );
    if (positions.length === 1 && indirect[1]) {
      const alt = new RegExp(
        "(?:或者|或是|也可)(?:再|选|上|换成|出)?(" + nameRE + ")",
        "i",
      ).exec(sentence);
      const options = [name];
      if (
        alt &&
        bases.some((b) => b.picks[positions[0] - 1].includes(shortName(alt[1])))
      )
        options.push(shortName(alt[1]));
      add(indirect[1], { [positions[0]]: options }, null, {
        inferredSlot: true,
      });
      return;
    }
  }
  if (
    /(?:操作|技能|普攻|平A|大招|红标|开大|按对面|击杀|砍|秒|妖术|抓|补刀)/i.test(
      sentence,
    )
  )
    return;
  const action = new RegExp(
    "(?:我们|我方|我就|我出|我上|我补|己方|这边|可以|就|才|时|则|选择|局|，)(?:可以|直接|还是|就|再|改|优先|则)*(?:出|翻|上|选|用|补个|补|换成|改成|换|带)?(" +
      nameRE +
      ")(?:就行了?|挖|吧|即可|了|就好|比较好)?$",
    "i",
  ).exec(sentence);
  if (!action) return;
  let before = sentence.slice(0, action.index);
  if (before.includes("/") && before.includes("+"))
    before = [before.split("，")[0], before.split("/").pop()].join("，");
  const act = action[0],
    name = cleanName(shortName(action[1]));
  if (
    !before ||
    (cue.test(before) &&
      !us.test(act) &&
      !/^(?:，|就|才|时|则|可以|选择|局)/.test(act))
  )
    return;
  if (/(?:操作|攻击|按了|砍|拉|抓|标记|偷|秒|控制)$/.test(before)) return;
  const isMissing = classifyCond(before) === "missing";
  const matches = unique(
    bases.flatMap((b) =>
      b.picks.flatMap((group, i) =>
        group.includes(name) ? [String(i + 1)] : [],
      ),
    ),
  );
  if (matches.length === 1)
    add(before, { [matches[0]]: [name] }, null, { inferredSlot: true });
  else if (!bases.length || isMissing) {
    add(before, {}, null, { unplaced: [name] });
    draft.unresolved.push("未写明翻牌位置：" + sentence);
  } else draft.unresolved.push("变阵位置不唯一：" + sentence);
}
function parseMatch(seg, draft, roster, hasVS) {
  const note =
    /\s*(?:备注|说明|操作建议|操作|注意事项|打法说明|Tips?)\s*[:：]/i.exec(seg);
  const main = note ? seg.slice(0, note.index) : seg;
  const remarks = note ? seg.slice(note.index + note[0].length) : "";
  const key =
    /(?:我方(?:阵容)?|阵容|方案|翻牌|队伍|我队|组合|阵型|主队|守方|进攻方|推荐队伍|推荐阵容)\s*([A-Za-z0-9一二三四五六七八九十]*)\s*(?:\(([^)]{1,32})\))?\s*[:：]\s*/gi;
  let marks = [...main.matchAll(key)];
  let condition = marks.length ? strip(main.slice(0, marks[0].index)) : "";
  const rows = [],
    notes = [];
  if (!marks.length && (main.match(/\+/g) || []).length >= 4) {
    const lead =
      /^(.*?)(?:[:：\n]|\s+)([^:：\n\s+]+(?:\s*\+\s*[^:：\n+]+){4,5})$/.exec(
        main.trim(),
      );
    if (lead && !lead[1].includes("+")) {
      condition = strip(lead[1]);
      rows.push(["", lead[2]]);
    } else rows.push(["", main]);
  } else if (!marks.length) {
    condition = hasVS ? strip(main.split(/[，:\n]/)[0]) : "";
    notes.push(main);
  }
  for (let i = 0; i < marks.length; i++) {
    const m = marks[i];
    const row = main.slice(m.index + m[0].length, marks[i + 1]?.index).trim();
    const label = [m[1], m[2]].filter(Boolean).join(" · ");
    rows.push([label, row]);
  }
  const block = {
    condition: condition || "通用",
    base: [],
    changes: [],
    operations: [],
    evidence: seg,
  };
  for (const [label, row] of rows) {
    const p = row.split(/\s*(?=[(。；\n])/)[0];
    const team = parseTeam(p, label, roster);
    if (team) {
      for (const name of team.picks.flat()) roster.add(name);
      block.base.push(team);
      if (row.slice(p.length).trim()) notes.push(row.slice(p.length));
    } else draft.unresolved.push("未能确认五手与阴阳师：" + row);
  }
  if (remarks) notes.push(remarks);
  for (let line of notes
    .join("。")
    .split(/[。；\n]+/)
    .map(trimNote)
    .filter(Boolean)) {
    if (/^\(.*\)$/.test(line)) line = line.slice(1, -1);
    if (!line) continue;
    block.operations.push(line);
    pickChanges(line, block, roster, draft);
  }
  if (block.base.length || block.operations.length || hasVS)
    draft.matchups.push(block);
}
export function extractGuide(input) {
  const sourceText = String(input ?? "");
  const draft = {
    matchups: [],
    builds: [],
    onmyoji: [],
    unresolved: [],
    sourceText,
  };
  let text = normalize(sourceText);
  if (!text) {
    draft.unresolved.push("请粘贴文字攻略");
    return draft;
  }
  if (text.length > 100000) {
    draft.unresolved.push("文字过长，请按不同攻略拆开导入（每次 10 万字内）");
    return draft;
  }
  const bv = /\bBV[A-Za-z0-9]{10}\b/i.exec(text);
  if (bv) draft.source = bv[0];
  text = text.replace(/^BV[A-Za-z0-9]{10}\s*/i, "");
  const skill =
    /(?:【?\s*阴阳师(?:的)?技能(?:搭配|选择|配置)?\s*】?\s*:?)|(?:阴阳师\s*:\s*(?=(?:神乐|晴明|源赖光|道长|藤原道长|博雅|八百比丘尼)\s*:))/.exec(
      text,
    );
  if (skill) {
    parseSkills(text.slice(skill.index + skill[0].length), draft);
    text = text.slice(0, skill.index);
  }
  const builds =
    /【?(?:御魂(?:配置|搭配|推荐|要求|方案)?|式神配置|配装|配置区|配置表|配置码)\s*】?\s*:?\s*(?=(?:\d{1,2}[.、．)]|[A-Za-z\u3400-\u9fff]{1,12}(?:\([^)]+\))?\s*:|\n|$))/.exec(
      text,
    );
  if (builds) {
    parseBuilds(text.slice(builds.index + builds[0].length), draft);
    text = text.slice(0, builds.index);
  }
  text = text.trim();
  const roster = new Set(draft.builds.map((x) => x.hero));
  if (text) {
    const vs = [...text.matchAll(/(?:r?vs\.?|对阵[ :]|对局:)\s*:?\s*/gi)];
    if (vs.length) {
      const title = strip(text.slice(0, vs[0].index));
      if (title && title.length < 100) draft.title = title;
      else if (title) draft.unresolved.push("首段待核对：" + title);
      for (let i = 0; i < vs.length; i++)
        parseMatch(
          text.slice(vs[i].index + vs[i][0].length, vs[i + 1]?.index).trim(),
          draft,
          roster,
          true,
        );
    } else if (
      (text.match(/\+/g) || []).length >= 4 ||
      /(?:我方|阵容|方案|翻牌|队伍|我队)[0-9一二三]*\s*:/.test(text)
    )
      parseMatch(text, draft, roster, false);
    else if (builds && text.length < 80) draft.title = text;
    else {
      const rest = [];
      for (const line of text.split(/\n+/g).map(strip).filter(Boolean)) {
        const build = getBuild(line, false);
        if (build) draft.builds.push(build);
        else rest.push(line);
      }
      if (rest.length) {
        parseMatch(rest.join("\n"), draft, roster, false);
        if (!draft.matchups.some((m) => m.base.length || m.changes.length))
          draft.unresolved.push("没有可确定的五手或变阵，保留原文");
      }
    }
  }
  draft.unresolved = unique(draft.unresolved);
  return draft;
}
