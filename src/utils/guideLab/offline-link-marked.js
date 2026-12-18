/* Pair scorer. Pass ONE clause and exact, non-overlapping candidate names.
 * Not a selector for automatic game actions. UI should always show evidence.
 */

const model = {
  b: -6.95256,
  w: {
    action: 0.97481,
    after: 1.07807,
    avoid: -0.31957,
    close: 1.73067,
    combat: -0.50208,
    continued: 1.85291,
    enemyName: -0.68871,
    "has:other": -0.53131,
    "has:target": 2.28508,
    high: 1.6612,
    "left:#H": 0.20156,
    "left:#X": -0.04107,
    "left:#|H": 0.33368,
    "left:#|X": -0.0309,
    "left:#先拉": -0.02669,
    "left:#就选": -0.22273,
    "left:#战打": -0.20137,
    "left:+|": -0.01929,
    "left:0+|": -0.01929,
    "left:H": 0.62216,
    "left:H#X": -0.04107,
    "left:H|": -0.09281,
    "left:H再选": 0.27953,
    "left:H战让": -0.54576,
    "left:H是": -0.21174,
    "left:H选": 0.65272,
    "left:X": -0.27306,
    "left:X#H": 0.20156,
    "left:X|": 0.00184,
    "left:X再选": -0.18261,
    "left:X战让": 0.00581,
    "left:X是": -0.01436,
    "left:X选": -0.62375,
    "left:|": -0.20305,
    "left:|H": 0.68036,
    "left:|H选": 0.4995,
    "left:|X": -0.06014,
    "left:|X选": -0.27489,
    "left:|我H": 0.18514,
    "left:|我X": -0.0639,
    "left:|我选": 0.46224,
    "left:为了": -0.07573,
    "left:了": -0.19449,
    "left:二战由": 0.00849,
    "left:于有": 0.00171,
    "left:优先战": 0.0012,
    "left:先H": 0.20156,
    "left:先X": -0.04107,
    "left:先战": 0.0012,
    "left:先拉": -0.02669,
    "left:再选": 0.09691,
    "left:决定|": -0.09279,
    "left:到": -0.02111,
    "left:到就选": 0.82283,
    "left:到有": 0.01206,
    "left:变|H": 0.34668,
    "left:变|X": -0.02924,
    "left:在H选": -1.3739,
    "left:在X选": 0.00558,
    "left:定|": -0.09279,
    "left:对线有": -0.01202,
    "left:就H": 0.27332,
    "left:就X": -0.00762,
    "left:就选": 0.33641,
    "left:我H": 0.18514,
    "left:我H是": 0.21947,
    "left:我H选": 0.04054,
    "left:我X": -0.0639,
    "left:我X是": -0.01956,
    "left:我X选": -0.34216,
    "left:我先H": 0.20156,
    "left:我先X": -0.04107,
    "left:我选": 0.46224,
    "left:战": 0.0012,
    "left:战打": -0.20137,
    "left:战由": 0.00849,
    "left:战让": -0.53995,
    "left:打": -0.20137,
    "left:拉": -0.02669,
    "left:敌H是": -0.43121,
    "left:敌X是": 0.00521,
    "left:敌选": -0.25111,
    "left:敌选了": -0.11877,
    "left:时H选": 0.95833,
    "left:时X选": 0.00326,
    "left:是": -0.2261,
    "left:有": 0.00175,
    "left:由": 0.00849,
    "left:看到有": 0.01206,
    "left:禁为了": -0.07573,
    "left:禁见到": -0.02111,
    "left:种就H": 0.27332,
    "left:种就X": -0.00762,
    "left:稳就选": -0.26368,
    "left:线有": -0.01202,
    "left:见到": -0.02111,
    "left:让": -0.53995,
    "left:话H选": 0.52825,
    "left:话X选": -0.01555,
    "left:调H|": -0.09281,
    "left:调X|": 0.00184,
    "left:这里选": 0.42015,
    "left:选": 1.09357,
    "left:选了": -0.11877,
    "left:选于有": 0.00171,
    "left:里选": 0.42015,
    "one-slot": 1.73067,
    otherAfter: -0.134,
    "owner:none": -0.09851,
    "owner:我": 0.80277,
    "owner:敌": -0.68871,
    "right:H": -0.0639,
    "right:H#": -0.0639,
    "right:H#|": -0.0639,
    "right:X": 0.18514,
    "right:X#": 0.18514,
    "right:X#|": 0.18514,
    "right:|": 0.36535,
    "right:|H": -0.45846,
    "right:|H#": -0.00762,
    "right:|H再": -0.01555,
    "right:|H看": -0.11888,
    "right:|H还": -0.08612,
    "right:|H选": -0.23029,
    "right:|X": 1.01609,
    "right:|X#": 0.27332,
    "right:|X再": 0.52825,
    "right:|X看": 0.00356,
    "right:|X还": -0.01878,
    "right:|X选": 0.22974,
    "right:|具": -0.26368,
    "right:|具体": -0.26368,
    "right:|原": -0.22273,
    "right:|原阵": -0.22273,
    "right:|只": 0.03461,
    "right:|只适": 0.03461,
    "right:|我": -1.79494,
    "right:|我H": -0.00908,
    "right:|我X": 0.00848,
    "right:|我选": -1.36833,
    "right:|我阵": -0.426,
    "right:|禁": 0.30278,
    "right:|禁先": 0.30278,
    "right:|选": -0.20137,
    "right:|选阵": -0.20137,
    "right:不": 0.4923,
    "right:不变": 0.4923,
    "right:不变|": 0.4923,
    "right:优": -0.09097,
    "right:优先": -0.09097,
    "right:优先处": -0.09097,
    "right:先": -1.46287,
    "right:先拉": 0.00849,
    "right:先拉#": 0.00849,
    "right:先放": -1.47136,
    "right:先放一": -1.47136,
    "right:就": 0.19002,
    "right:就行": 0.46224,
    "right:就行|": 0.46224,
    "right:就让": -0.25111,
    "right:就让我": -0.25111,
    "right:就选": -0.02111,
    "right:就选#": -0.02111,
    "right:带": -0.02408,
    "right:带招": -0.02408,
    "right:带招财": -0.02408,
    "right:战": -0.53995,
    "right:战打": -0.53995,
    "right:战打#": -0.53995,
    "right:打": 0.82283,
    "right:打H": 1.14197,
    "right:打H|": 1.14197,
    "right:打X": -0.31915,
    "right:打X|": -0.31915,
    "right:没": -0.09279,
    "right:没抽": -0.09279,
    "right:没抽到": -0.09279,
    "right:禁": 0.31743,
    "right:禁选": 0.31743,
    "right:禁选|": 0.31743,
    "right:调": -0.07573,
    "right:调H": -0.07823,
    "right:调H|": -0.07823,
    "right:调X": 0.0025,
    "right:调X|": 0.0025,
    "right:选": -0.01929,
    "right:选火": -0.01929,
    "right:选火灵": -0.01929,
    roleCue: 0.84829,
    "slot:H": 1.52369,
    "slot:X": -1.59598,
    "slot:none": 0.08955,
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
