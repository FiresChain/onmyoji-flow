/* Pair scorer. Pass ONE clause and exact, non-overlapping candidate names.
 * Not a selector for automatic game actions. UI should always show evidence.
 */

const model = {
  b: -5.9202,
  w: {
    action: 0.76882,
    after: 1.26484,
    avoid: -0.10203,
    close: 1.53588,
    combat: -0.59378,
    enemyName: -0.40134,
    "has:other": 0.28658,
    "has:target": 1.13862,
    high: 2.07224,
    "left:#先拉": -0.03204,
    "left:#战打": -0.15277,
    "left:+|": -0.05935,
    "left:0+|": -0.05935,
    "left:H": 0.71267,
    "left:H|": -0.07393,
    "left:H再选": 0.34107,
    "left:H战让": -0.47312,
    "left:H是": -0.18693,
    "left:H选": 1.1422,
    "left:X": -0.23405,
    "left:X|": -0.03425,
    "left:X再选": -0.25144,
    "left:X战让": 0.00689,
    "left:X是": -0.02766,
    "left:X选": -0.67215,
    "left:|": -0.16753,
    "left:|H": 0.28913,
    "left:|H选": 0.44068,
    "left:|X": -0.08962,
    "left:|X选": -0.33216,
    "left:为了": -0.10203,
    "left:了": -0.15446,
    "left:二战由": -0.03791,
    "left:于有": 0.00655,
    "left:优先战": -0.00589,
    "left:先战": -0.00589,
    "left:先拉": -0.03204,
    "left:再选": 0.08963,
    "left:到就选": 0.7755,
    "left:到有": 0.00706,
    "left:变|H": 0.28913,
    "left:变|X": -0.08962,
    "left:对线有": -0.01716,
    "left:就选": 0.51165,
    "left:我H是": 0.38725,
    "left:我H选": 0.19058,
    "left:我X是": -0.03285,
    "left:我X选": -0.30511,
    "left:战": -0.00589,
    "left:战打": -0.15277,
    "left:战由": -0.03791,
    "left:战让": -0.46623,
    "left:打": -0.15277,
    "left:拉": -0.03204,
    "left:敌H是": -0.57418,
    "left:敌X是": 0.00518,
    "left:敌选": -0.25008,
    "left:敌选了": -0.05243,
    "left:是": -0.2146,
    "left:有": -0.00354,
    "left:由": -0.03791,
    "left:看到有": 0.00706,
    "left:禁为了": -0.10203,
    "left:稳就选": -0.26385,
    "left:线有": -0.01716,
    "left:让": -0.46623,
    "left:话H选": 0.51094,
    "left:话X选": -0.03488,
    "left:调H|": -0.07393,
    "left:调X|": -0.03425,
    "left:选": 0.82125,
    "left:选了": -0.05243,
    "left:选于有": 0.00655,
    "one-slot": 1.53588,
    otherAfter: -0.48934,
    "owner:none": 0.13355,
    "owner:我": 0.23987,
    "owner:敌": -0.40134,
    "right:|": -0.17906,
    "right:|H": -0.28332,
    "right:|H再": -0.03488,
    "right:|H看": -0.07839,
    "right:|H选": -0.17005,
    "right:|X": 0.91236,
    "right:|X再": 0.51094,
    "right:|X看": 0.01315,
    "right:|X选": 0.38826,
    "right:|具": -0.26385,
    "right:|具体": -0.26385,
    "right:|只": 0.00033,
    "right:|只适": 0.00033,
    "right:|我": -0.62026,
    "right:|我H": -0.03723,
    "right:|我X": -0.01403,
    "right:|我阵": -0.56899,
    "right:|选": -0.15277,
    "right:|选阵": -0.15277,
    "right:不": 0.27911,
    "right:不变": 0.27911,
    "right:不变|": 0.27911,
    "right:优": -0.10818,
    "right:优先": -0.10818,
    "right:优先处": -0.10818,
    "right:先": -0.03791,
    "right:先拉": -0.03791,
    "right:先拉#": -0.03791,
    "right:就": -0.25008,
    "right:就让": -0.25008,
    "right:就让我": -0.25008,
    "right:带": -0.08627,
    "right:带招": -0.08627,
    "right:带招财": -0.08627,
    "right:战": -0.46623,
    "right:战打": -0.46623,
    "right:战打#": -0.46623,
    "right:打": 0.7755,
    "right:打H": 1.26484,
    "right:打H|": 1.26484,
    "right:打X": -0.48934,
    "right:打X|": -0.48934,
    "right:禁": 0.1995,
    "right:禁选": 0.1995,
    "right:禁选|": 0.1995,
    "right:调": -0.10203,
    "right:调H": -0.06999,
    "right:调H|": -0.06999,
    "right:调X": -0.03203,
    "right:调X|": -0.03203,
    "right:选": -0.05935,
    "right:选火": -0.05935,
    "right:选火灵": -0.05935,
    roleCue: 0.57782,
    "slot:H": 1.37994,
    "slot:X": -1.17524,
    "slot:none": -0.22608,
  },
};

function feature(text, names, slot, hero) {
  const byLength = [...new Set(names)]
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);
  const re = new RegExp(
    byLength.map((s) => s.replace(/[.*+?^$()|[\]\\]/g, "\\$&")).join("|"),
    "gu",
  );
  const s = text
    .replace(/\s+/g, "")
    .replace(re, (t) => (t === hero ? "@" : "#"))
    .replace(/[：:；;！。！？,，、]/g, "|")
    .replace(/四/g, "4")
    .replace(/五/g, "5")
    .replace(/(?<!\d)第?([45])(?!\d)(?:号位|手|位)?/g, (_, d) =>
      d == slot ? "H" : "X",
    )
    .replace(/(?:他们|对面|对方|对手|敌方)/g, "敌")
    .replace(/(?:我们|我方|自己|己方|咱们|我)/g, "我")
    .replace(/(?:不必|不能|不要|不用|别|莫|无需)/g, "禁")
    .replace(/(?:换成|换上|改用|出|上|拿|翻|补|选|用|换|派)/g, "选")
    .replace(/(?:技能|普攻|大招|回合|开大|拉条|平A|秒|红标|标记|杀)/g, "战");
  const f = new Set();
  const flag = (k, v) => {
    if (v) f.add(k);
  };
  flag("has:target", s.includes("H"));
  flag("has:other", s.includes("X"));
  for (const m of s.matchAll(/@/g)) {
    const l = s.slice(0, m.index),
      r = s.slice(m.index + 1);
    const seg = l.split("|").pop(),
      tail = r.split("|")[0];
    const owner = (seg.match(/[敌我]/g) || []).pop();
    const pos = (seg.match(/[HX]/g) || []).pop();
    const why = seg.split(/[HX]/g).pop();
    for (let n = 1; n <= 3; n++) {
      if (l.length >= n) f.add("left:" + l.slice(-n));
      if (r.length >= n) f.add("right:" + r.slice(0, n));
    }
    f.add("owner:" + (owner || "none"));
    f.add("slot:" + (pos || "none"));
    flag("action", seg.includes("选"));
    flag("avoid", seg.includes("禁"));
    flag("combat", seg.includes("战") || tail.includes("战"));
    flag("anticipate", /可能|概率|预判|估计|猜/.test(seg));
    flag("one-slot", pos === "H" && !/[#@]/.test(why));
    flag("close", pos === "H" && why.length <= 3);
    flag(
      "high",
      pos === "H" &&
        /^[我选再还是就先]*$/.test(why) &&
        owner !== "敌" &&
        !seg.includes("禁"),
    );
    flag("after", /^[打做放摆当第是]?H/.test(tail));
    flag("otherAfter", /^[打做放摆当第是]?X/.test(tail));
    flag(
      "continued",
      /H[^|]*[|][^|]*$/.test(l) && !pos && owner === "我" && seg.includes("选"),
    );
    flag("enemyName", owner === "敌" && !seg.includes("就"));
    flag("roleCue", pos === "H" && owner === "我");
  }
  return [...f];
}

/**
 * @param {string} text
 * @param {string[]} names
 * @returns {{hero: string, slot: 4 | 5, score: number, suggested: boolean}[]}
 */
export function scoreGuideSlots(text, names) {
  const out = [];
  for (const h of [...new Set(names)].sort())
    for (const s of [4, 5]) {
      if (!h || !text.includes(h)) continue;
      const keys = feature(text, names, s, h);
      const v = keys.reduce((sum, k) => sum + (model.w[k] || 0), model.b);
      const score = 1 / (1 + Math.exp(-v));
      out.push({ hero: h, slot: s, score, suggested: score >= 0.5 });
    }
  return out;
}
