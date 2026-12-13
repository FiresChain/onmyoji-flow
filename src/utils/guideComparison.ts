import type { GraphDocument, GraphNode } from "@/ts/schema";
import type {
  GuidePresentation,
  DisplayBinding,
  TeamTemplateData,
  TemplateMemberField,
} from "@/types/teamTemplate";
import { memberSource } from "./displayFields";
import { compactPanelRange } from "./guideBounds";
import { hiddenMemberField, isCritRange, visibleGuideData } from "./guideRules";
import { guideFocus } from "./guideFocus";
import {
  guideMemberField,
  guideAlias,
  guideRanges,
  isCritLabel,
  memberSpeedLabels,
} from "./guidePhrases";
import {
  DEFAULT_FOCUS,
  guideSoulDisplay,
  isPanelField,
} from "./guidePresentation";
import { guideSpeed, speedMembers } from "./guideSpeed";
import { guideMemberNames, guideSummary } from "./guideSummary";

interface TextPart {
  text: string;
  removed?: boolean;
}

interface SuitIcon {
  name: string;
  avatar: string;
}

interface ComparisonRow {
  key: string;
  label: string;
  original: string;
  displayed: string;
  changed: boolean;
  parts: TextPart[];
  reason?: string;
  location?: string;
  icons?: SuitIcon[];
}

interface RowOptions {
  removeLower?: boolean;
  removeUpper?: boolean;
  reason?: string;
  location?: string;
  icons?: SuitIcon[];
}

const fieldLabels = {
  sets: "御魂套装",
  mainStats: "主属性",
  metric: "面板指标",
  speed: "个人速度",
  ranges: "属性范围",
  bonus: "计算加成",
  highestStat: "最高属性",
  skills: "技能",
} satisfies Record<TemplateMemberField, string>;

function originalParts(value: string, options: RowOptions): TextPart[] {
  const range = /^(.*? )(\d+(?:\.\d+)?)([–—~-])(\d+(?:\.\d+)?)(%?)$/.exec(
    value,
  );
  if (!range || (!options.removeLower && !options.removeUpper))
    return [{ text: value }];

  const [, label, lower, separator, upper, unit] = range;
  const lowerRemoved = !!options.removeLower;
  const upperRemoved = !!options.removeUpper;
  return [
    { text: label },
    { text: lower, removed: lowerRemoved },
    { text: separator, removed: lowerRemoved || upperRemoved },
    { text: upper, removed: upperRemoved },
    { text: unit, removed: upperRemoved && lowerRemoved },
  ].filter((part) => part.text);
}

function comparisonRow(
  key: string,
  label: string,
  original: string,
  displayed: string,
  options: RowOptions = {},
): ComparisonRow {
  return {
    key,
    label,
    original,
    displayed,
    changed:
      original !== displayed || !!options.location || !!options.icons?.length,
    parts: originalParts(original, options),
    reason: options.reason,
    location: options.location,
    icons: options.icons,
  };
}

const nonemptyLines = (value = "") =>
  value.split(/\r?\n/).filter((line) => line.trim());

// A free layout can show the same source twice with independent wording.
// Read the output from the actual boxes so the comparison and copied text
// include the author's affixes and local overrides.
export function displayText(node: GraphNode) {
  const text = node.properties.text;
  if (!text || node.properties.meta?.visible === false) return "";
  if (!text.rich) return text.content;
  const temp = document.createElement("template");
  temp.innerHTML = text.content.replace(/<br\s*\/?>/gi, "\n");
  return temp.content.textContent ?? "";
}

export function guideComparison(
  data: TeamTemplateData,
  presentation: GuidePresentation,
  graph?: GraphDocument,
) {
  const mode = presentation.mode ?? "suggested";
  const names = presentation.names ?? "short";
  const suitStyle = presentation.suits ?? "both";
  const rules = mode === "original" ? undefined : presentation.rules;
  const fullBounds = rules?.bounds === "full";
  const visibleData = visibleGuideData(data, rules);
  const alias = guideAlias(data, names, rules);
  const originalNames = guideMemberNames(data, "full");
  const displayedNames = guideMemberNames(data, names, rules);
  const displayNodes = (graph?.nodes ?? []).flatMap((node) => {
    const b = node.properties.templateBinding;
    return b?.kind === "display" ? [{ b, node }] : [];
  });
  const speedBoxes = displayNodes.filter(({ b }) => b.field === "speedChain");
  const summaryBoxes = displayNodes.filter(({ b }) => b.field === "summary");
  const hasSpeedLine =
    speedBoxes.length > 0 ||
    !graph ||
    graph.nodes.some((node) => {
      const binding = node.properties.templateBinding;
      return (
        binding?.kind === "guide" &&
        binding.field === "speed" &&
        !binding.decoration &&
        node.properties.meta?.visible !== false
      );
    });
  const originalSpeed = data.members.flatMap((member, slot) =>
    slot &&
    member.occupied &&
    member.main &&
    !member.yuhunDisabled &&
    member.fields?.speed
      ? [`${displayedNames[slot]} ${member.fields.speed.replace(/^速度 /, "")}`]
      : [],
  );
  const speed = !hasSpeedLine
    ? { text: "", note: "", inferred: false }
    : mode === "original"
      ? { text: originalSpeed.join("；"), note: "", inferred: false }
      : guideSpeed(data, mode, alias, fullBounds);
  const exactSpeed = speed.inferred
    ? guideSpeed(data, "exact", alias, fullBounds)
    : null;
  const hideMemberSpeed = presentation.speed === "chain" && !!speed.text;
  const speedLabels =
    mode === "original" ? [] : memberSpeedLabels(data, alias, fullBounds);
  const speedBounds =
    mode === "original" ? [] : speedMembers(data, alias, fullBounds);
  const souls = graph ? guideSoulDisplay(graph, data, suitStyle) : undefined;
  const memberBindings = new Map<number, Set<TemplateMemberField>>();
  const visibleNames = new Set<number>();
  const mainOwners = new Map<string, number>();
  for (const node of graph?.nodes ?? []) {
    const binding = node.properties.templateBinding;
    if (binding?.kind === "asset" && binding.role === "main")
      mainOwners.set(node.id, binding.slot);
    if (binding?.kind === "display" && binding.slot !== undefined) {
      if (binding.field === "name") {
        visibleNames.add(binding.slot);
        continue;
      }
      if (binding.field === "summary" || binding.field === "speedChain")
        continue;
      const fields = memberBindings.get(binding.slot) ?? new Set();
      fields.add(binding.field === "crit" ? "ranges" : binding.field);
      memberBindings.set(binding.slot, fields);
      continue;
    }
    if (binding?.kind !== "memberText") continue;
    const fields = memberBindings.get(binding.slot) ?? new Set();
    fields.add(binding.field);
    memberBindings.set(binding.slot, fields);
  }
  for (const node of graph?.nodes ?? []) {
    const binding = node.properties.templateBinding;
    if (
      binding?.kind !== "assetName" ||
      node.properties.meta?.visible === false
    )
      continue;
    const slot = mainOwners.get(binding.ownerId);
    if (slot !== undefined) visibleNames.add(slot);
  }

  const focus =
    presentation.details === "focus"
      ? guideFocus(
          visibleData,
          mode,
          names,
          presentation.focus ?? DEFAULT_FOCUS,
          rules,
        )
      : null;
  const hasSummary =
    summaryBoxes.some(({ node }) => !!displayText(node)) ||
    !graph ||
    graph.nodes.some((node) => {
      const binding = node.properties.templateBinding;
      return (
        binding?.kind === "guide" &&
        binding.field === "summary" &&
        !binding.decoration &&
        node.properties.meta?.visible !== false
      );
    });
  const hasPanelBindings = [...memberBindings.values()].some((fields) =>
    [...fields].some(isPanelField),
  );
  const central =
    hasSummary &&
    (presentation.details === "team" ||
      (!!graph && !hasPanelBindings && !focus));
  const summary =
    central || (hasSummary && presentation.details === "both")
      ? {
          heading: "全队要点",
          lines: guideSummary(visibleData, mode, names, rules).lines,
        }
      : hasSummary && focus
        ? { heading: "重点", lines: focus.lines }
        : null;

  function panelLocation(
    slot: number,
    field: TemplateMemberField,
    raw: string,
  ) {
    if (!isPanelField(field)) return undefined;
    if (central) return "全队要点";
    if (!hasSummary || !focus?.lines.length) return undefined;
    const remaining = focus.remaining.members[slot]?.fields?.[field];
    const kept =
      field === "ranges"
        ? nonemptyLines(remaining).includes(raw)
        : remaining === raw;
    return kept ? undefined : "重点";
  }

  const members = data.members.flatMap((member, slot) => {
    if (!member.occupied) return [];
    const rows: ComparisonRow[] = [];
    const name = displayedNames[slot] || (slot ? `第${slot}位` : "阴阳师");
    const fullName = originalNames[slot] || name;
    const hasName = !graph || visibleNames.has(slot);
    rows.push(
      comparisonRow("name", "名称", fullName, hasName ? name : "", {
        reason: hasName ? undefined : "当前样板未显示名称",
      }),
    );
    if (member.yuhunDisabled) {
      const location = central ? "全队要点" : undefined;
      const visible =
        !graph || location || memberBindings.get(slot)?.has("metric");
      rows.push(
        comparisonRow(
          "disabled",
          "御魂配置",
          "配装关闭",
          visible ? "配装关闭" : "",
          { location, reason: visible ? undefined : "当前样板未绑定此项" },
        ),
      );
    } else {
      const fieldOrder = [
        "sets",
        "mainStats",
        "speed",
        "highestStat",
        "metric",
        "ranges",
        "bonus",
        "skills",
      ] as const;
      for (const field of fieldOrder) {
        const raw = member.fields?.[field] ?? "";
        const label = fieldLabels[field];
        const hasBinding = !graph || memberBindings.get(slot)?.has(field);
        const omitted = "当前样板未绑定此项";
        if (raw && field !== "ranges" && hiddenMemberField(rules, field)) {
          rows.push(
            comparisonRow(field, label, raw, "", { reason: "作者隐藏" }),
          );
          continue;
        }
        if (field === "speed") {
          const value = mode === "original" ? raw : (speedLabels[slot] ?? "");
          if (!raw && !value) continue;
          if (hideMemberSpeed) {
            if (raw)
              rows.push(
                comparisonRow(field, label, raw, "", {
                  reason: "不单列个人速度",
                  location: "仅配速栏",
                }),
              );
            continue;
          }
          if (!hasBinding) {
            if (raw)
              rows.push(
                comparisonRow(field, label, raw, "", { reason: omitted }),
              );
            continue;
          }
          const bounds = speedBounds.find((member) => member.slot === slot);
          const relative = bounds && bounds.boundBy !== null;
          const removeLower = bounds?.defaultLower;
          const removeUpper = bounds?.defaultUpper;
          const reason = relative
            ? "按码中的速度最高关系显示"
            : removeLower || removeUpper
              ? "省略默认值"
              : undefined;
          rows.push(
            comparisonRow(field, label, raw, value, {
              removeLower,
              removeUpper,
              reason,
            }),
          );
          continue;
        }
        if (field === "ranges") {
          for (const [index, line] of nonemptyLines(raw).entries()) {
            const value = guideRanges(line, mode, member.main, rules);
            const location = value
              ? panelLocation(slot, field, line)
              : undefined;
            const rangeLabel = line.split(" ", 1)[0] || label;
            const key = field + index;
            if (hiddenMemberField(rules, field, line)) {
              rows.push(
                comparisonRow(key, rangeLabel, line, "", {
                  reason: "作者隐藏",
                }),
              );
              continue;
            }
            if (!hasBinding && !location) {
              rows.push(
                comparisonRow(key, rangeLabel, line, "", { reason: omitted }),
              );
              continue;
            }
            const panelLine = guideMemberField(
              "metric",
              line,
              mode,
              member.main,
            );
            const compact =
              mode === "original" || fullBounds
                ? panelLine
                : compactPanelRange(panelLine, member.main);
            const defaultBound = compact !== panelLine;
            const crit = mode === "suggested" && isCritLabel(value);
            rows.push(
              comparisonRow(key, rangeLabel, line, value, {
                removeLower:
                  defaultBound && (!compact || compact.includes(" ≤")),
                removeUpper:
                  crit ||
                  (defaultBound && (!compact || compact.includes(" ≥"))),
                reason: crit
                  ? "攻略建议，只显示暴击下限"
                  : defaultBound
                    ? "省略默认值"
                    : undefined,
                location,
              }),
            );
          }
          continue;
        }
        if (field === "sets") {
          const sets = raw ? raw.split("\n") : [];
          const icons = member.yuhun.flatMap((asset, index) => {
            const visible =
              souls?.showIcon(slot, index) ??
              (suitStyle !== "text" &&
                index < 2 &&
                (raw
                  ? asset.name === sets[index]
                  : asset.assetId !== "yuhun:300000"));
            if (!visible || !asset.avatar || !asset.name) return [];
            if (
              graph &&
              !graph.nodes.some((node) => {
                const b = node.properties.templateBinding;
                return (
                  b?.kind === "asset" &&
                  b.role === "yuhun" &&
                  b.slot === slot &&
                  b.index === index &&
                  node.properties.meta?.visible !== false
                );
              })
            )
              return [];
            return [{ name: asset.name, avatar: asset.avatar }];
          });
          const iconsOnly =
            souls?.iconsOnly.has(slot) ??
            (suitStyle === "icons" &&
              !!sets.length &&
              sets.length === icons.length);
          if (raw || icons.length) {
            const value =
              mode === "original"
                ? raw
                : guideMemberField(field, raw, mode, member.main, rules);
            const iconDisplay =
              iconsOnly || (!hasBinding && icons.length > 0) || !value;
            const displayed = iconDisplay
              ? "以图标显示"
              : hasBinding
                ? value
                : "";
            rows.push(
              comparisonRow(field, label, raw, displayed, {
                icons,
                reason: !hasBinding && !iconsOnly ? omitted : undefined,
              }),
            );
          }
          continue;
        }
        if (!raw) continue;
        const value =
          mode === "original"
            ? raw
            : guideMemberField(field, raw, mode, member.main, rules);
        const location = value ? panelLocation(slot, field, raw) : undefined;
        rows.push(
          comparisonRow(
            field,
            label,
            raw,
            hasBinding || location ? value : "",
            {
              location,
              reason: !hasBinding && !location ? omitted : undefined,
            },
          ),
        );
      }
    }
    const boxes = displayNodes.filter(({ b }) => b.slot === slot);
    const actual = (b: DisplayBinding) =>
      boxes.filter((x) => x.b.field === b.field);
    const compared = new Set<string>();
    const output = !boxes.length
      ? rows
      : rows.flatMap((row) => {
          const field =
            row.key === "disabled"
              ? "metric"
              : row.key.startsWith("ranges")
                ? isCritRange(row.original)
                  ? "crit"
                  : "ranges"
                : row.key;
          const first = boxes.find((x) => x.b.field === field);
          if (!first) {
            if (
              row.key.startsWith("ranges") &&
              !row.location &&
              !row.reason?.includes("隐藏") &&
              !graph?.nodes.some((n) => {
                const b = n.properties.templateBinding;
                return (
                  b?.kind === "memberText" &&
                  b.field === "ranges" &&
                  b.slot === slot
                );
              })
            )
              return [
                comparisonRow(row.key, row.label, row.original, "", {
                  reason: "当前样板未绑定此项",
                }),
              ];
            return [row];
          }
          const shown = actual(first.b).filter(
            ({ node }) => node.properties.meta?.visible !== false,
          );
          if (!shown.length || row.location || row.reason === "作者隐藏")
            return [row];
          if (compared.has(field)) return [];
          compared.add(field);
          return shown.map(({ b, node }, i) => {
            const value = displayText(node);
            const original =
              field === "name" ? fullName : memberSource(data, b);
            const label =
              (field === "ranges" ? "属性范围" : row.label) +
              (shown.length > 1 ? " " + (i + 1) : "");
            return comparisonRow(node.id, label, original, value, {
              icons: row.icons,
            });
          });
        });
    for (const { b, node } of boxes) {
      if (
        !b.emptyText ||
        memberSource(data, b) ||
        !displayText(node) ||
        displayText(node) !== b.emptyText
      )
        continue;
      const label =
        b.field === "crit"
          ? "暴击要求"
          : b.field === "name"
            ? "名称"
            : b.field in fieldLabels
              ? fieldLabels[b.field as TemplateMemberField]
              : "模板文字";
      output.push(
        comparisonRow(node.id, label, "", b.emptyText, {
          reason: "模板缺值文案",
        }),
      );
    }
    return [{ slot, name, avatar: member.main?.avatar, rows: output }];
  });

  if (speedBoxes.length || summaryBoxes.length) {
    const speedText = speedBoxes
      .map(({ node }) => displayText(node))
      .filter(Boolean)
      .join("\n");
    const lines = summaryBoxes.flatMap(({ node }) =>
      nonemptyLines(displayText(node)).map((body) => ({ names: "", body })),
    );
    return {
      members,
      speed: speedBoxes.length
        ? { text: speedText, note: "", inferred: false, formatted: true }
        : speed,
      exactSpeed: speedBoxes.length
        ? speedBoxes.some(({ b }) => (b.format ?? mode) === "suggested") &&
          mode !== "original"
          ? exactSpeed
          : null
        : exactSpeed,
      summary: summaryBoxes.length
        ? lines.length
          ? {
              heading: summaryBoxes.some(({ b }) => b.prefix?.trim())
                ? ""
                : "全队要点",
              lines,
            }
          : null
        : summary,
    };
  }
  return { members, speed, exactSpeed, summary };
}
