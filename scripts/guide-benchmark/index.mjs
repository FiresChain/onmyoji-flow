import { createHash } from "node:crypto";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { basename, join, resolve } from "node:path";
import { unzipSync } from "fflate";
import { analyzeGuide } from "../../src/utils/guideLab/engine.ts";
import { routeGuideFragment } from "../../src/utils/guideLab/offline-router.js";
import { checkFields } from "./fields.mjs";
import { renderReport } from "./report.mjs";

// These whole-sample labels were supplied by the previous Dot route experiment.
// They are fixed scoring inputs and never passed to Flow.
const datasets = [
  {
    name: "参考改写",
    file: "reference_eval.jsonl",
    prefix: "R",
    labels: [
      "build",
      "build",
      "build",
      "draft",
      "draft",
      "draft",
      "build",
      "build",
      "build",
      "build",
      "draft",
      "review",
      "review",
      "draft",
      "build",
      "operation",
    ],
  },
  {
    name: "合成种子",
    file: "synthetic_train_seed.jsonl",
    prefix: "S",
    labels: [
      "build",
      "build",
      "build",
      "build",
      "draft",
      "draft",
      "operation",
      "draft",
      "review",
      "build",
      "review",
      "build",
    ],
  },
];

function readSamples(files, dataset) {
  const entry = files[dataset.file];
  if (!entry) throw new Error("ZIP 缺少 " + dataset.file);
  const rows = new TextDecoder("utf-8", { fatal: true })
    .decode(entry)
    .trim()
    .split(/\r?\n/)
    .map((line) => JSON.parse(line));
  if (rows.length !== dataset.labels.length) {
    throw new Error(dataset.file + " 的行数与整段路由标注不符");
  }
  const rowsById = new Map(rows.map((row) => [row?.id, row]));
  return dataset.labels.map((expectedRoute, index) => {
    const id = dataset.prefix + String(index + 1).padStart(2, "0");
    const row = rowsById.get(id);
    if (
      !row ||
      typeof row.input !== "string" ||
      !row.input.trim() ||
      !row.expected ||
      typeof row.expected !== "object" ||
      Array.isArray(row.expected)
    ) {
      throw new Error(dataset.file + " 缺少有效样本 " + id);
    }
    return { ...row, expectedRoute };
  });
}

function evaluate(sample) {
  const { draft, rows, warning } = analyzeGuide(sample.input);
  const whole = routeGuideFragment(sample.input);
  const fragments = rows.map(({ text, route, names, rule, warning }) => ({
    text,
    route,
    names,
    rule,
    ...(warning ? { warning } : {}),
  }));
  const { checks, unscored } = checkFields(sample, draft);
  const { sourceText: _sourceText, ...structuredDraft } = draft;
  return {
    id: sample.id,
    task: sample.task,
    sourceId: sample.source_id ?? null,
    sourceUrl: sample.source_url ?? null,
    input: sample.input,
    expected: sample.expected,
    expectedRoute: sample.expectedRoute,
    whole,
    fragments,
    checks,
    unscored,
    draft: structuredDraft,
    ...(warning ? { warning } : {}),
  };
}

function summarize(samples) {
  const checks = samples.flatMap(({ checks }) => checks);
  return {
    samples: samples.length,
    routesMatched: samples.filter(
      (sample) => sample.whole.label === sample.expectedRoute,
    ).length,
    fragments: samples.reduce(
      (count, sample) => count + sample.fragments.length,
      0,
    ),
    checksPassed: checks.filter(({ pass }) => pass).length,
    checksTotal: checks.length,
    samplesWithChecks: samples.filter((sample) => sample.checks.length > 0)
      .length,
    unscoredGroups: samples.reduce(
      (count, sample) => count + sample.unscored.length,
      0,
    ),
  };
}

async function main() {
  const [archivePath, outputDirectory, extra] = process.argv.slice(2);
  if (archivePath === "--help") {
    console.log(
      "npm run bench:guide -- <onmyoji-pvp-text-seed-v1.zip> <输出目录>",
    );
    return;
  }
  if (!archivePath || !outputDirectory || extra) {
    throw new Error(
      "用法：npm run bench:guide -- <onmyoji-pvp-text-seed-v1.zip> <输出目录>",
    );
  }
  const metadata = await stat(archivePath);
  if (!metadata.isFile() || metadata.size > 1_000_000) {
    throw new Error("请提供 1 MB 以内的本地种子 ZIP 文件");
  }
  const archive = await readFile(archivePath);
  const selected = new Set(datasets.map(({ file }) => file));
  const files = unzipSync(archive, {
    filter: ({ name, originalSize }) =>
      selected.has(name) && originalSize <= 100_000,
  });
  const groups = datasets.map((dataset) => {
    const samples = readSamples(files, dataset).map(evaluate);
    return { name: dataset.name, summary: summarize(samples), samples };
  });
  const report = {
    archive: basename(archivePath),
    sha256: createHash("sha256").update(archive).digest("hex"),
    summary: summarize(groups.flatMap(({ samples }) => samples)),
    groups,
  };

  const output = resolve(outputDirectory);
  await mkdir(output, { recursive: true });
  await Promise.all([
    writeFile(join(output, "index.html"), renderReport(report)),
    writeFile(
      join(output, "results.json"),
      JSON.stringify(report, null, 2) + "\n",
    ),
  ]);
  for (const { name, summary } of groups) {
    console.log(
      name,
      "整段路由",
      `${summary.routesMatched}/${summary.samples}`,
      "结构字段",
      `${summary.checksPassed}/${summary.checksTotal}`,
    );
  }
  console.log(join(output, "index.html"));
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
