const routeLabels = {
  build: "配装",
  draft: "翻牌",
  operation: "操作",
  review: "待复核",
};

const escape = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (character) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[character],
  );

const json = (value) => escape(JSON.stringify(value, null, 2));
const route = (value) => escape(routeLabels[value] ?? value);
const percentage = (score) =>
  new Intl.NumberFormat("zh-CN", {
    style: "percent",
    maximumFractionDigits: 1,
  }).format(score);

function stat(label, value) {
  return `<div class="stat"><strong>${value}</strong><span>${label}</span></div>`;
}

function sampleCard(sample) {
  const correct = sample.whole.label === sample.expectedRoute;
  const passed = sample.checks.filter(({ pass }) => pass).length;
  const misses = sample.checks.filter(({ pass }) => !pass);
  return `
    <article id="${escape(sample.id)}">
      <div class="card-heading">
        <h3>${escape(sample.id)} <span class="muted">${escape(sample.task)}</span></h3>
        <span class="pill ${correct ? "pass" : "miss"}">${correct ? "整段路由匹配" : "整段路由不匹配"}</span>
      </div>
      <p class="sample">${escape(sample.input)}</p>
      <p><strong>预期</strong> ${route(sample.expectedRoute)}　<strong>实际</strong> ${route(sample.whole.label)}（${percentage(sample.whole.score)}）</p>
      <details>
        <summary>Flow 实际分片（${sample.fragments.length}）</summary>
        <ul class="fragments">${sample.fragments.map((row) => `<li><strong>${route(row.route.label)}（${percentage(row.route.score)}）</strong>　${escape(row.text)}</li>`).join("")}</ul>
      </details>
      <p><strong>结构字段</strong> ${sample.checks.length ? `${passed}/${sample.checks.length} 项通过` : "本样本无可比较字段"}${sample.sourceId ? ` <span class="muted">· 来源 ${escape(sample.sourceId)}</span>` : ""}</p>
      ${misses.length ? `<ul class="miss-list">${misses.map((check) => `<li>${escape(check.label)}</li>`).join("")}</ul>` : ""}
      ${sample.unscored.length ? `<p class="muted">待查阅的标注组 <code>${escape(sample.unscored.join("、"))}</code></p>` : ""}
      <details>
        <summary>字段逐项比较</summary>
        ${
          sample.checks
            .map(
              (check) => `
          <div class="check">
            <strong class="${check.pass ? "pass" : "miss"}">${check.pass ? "通过" : "未通过"}</strong>　${escape(check.label)}
            <div class="comparison"><div><small>预期</small><pre>${json(check.expected)}</pre></div><div><small>实际</small><pre>${json(check.actual)}</pre></div></div>
          </div>`,
            )
            .join("") || "<p>请查看完整标注和草稿。</p>"
        }
      </details>
      <div class="comparison">
        <details><summary>完整预期标注</summary><pre>${json(sample.expected)}</pre></details>
        <details><summary>完整 Flow 草稿</summary><pre>${json(sample.draft)}</pre></details>
      </div>
    </article>`;
}

function groupSection(group, index) {
  const { name, summary, samples } = group;
  const misses = samples.filter(
    (sample) => sample.expectedRoute !== sample.whole.label,
  );
  return `
    <section id="group-${index}">
      <h2>${escape(name)}</h2>
      <div class="stats">
        ${stat("整段路由匹配", `${summary.routesMatched}/${summary.samples}`)}
        ${stat("结构字段通过", `${summary.checksPassed}/${summary.checksTotal}`)}
        ${stat("Flow 实际分片", summary.fragments)}
      </div>
      <p class="muted">路由未匹配　${misses.map((sample) => `<a href="#${escape(sample.id)}">${escape(sample.id)}</a>`).join(" · ") || "无"}</p>
      ${samples.map(sampleCard).join("")}
    </section>`;
}

export function renderReport(report) {
  const { summary, groups } = report;
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Flow 离线文字攻略基准</title>
  <style>
    :root{color-scheme:light;--ink:#172921;--muted:#496056;--line:#d9e4de;--paper:#f3f7f4;--panel:#fff;--accent:#136b49;--miss:#a13e2c}
    *,*::before,*::after{box-sizing:border-box}
    body{margin:0;background:var(--paper);color:var(--ink);font:16px/1.55 system-ui,sans-serif}
    main{max-width:940px;margin:auto;padding:clamp(16px,5vw,48px)}
    header{padding-block:10px 28px;border-bottom:1px solid var(--line)}
    h1{font-size:clamp(1.65rem,5.5vw,2.75rem);line-height:1.18;margin:.15em 0 .42em}
    h2{font-size:1.4rem;margin:0 0 .65em}
    h3{font-size:1rem;margin:0}
    p{margin:.65em 0}
    nav,.card-heading{display:flex;gap:.65rem;flex-wrap:wrap;align-items:center}
    nav{margin-top:1.15rem}
    a{color:var(--accent);text-underline-offset:3px}
    nav a{padding:6px 11px;border:1px solid var(--line);border-radius:6px;background:var(--panel)}
    section{margin-top:2rem}
    article,.methods{padding:clamp(12px,3vw,22px);margin:12px 0;border:1px solid var(--line);border-radius:9px;background:var(--panel);min-width:0}
    article:target{outline:2px solid var(--accent);outline-offset:2px}
    .stats,.comparison{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
    .comparison{grid-template-columns:repeat(2,minmax(0,1fr))}
    .stat{background:var(--panel);border:1px solid var(--line);border-radius:8px;padding:10px 12px}
    .stat strong,.stat span{display:block}
    .stat strong{font-size:clamp(1.2rem,5vw,1.75rem);line-height:1.2}
    .stat span,.muted,small{font-size:.84rem;color:var(--muted)}
    .card-heading{justify-content:space-between}
    .sample{font-size:1.04rem;font-weight:610}
    .pill{padding:2px 7px;border:1px solid currentColor;border-radius:5px;font-size:.79rem}
    .pass{color:var(--accent)}
    .miss,.miss-list{color:var(--miss)}
    details{border-top:1px solid var(--line);padding:7px 0}
    summary{cursor:pointer;font-size:.9rem;font-weight:650;padding-block:4px}
    .check{margin:6px 0;padding:8px 0;border-top:1px solid var(--line)}
    .fragments,.miss-list{padding-inline-start:1.25rem}
    pre,code{overflow-wrap:anywhere;white-space:pre-wrap}
    pre{padding:10px;background:var(--paper);border-radius:5px;margin:.3em 0;font-size:.78rem}
    @media (max-width:560px){.comparison{grid-template-columns:1fr}.stat{padding:9px 6px}.stat span{font-size:.72rem}}
  </style>
</head>
<body>
<main>
  <header>
    <h1>Flow 离线文字攻略基准</h1>
    <p>对照 Dot 种子包中 16 条参考改写、12 条合成样本的路由和结构字段。</p>
    <div class="stats">
      ${stat("整段路由匹配", `${summary.routesMatched}/${summary.samples}`)}
      ${stat("结构字段通过", `${summary.checksPassed}/${summary.checksTotal}`)}
      ${stat("Flow 实际分片", summary.fragments)}
    </div>
    <nav aria-label="报告导航">
      ${groups.map(({ name }, index) => `<a href="#group-${index}">${escape(name)}</a>`).join("")}
      <a href="#method">评分方法</a>
      <a href="./results.json">JSON 明细</a>
    </nav>
  </header>
  <section class="methods" id="method">
    <h2>评分方法</h2>
    <p><strong>路由</strong>　将原句完整送入本地路由器，复用 Dot 上次评估的整段标签以便比较。两组样本与当时的 28 条原句逐条相同。Flow 产品会先分片，本页逐条展示片段和置信分。原包按句标注，分片没有独立标签。</p>
    <p><strong>结构字段</strong>　读取 Flow 规则草稿里的式神绑定、御魂、二四六主属性、阈值、相对速度、同组翻牌手位和待确认状态等可比较字段。逐项比较，忽略大小写或同槽主属性选项顺序，阈值运算符与优先级须一致。条件文字、操作原句和完整条件关系供人工查看。保留原句不计为结构化提取，安全留空单独按对应断言计分。</p>
    <p><strong>范围</strong>　这是已见种子包上的诊断，两组单独统计。候选名使用 Flow 内置词表。全程本地运行，适合定位提取遗漏和错绑。</p>
    <p class="muted">样本包 <code>${escape(report.archive)}</code><br>SHA-256 <code>${escape(report.sha256)}</code></p>
  </section>
  ${groups.map(groupSection).join("")}
</main>
</body>
</html>
`;
}
