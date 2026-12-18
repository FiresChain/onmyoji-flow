import { describe, expect, it } from "vitest";
import { parseGuideDraft } from "../utils/guideLab/draft";
import { extractGuide } from "../utils/guideLab/extractor.js";

const fastBuildId = "00000000-0000-4000-8000-000000000001";
const slowBuildId = "00000000-0000-4000-8000-000000000002";

const linkedDraft = () => ({
  builds: [
    { hero: "鬼王酒吞童子", sets: "油赤子", buildId: fastBuildId },
    { hero: "鬼吞", sets: "火灵", buildId: slowBuildId },
  ],
  matchups: [
    {
      base: [
        {
          picks: [["鬼吞", "鬼吞", "孔雀"]],
          buildRefs: { 1: [fastBuildId, slowBuildId, null] },
        },
      ],
      changes: [
        { pickOverrides: { 4: ["鬼吞"] }, buildRefs: { 4: [slowBuildId] } },
        { fullPicks: [["鬼王酒吞童子"]], buildRefs: { 1: [fastBuildId] } },
      ],
    },
  ],
});

describe("parseGuideDraft", () => {
  it("accepts the local extractor output and retains only editable data", () => {
    const draft = parseGuideDraft(
      extractGuide(
        "BV1hjy6zfEXxvs离封 我方：不知火+鬼吞+石长姬+阎魔+孔雀/奶切+神乐。" +
          "备注：对方协战，我方4孔雀5奶切。御魂1.咲耶：散件，速度至少157。" +
          "阴阳师技能：神乐：炼狱+疾风。",
      ),
    );

    expect(draft.title).toBe("");
    expect(draft.matchups[0].base[0]).toEqual({
      picks: [["不知火"], ["鬼吞"], ["石长姬"], ["阎魔"], ["孔雀", "奶切"]],
      onmyoji: ["神乐"],
    });
    expect(draft.matchups[0].changes[0]).toEqual({
      when: "对方协战",
      pickOverrides: { 4: ["孔雀"], 5: ["奶切"] },
      fullPicks: null,
      baseRef: 0,
    });
    expect(draft.builds[0].requirements).toEqual([
      { value: "速度至少157", kind: "hard" },
    ]);
    expect(draft.onmyoji).toEqual([
      { name: "神乐", skills: ["炼狱", "疾风"], when: "" },
    ]);
    expect(draft).not.toHaveProperty("source");
    expect(draft).not.toHaveProperty("sourceText");
    expect(draft.matchups[0].changes[0]).not.toHaveProperty("evidence");
    expect(parseGuideDraft(draft)).toEqual(draft);
  });

  it("accepts raw and singly fenced JSON without accepting surrounding prose", () => {
    const json =
      '{"builds":[{"hero":"鬼吞","sets":["招财","油赤子"],"main246":[[],null,["生"]]}],"onmyoji":[{"name":"神乐","skills":"炼狱＋疾风"}]}';
    const draft = parseGuideDraft(json);
    expect(draft.builds[0]).toEqual({
      hero: "鬼吞",
      sets: "招财/油赤子",
      main246: [null, null, ["生"]],
      twoPiece: null,
      metric: null,
      requirements: [],
      notes: [],
    });
    expect(draft.onmyoji[0].skills).toEqual(["炼狱", "疾风"]);
    expect(parseGuideDraft(`\`\`\`JSON\r\n${json}\r\n\`\`\``)).toEqual(draft);
    expect(parseGuideDraft(`\`\`\`\n${json}\n\`\`\``)).toEqual(draft);
    expect(() =>
      parseGuideDraft(`参考内容\n\`\`\`json\n${json}\n\`\`\``),
    ).toThrow("检查引号");
    expect(() => parseGuideDraft(`\`\`\`json\n${json}\n\`\`\`\n说明`)).toThrow(
      "一层",
    );
  });

  it("normalizes individual main stats without relaxing text validation", () => {
    const raw = (slot: unknown) => ({
      builds: [{ hero: "鬼吞", main246: [slot, "生", ["生", "防"]] }],
    });
    expect(parseGuideDraft(raw("速")).builds[0].main246).toEqual([
      ["速"],
      ["生"],
      ["生", "防"],
    ]);
    expect(() => parseGuideDraft(raw("<img>"))).toThrow("纯文本");
    expect(() => parseGuideDraft(raw(42))).toThrow("必须是数组");
  });

  it("leaves missing hands and ambiguous base references unresolved", () => {
    const draft = parseGuideDraft({
      matchups: [
        {
          base: [
            { picks: [["鬼吞"], null, ["石长姬"]] },
            { picks: [[], [], ["石长姬"]] },
          ],
          changes: [
            { when: "不抢速", pickOverrides: { 5: ["孔雀"] }, baseRef: null },
          ],
        },
        {
          operations: ["鬼吞>阎魔；队伍速度<250时等一轮"],
          changes: [
            { pickOverrides: { 4: ["咲耶"], 5: [] } },
            { fullPicks: [["鬼吞"], [], ["石长姬"]], unplaced: ["阎魔"] },
          ],
        },
      ],
    });
    expect(draft.matchups[0].base[0].picks).toEqual([
      ["鬼吞"],
      [],
      ["石长姬"],
      [],
      [],
    ]);
    expect(draft.matchups[0].changes[0]).not.toHaveProperty("baseRef");
    expect(draft.matchups[1].base).toEqual([]);
    expect(draft.matchups[1].operations).toEqual([
      "鬼吞>阎魔；队伍速度<250时等一轮",
    ]);
    expect(draft.matchups[1].changes).toEqual([
      { when: "", pickOverrides: { 4: ["咲耶"] } },
      {
        when: "",
        pickOverrides: {},
        fullPicks: [["鬼吞"], [], ["石长姬"], [], []],
        unplaced: ["阎魔"],
      },
    ]);
    expect(draft.builds).toEqual([]);
  });

  it("round-trips duplicate candidates with independent build IDs in all lineup forms", () => {
    const draft = parseGuideDraft(linkedDraft());
    expect(draft.builds.map(({ buildId }) => buildId)).toEqual([
      fastBuildId,
      slowBuildId,
    ]);
    const [matchup] = draft.matchups;
    expect(matchup.base[0].picks[0]).toEqual(["鬼吞", "鬼吞", "孔雀"]);
    expect(matchup.base[0].buildRefs).toEqual({
      1: [fastBuildId, slowBuildId, null],
    });
    expect(matchup.changes.map(({ buildRefs }) => buildRefs)).toEqual([
      { 4: [slowBuildId] },
      { 1: [fastBuildId] },
    ]);
    expect(parseGuideDraft(JSON.stringify(draft))).toEqual(draft);
  });

  it.each([
    [null, "必须是 JSON 对象"],
    [{ 0: [fastBuildId] }, "只接受"],
    [{ 1: null }, "必须是数组"],
    [{ 1: [fastBuildId, slowBuildId] }, "必须与本手候选逐项对应"],
    [{ 2: [fastBuildId] }, "必须与本手候选逐项对应"],
    [{ 1: [fastBuildId, , null] }, "必须是小写 UUID"],
    [{ 1: [fastBuildId, true, null] }, "必须是小写 UUID"],
    [{ 1: [slowBuildId, slowBuildId, fastBuildId] }, "式神与翻牌候选不匹配"],
    [
      { 1: ["00000000-0000-4000-8000-000000000003", slowBuildId, null] },
      "御魂配置不存在",
    ],
  ])("rejects invalid build references %o", (buildRefs, message) => {
    const raw = linkedDraft();
    expect(() =>
      parseGuideDraft({
        ...raw,
        matchups: [{ base: [{ ...raw.matchups[0].base[0], buildRefs }] }],
      }),
    ).toThrow(message as string);
  });

  it("rejects misaligned blank candidates and references to unchanged base picks", () => {
    const raw = linkedDraft();
    raw.matchups[0].base[0].picks[0].unshift(" ");
    expect(() => parseGuideDraft(raw)).toThrow("必须与本手候选逐项对应");
    raw.matchups[0].base[0].picks[0].shift();
    expect(() =>
      parseGuideDraft({
        ...raw,
        matchups: [
          {
            ...raw.matchups[0],
            changes: [
              {
                baseRef: 0,
                pickOverrides: { 4: ["孔雀"] },
                buildRefs: { 1: [fastBuildId] },
              },
            ],
          },
        ],
      }),
    ).toThrow("必须与本手候选逐项对应");
  });

  it("rejects duplicate and malformed build IDs even when unreferenced", () => {
    const { builds } = linkedDraft();
    expect(() =>
      parseGuideDraft({
        builds: [builds[0], { ...builds[1], buildId: fastBuildId }],
      }),
    ).toThrow("御魂配置标识重复");
    expect(() =>
      parseGuideDraft({
        builds: [{ ...builds[0], buildId: `${fastBuildId}\n` }],
      }),
    ).toThrow("必须是小写 UUID");
  });

  it.each([
    [{ pickOverrides: { 6: ["孔雀"] } }, "pickOverrides 只接受"],
    [{ pickOverrides: { "05": ["孔雀"] } }, "pickOverrides 只接受"],
    [{ pickOverrides: { 5: "孔雀" } }, "pickOverrides.5 必须是数组"],
    [
      { fullPicks: Array.from({ length: 6 }, () => []) },
      "fullPicks 最多允许 5 项",
    ],
    [
      { fullPicks: [["鬼吞"]], pickOverrides: { 4: ["咲耶"] } },
      "完整变阵和局部换人",
    ],
    [{ baseRef: 1 }, "baseRef 必须引用"],
    [{ baseRef: -1 }, "baseRef 必须引用"],
    [{ baseRef: "0" }, "baseRef 必须引用"],
    [{ inferredSlot: "true" }, "inferredSlot 必须是布尔值"],
  ])("rejects invalid change fields %o", (change, message) => {
    expect(() =>
      parseGuideDraft({
        matchups: [{ base: [{ picks: [["鬼吞"]] }], changes: [change] }],
      }),
    ).toThrow(message);
  });

  it("does not copy unknown keys or execute a property accessor", () => {
    const draft = parseGuideDraft(
      '{"unresolved":["缺原文"],"__proto__":{"polluted":true},"source":"https://example.com"}',
    );
    expect(draft.unresolved).toEqual(["缺原文"]);
    expect(draft).not.toHaveProperty("polluted");
    expect(draft).not.toHaveProperty("source");
    const readTitle = () => {
      throw new Error("unexpected getter");
    };
    expect(() =>
      parseGuideDraft(Object.defineProperty({}, "title", { get: readTitle })),
    ).toThrow("title 必须是普通 JSON 值");
  });

  it.each([
    "<em>补孔雀</em>",
    "<img/src=cover>",
    "https://example.com",
    "//example.com",
  ])(
    "rejects executable or link markup in accepted text fields %s",
    (value) => {
      expect(() =>
        parseGuideDraft({ matchups: [{ operations: [value] }] }),
      ).toThrow("operations[0] 只支持纯文本");
    },
  );

  it("rejects empty and oversized drafts with targeted errors", () => {
    expect(() =>
      parseGuideDraft({ title: "只有标题", builds: null, matchups: [{}] }),
    ).toThrow("没有可用内容");
    expect(() =>
      parseGuideDraft({
        matchups: [{ base: [{ label: "底阵一" }] }],
        builds: [{ requirements: [{ kind: "soft" }] }],
      }),
    ).toThrow("没有可用内容");
    expect(() =>
      parseGuideDraft({ builds: [{ hero: "式".repeat(61) }] }),
    ).toThrow("hero 最多允许 60 字符");
    expect(() =>
      parseGuideDraft({ matchups: Array.from({ length: 41 }, () => ({})) }),
    ).toThrow("matchups 最多允许 40 项");
    expect(() =>
      parseGuideDraft({
        unresolved: Array.from({ length: 61 }, () => "字".repeat(1000)),
      }),
    ).toThrow("文本总量超过 60000 字符");
    expect(() => parseGuideDraft(" ".repeat(200001))).toThrow(
      "超过 200000 字符",
    );
  });
});
