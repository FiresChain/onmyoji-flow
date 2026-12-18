import { afterEach, describe, expect, it, vi } from "vitest";
import { runBenchmark } from "@/utils/guideLab/benchmark";
import cases from "@/utils/guideLab/benchmarkData.json";
import * as engine from "@/utils/guideLab/engine";
import { scoreGuideSlots as scoreBaseline } from "../../scripts/guide-models/offline-link-baseline.mjs";

afterEach(() => vi.restoreAllMocks());

describe("guide lab benchmark", () => {
  it("compares the shipped model with the original model on the raw challenge", () => {
    const baseline = runBenchmark((text, names) => ({
      scores: scoreBaseline(text.replace(/\s+/g, ""), names),
    }));
    expect(baseline.stats).toEqual({ exact: 50, tp: 35, fp: 25, fn: 30 });
    expect(runBenchmark().stats).toEqual({ exact: 60, tp: 45, fp: 25, fn: 20 });
  });
  it("keeps only the short challenge cases and sends only text and candidates to the model", () => {
    const scoreLine = vi
      .spyOn(engine, "scoreLine")
      .mockReturnValue({ scores: [] });

    const result = runBenchmark();

    expect(cases).toHaveLength(90);
    expect(cases.filter(({ expected }) => expected.length === 0)).toHaveLength(
      45,
    );
    expect(cases.flatMap(({ expected }) => expected)).toHaveLength(65);
    for (const item of cases) {
      expect(Object.keys(item).sort()).toEqual(["expected", "names", "text"]);
      for (const { hero, slot } of item.expected) {
        expect(item.names).toContain(hero);
        expect([4, 5]).toContain(slot);
      }
    }
    expect(scoreLine.mock.calls).toEqual(
      cases.map(({ text, names }) => [text, names]),
    );
    expect(
      result.rows.map(({ text, names, expected }) => ({
        text,
        names,
        expected,
      })),
    ).toEqual(cases);
    expect(result.stats).toEqual({ exact: 45, tp: 0, fp: 0, fn: 65 });
  });

  it("counts proposed hero and slot pairs and ignores their order for exact matches", () => {
    const example = cases.find(({ expected }) => expected.length === 2)!;
    const [fourth, fifth] = example.expected;
    const partial = runBenchmark((text) => ({
      scores:
        text === example.text
          ? [
              { hero: fourth.hero, slot: 4, score: 0.9, suggested: true },
              { hero: fifth.hero, slot: 4, score: 0.8, suggested: true },
              { hero: fifth.hero, slot: 5, score: 0.1, suggested: false },
            ]
          : [],
    }));
    const reordered = runBenchmark((text) => ({
      scores:
        text === example.text
          ? [
              { hero: fifth.hero, slot: 5, score: 0.9, suggested: true },
              { hero: fourth.hero, slot: 4, score: 0.9, suggested: true },
            ]
          : [],
    }));

    expect(partial.rows.find(({ text }) => text === example.text)).toEqual({
      ...example,
      predicted: [fourth, { hero: fifth.hero, slot: 4 }],
    });
    expect(partial.stats).toEqual({ exact: 45, tp: 1, fp: 1, fn: 64 });
    expect(reordered.stats).toEqual({ exact: 46, tp: 2, fp: 0, fn: 63 });
  });
});
