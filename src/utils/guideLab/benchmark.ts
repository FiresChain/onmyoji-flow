import cases from "./benchmarkData.json";
import { scoreLine } from "./engine";

interface SlotChoice {
  hero: string;
  slot: number;
}

interface BenchmarkStats {
  exact: number;
  tp: number;
  fp: number;
  fn: number;
}

interface BenchmarkRow {
  text: string;
  names: string[];
  expected: SlotChoice[];
  predicted: SlotChoice[];
}

function updateStats(
  stats: BenchmarkStats,
  expected: SlotChoice[],
  predicted: SlotChoice[],
) {
  const expectedKeys = new Set(
    expected.map(({ hero, slot }) => `${slot}:${hero}`),
  );
  const predictedKeys = new Set(
    predicted.map(({ hero, slot }) => `${slot}:${hero}`),
  );
  const tp = [...predictedKeys].filter((key) => expectedKeys.has(key)).length;
  const fp = predictedKeys.size - tp;
  const fn = expectedKeys.size - tp;

  stats.exact += Number(fp === 0 && fn === 0);
  stats.tp += tp;
  stats.fp += fp;
  stats.fn += fn;
}

function suggestedChoices(scores: ReturnType<typeof scoreLine>["scores"]) {
  return scores
    .filter(({ suggested }) => suggested)
    .map(({ hero, slot }) => ({ hero, slot }));
}

export function runBenchmark(score = scoreLine): {
  stats: BenchmarkStats;
  rows: BenchmarkRow[];
} {
  const stats = { exact: 0, tp: 0, fp: 0, fn: 0 };

  // Retain all cases, including repeated sentences, in the original suite order.
  const rows = cases.map(({ text, names, expected }) => {
    const predicted = suggestedChoices(score(text, [...names]).scores);

    updateStats(stats, expected, predicted);

    return {
      text,
      names: [...names],
      expected: expected.map(({ hero, slot }) => ({ hero, slot })),
      predicted,
    };
  });

  return { stats, rows };
}
