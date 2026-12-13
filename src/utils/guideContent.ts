import type {
  GuideField,
  GuideMode,
  GuideRules,
  TeamTemplateData,
} from "@/types/teamTemplate";
import type { GraphDocument, GraphNode } from "@/ts/schema";
import { toTextStyle } from "@/ts/nodeStyle";
import { guideMemberNames } from "./guideSummary";

// The card is made of editable rich text. Only the markup below is trusted.
import {
  guideEscape as escape,
  guideRanges,
  isCritLabel,
  guideMetric,
  guideName,
  memberSpeedLabels,
  guideSpeedHtml,
  guideStatsHtml,
  guideSuits,
} from "./guidePhrases";
const blue = (text: string) =>
  `<span style="color:#3954e6">${escape(text)}</span>`;
const purple = (text: string) =>
  `<span style="color:#9b14d5">${escape(text)}</span>`;
const yellow = (text: string) =>
  text ? `<span style="color:#fff584">${escape(text)}</span>` : "";
const clean = (value: string) =>
  value
    .replace(/\r\n?/g, "\n")
    .replace(/[^\P{Cc}\n]/gu, "")
    .trim();
// Keep a duration visible even when the name also contains an author suffix.
export const matrixTitle = (name: string) => {
  const duration = name.match(/\d+(?:\.\d+)?\s*s(?=$|[\s\p{P}\p{S}])/iu);
  const content = duration
    ? escape(name).replace(duration[0], blue(duration[0]))
    : escape(name);
  const units = Array.from(name).reduce(
    (sum, c) => sum + (/^[ -~]$/.test(c) ? 0.68 : 1),
    0,
  );
  return units <= 8.6
    ? content
    : `<span style="font-size:${Math.floor(860 / units)}%">${content}</span>`;
};

const statChoices = /^(（[^）]+）|[攻生防速X])(（[^）]+）|[攻生防命抗X])(.+)$/;
const buildStats = (value: string) => {
  const slots = value.match(statChoices);
  if (!slots || (!slots[1].includes("/") && !slots[2].includes("/")))
    return escape(value);
  return slots
    .slice(1)
    .map((choice, index) =>
      escape(`${2 + index * 2}位 ${choice.replace(/[（）]/g, "")}`),
    )
    .join("<br>");
};
// Keep both ends readable. Only the threshold gets the accent.
const highlightRange = (value: string) => {
  const range = value.match(/^(.+?) ([=≥≤]?[0-9.]+)(?:–([0-9.]+))?(%?)$/);
  if (!range) return escape(value);
  const [, label, min, max, unit] = range;
  return (
    '<span style="display:inline-block;white-space:nowrap">' +
    escape(label) +
    " " +
    blue(min + unit) +
    (max
      ? '<span style="font-size:86%;color:#555f76">–' + max + unit + "</span>"
      : "") +
    "</span>"
  );
};
const colorRange = (value: string) => {
  const index = value.indexOf(" ");
  if (index < 0) return escape(value);
  const limits = value
    .slice(index + 1)
    .replace(/^(\d+(?:\.\d+)?)–(.+%)$/, "$1%–$2");
  return escape(value.slice(0, index + 1)) + blue(limits);
};

export const createGuideContent = (
  data: TeamTemplateData,
  mode: GuideMode = "original",
  actionSlots: ReadonlySet<number> = new Set(),
  alias = guideName,
  originalNameStyle: "short" | "full" = "full",
  rules?: GuideRules,
) => {
  const notes: string[] = [];
  const buffs: string[] = [];
  const operations: string[] = [];
  const description = clean(data.teamDescription);
  for (const line of description.split("\n").map((part) => part.trim())) {
    if (!line) continue;
    const entry = line.match(/^(加成|buff|操作|备注)\s*[:：]\s*(.*)$/i);
    if (!entry) notes.push(line);
    else if (!entry[2]) continue;
    else if (entry[1] === "操作") operations.push(entry[2]);
    else if (entry[1] === "备注") notes.push(entry[2]);
    else buffs.push(entry[2]);
  }
  const buff = buffs.join(" · ");
  const name = clean(data.teamName).replaceAll("\n", " ");

  const members = data.members;
  const configured = members
    .slice(1)
    .filter((m) => m.occupied && m.main && m.fields && !m.yuhunDisabled);
  const originalNames = guideMemberNames(data, originalNameStyle);
  const summary = configured.flatMap((m) =>
    m.fields?.speed
      ? [
          '<span style="display:inline-block;white-space:nowrap">' +
            escape(originalNames[members.indexOf(m)]) +
            " " +
            blue(m.fields.speed.replace(/^速度 /, "")) +
            "</span>",
        ]
      : [],
  );
  const compact = mode !== "original";
  const speedLabels = compact
    ? memberSpeedLabels(data, alias, rules?.bounds === "full")
    : [];
  const speedLine = compact
    ? guideSpeedHtml(
        data,
        mode,
        rules?.highlight ?? "#3954e6",
        alias,
        rules?.bounds === "full",
      )
    : summary.join("　");
  const memberName = (member: TeamTemplateData["members"][number]) => {
    const name = member.main?.name || "";
    if (!compact) return escape(name);
    const matching = members.filter((x) => x.occupied && x.main?.name === name);
    return (
      escape(alias(name)) +
      (matching.length > 1 ? "①②③④⑤⑥"[matching.indexOf(member)] : "")
    );
  };
  const panels = configured.flatMap((m) => {
    const metric = compact
      ? guideMetric(m.fields?.metric || "")
      : m.fields?.metric;
    const highest = compact
      ? guideMetric(m.fields?.highestStat || "")
      : m.fields?.highestStat;
    if (!metric?.includes(" ≥") && !highest) return [];
    return [
      [
        memberName(m),
        metric?.includes(" ≥") && colorRange(metric),
        highest && purple(highest),
      ]
        .filter(Boolean)
        .join(" "),
    ];
  });
  const critLabels = new Map<number, string>();
  const limits = configured.flatMap((m) => {
    const raw = m.fields?.ranges || "";
    const slot = members.indexOf(m);
    const lines = (compact ? guideRanges(raw, mode, m.main, rules) : raw)
      .split("\n")
      .filter(Boolean)
      .filter((line) => {
        if (
          !compact ||
          !isCritLabel(line) ||
          !actionSlots.has(slot) ||
          critLabels.has(slot)
        )
          return true;
        critLabels.set(slot, line);
        return false;
      });
    if (m.fields?.bonus)
      lines.push(compact ? guideMetric(m.fields.bonus) : m.fields.bonus);
    if (!lines.length) return [];
    return [
      memberName(m) +
        "　" +
        lines.map(compact ? highlightRange : colorRange).join("　"),
    ];
  });
  const render = (field: GuideField, slot = 0, omitSets = false): string => {
    const m = members[slot];
    const f = m?.fields;
    switch (field) {
      case "summary":
        return "";
      case "title":
        return matrixTitle(name);
      case "section":
        return "阵容配置";
      case "buff":
        return buff ? blue(buff) : "";
      case "author":
      case "credit":
      case "buffIcons":
      case "fire":
      case "borrow":
        return "";
      case "skill":
        if (!m?.occupied) return "";
        return escape(compact ? speedLabels[slot] : f?.speed);
      case "action":
        if (!m?.occupied) return "";
        if (!slot) return "阴阳师技能";
        return (
          escape(
            (compact ? guideMetric(f?.metric || "") : f?.metric)?.split(
              " ",
            )[0] || "御魂配置",
          ) +
          (critLabels.has(slot) ? " · " + yellow(critLabels.get(slot)!) : "")
        );
      case "build": {
        if (!m?.occupied) return "";
        if (!slot) return escape(f?.skills).replaceAll("\n", "<br>");
        if (m.yuhunDisabled) return compact ? "配装关闭" : "无御魂";
        return [
          ...((omitSets
            ? ""
            : compact
              ? guideSuits(f?.sets || "", rules)
              : f?.sets
          )
            ?.split("\n")
            .map(yellow) || []),
          compact
            ? guideStatsHtml(
                f?.mainStats || "",
                members.length === 7 ? 132 : 146,
                18,
              )
            : buildStats(f?.mainStats || ""),
        ]
          .filter(Boolean)
          .join("<br>");
      }
      case "speed":
        return speedLine;
      case "config":
        return panels.join("　");
      case "limits":
        return limits.join("<br>");
      case "operation":
        return operations.map(escape).join("<br>");
      case "note":
        return notes.map(escape).join("<br>");
    }
  };
  return {
    render: (field: GuideField, slot?: number, omitSets = false) => {
      const content = render(field, slot, omitSets);
      return field === "build" && content && !content.includes("<br>")
        ? '<span style="line-height:2.2">' + content + "</span>"
        : content;
    },
  };
};

export const textHeight = (
  node: GraphNode,
  measure: HTMLDivElement | undefined,
) => {
  const text = node.properties.text;
  const html = text?.content || "";
  const { width, textStyle } = node.properties.style;
  if (measure) {
    Object.assign(measure.style, toTextStyle(node.properties.style), {
      width: `${width}px`,
    });
    // Only guide markup was just assembled from escaped data. Plain text from
    // a creator must never become executable markup while measuring.
    if (text?.rich) measure.innerHTML = html;
    else measure.textContent = html;
    const paragraph = measure.firstElementChild as HTMLElement | null;
    if (paragraph) paragraph.style.margin = "0";
    const height = measure.getBoundingClientRect().height;
    if (height) return Math.ceil(height);
  }
  // Graph-only callers such as jsdom do not have a browser layout engine.
  const size = textStyle?.fontSize || 18;
  const lineHeight = textStyle?.lineHeight || 1.1;
  const available = Math.max(1, (width - 16) / size);
  const lines = html.split(/<br>|\n/).reduce((count, line) => {
    const content = line
      .replace(/<[^>]+>/g, "")
      .replace(/&(?:amp|lt|gt);/g, "x");
    const length = Array.from(content).reduce(
      (sum, c) =>
        sum + (c.charCodeAt(0) > 127 ? 1 : /[A-Z0-9]/.test(c) ? 0.66 : 0.56),
      0,
    );
    return count + Math.max(1, Math.ceil(length / available));
  }, 0);
  return 16 + Math.ceil(lines * size * lineHeight);
};

export const createTextMeasure = () => {
  const measure =
    typeof document !== "undefined" && document.body
      ? document.createElement("div")
      : undefined;
  if (measure) {
    Object.assign(measure.style, {
      position: "fixed",
      visibility: "hidden",
      pointerEvents: "none",
      top: "0",
      left: "0",
      padding: "8px",
      boxSizing: "border-box",
      whiteSpace: "pre-wrap",
      overflowWrap: "break-word",
      wordBreak: "break-word",
    });
    document.body.append(measure);
  }
  return measure;
};

/** Measure fixed boxes only on import. Never resize the saved template or
 * author-drawn decorations. Matrix's flowing rows are handled separately. */
export const fitGuideText = (graph: GraphDocument) => {
  const measure = createTextMeasure();
  if (!measure) return [];
  const warnings: string[] = [];
  try {
    for (const node of graph.nodes) {
      const { templateBinding: b, meta, style, text } = node.properties;
      if (
        node.type !== "textNode" ||
        meta?.visible === false ||
        !text?.content ||
        !style.textStyle?.fontSize
      )
        continue;
      if (b?.kind === "guide") {
        if (
          b.decoration ||
          ![
            "speed",
            "summary",
            "action",
            "config",
            "limits",
            "build",
            "note",
            "skill",
            "title",
          ].includes(b.field)
        )
          continue;
      } else if (
        b?.kind !== "display" &&
        b?.kind !== "assetName" &&
        ((b?.kind !== "memberText" && b?.kind !== "text") || text.rich)
      )
        continue;
      const original = style.textStyle.fontSize;
      const min = Math.min(original, Math.max(12, Math.ceil(original * 0.57)));
      // A single extra pixel is enough to paint a scrollbar in the exported
      // image. Fit to the actual content box, including its padding.
      const fits = () =>
        textHeight(node, measure) <= style.height &&
        measure.scrollWidth <= measure.clientWidth;
      if (!measure.isConnected || fits() || measure.clientWidth === 0) continue;
      let lo = min,
        hi = Math.floor(original);
      while (lo < hi) {
        const mid = Math.ceil((lo + hi) / 2);
        style.textStyle.fontSize = mid;
        if (fits()) lo = mid;
        else hi = mid - 1;
      }
      style.textStyle.fontSize = lo;
      if (!fits())
        warnings.push("部分文字超出模板文本框，请在画布中检查字号或高度");
    }
  } finally {
    measure.remove();
  }
  return Array.from(new Set(warnings));
};

/** Preserve adaptive sections in imported v1 guide layouts. */
export const layoutMatrixCard = (graph: GraphDocument) => {
  const byId = new Map(graph.nodes.map((node) => [node.id, node]));
  const paper = byId.get("paper");
  const body = byId.get("body");
  const footer = byId.get("footer");
  if (!paper || !body || !footer || !byId.has("team-qr")) return;

  const measure = createTextMeasure();
  const growDown = (node: GraphNode, extra: number) => {
    node.y! += extra / 2;
    node.properties.style.height += extra;
  };
  const visibleGuideText = (node: GraphNode | undefined): node is GraphNode =>
    !!node &&
    node.type === "textNode" &&
    node.properties.templateBinding?.kind === "guide" &&
    !node.properties.templateBinding.decoration &&
    node.properties.meta?.visible !== false;
  // A seventh column cloned from a custom design has fresh IDs already.
  // Follow the binding for its build text and its own matching backing plate.
  const isBuild = (n: GraphNode) => {
    const b = n.properties.templateBinding;
    return (
      b?.kind === "guide" &&
      !b.variant &&
      !b.decoration &&
      b.field === "build" &&
      n.type === "textNode"
    );
  };
  const builds = graph.nodes.filter((n) => isBuild(n) && visibleGuideText(n));
  const panelIds = new Set(
    builds.map((n) => n.properties.meta?.groupId).filter(Boolean),
  );
  const extraBuild = Math.max(
    0,
    ...builds.map((b) => textHeight(b, measure) - b.properties.style.height),
  );
  if (extraBuild) {
    const prototypePlate = byId.get("plate-1");
    const plateY = prototypePlate?.y;
    const plateHeight = prototypePlate?.properties.style.height;
    for (const node of graph.nodes) {
      const backing =
        node.type === "vectorNode" &&
        node.properties.meta?.groupId &&
        panelIds.has(node.properties.meta.groupId) &&
        plateHeight &&
        node.y === plateY &&
        node.properties.style.height === plateHeight;
      if (isBuild(node) || /^plate-\d$/.test(node.id) || backing)
        growDown(node, extraBuild);
    }
  }

  // Keep labels aligned with the first line while a constraint row grows.
  let top = 485 + extraBuild;
  for (const name of [
    "buff",
    "speed",
    "config",
    "limits",
    "operation",
    "note",
  ]) {
    const node = byId.get(name);
    if (!visibleGuideText(node)) continue;
    const height = Math.max(44, textHeight(node, measure));
    node.properties.style.height = height;
    node.y = top + height / 2;
    for (const suffix of ["-bullet", "-label"]) {
      const label = byId.get(name + suffix);
      if (label) label.y = top + 22;
    }
    top += height - 7;
  }
  measure?.remove();
  const extra = Math.max(
    0,
    top + 28 - (footer.y! - footer.properties.style.height / 2),
  );
  if (!extra) return;
  growDown(paper, extra);
  growDown(body, extra);
  for (const node of graph.nodes) {
    if (/^(footer(?:-rule)?|qr-frame|team-qr|step-\d)$/.test(node.id))
      node.y! += extra;
  }
};
