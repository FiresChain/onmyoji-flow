import type { GraphDocument, GraphNode, NodeStyle } from "@/ts/schema";
import type {
  GuidePresentation,
  TeamTemplateData,
  TemplateBinding,
} from "@/types/teamTemplate";
import type { TrialFieldEntry, TrialFieldPatch } from "@/types/templateTrial";
import { displayText, guideComparison } from "./guideComparison";
import { isCritRange } from "./guideRules";
import { guideMemberNames, guideSummary } from "./guideSummary";
import { isPanelField } from "./guidePresentation";
import { memberSource } from "./displayFields";
import { teamFieldForBinding } from "./templateFieldAuthoring";
import {
  templateFields,
  isDisplayBindingValid,
  validOptionalText,
} from "./templateFields";

export interface TrialEntry extends TrialFieldEntry {
  sourceId: string;
  previewId: string;
  relatedId?: string;
}

const guideLabels = {
  title: "阵容名称",
  note: "备注",
  summary: "全队要点",
  section: "副标题",
  credit: "思路来源",
  author: "作者",
  speed: "配速链",
  config: "配置",
  limits: "属性要求",
  operation: "操作",
  action: "行动方式",
  borrow: "借用",
  fire: "契灵",
  build: "配装",
  skill: "技能",
  buff: "加成",
  buffIcons: "加成图标",
};
function identify(binding: TemplateBinding, nodes: Map<string, GraphNode>) {
  if (binding.kind === "assetName") {
    const owner = nodes.get(binding.ownerId)?.properties.templateBinding;
    return owner?.kind === "asset"
      ? {
          slot: owner.slot,
          field: owner.role === "main" ? "name" : owner.role + "Name",
          label:
            owner.role === "main"
              ? "名称"
              : owner.role === "skill"
                ? "技能名称"
                : "御魂名称",
        }
      : null;
  }
  if (binding.kind === "guide" && binding.decoration) return null;
  const match = teamFieldForBinding(binding);
  if (match)
    return {
      slot: match.slot,
      field: match.field.id,
      label: match.field.label,
    };
  if (binding.kind === "asset")
    return {
      slot: binding.slot,
      field: binding.role + "-" + binding.index,
      label:
        (binding.role === "skill" ? "技能图标 " : "御魂图标 ") +
        (binding.index + 1),
    };
  if (binding.kind === "guide")
    return {
      slot: binding.slot ?? null,
      field: binding.field,
      label: guideLabels[binding.field],
    };
  return null;
}

function sourceValue(
  data: TeamTemplateData,
  binding: TemplateBinding,
  slot: number | null,
  field: string,
) {
  if (field === "teamQr") return data.teamQr ? "原阵容二维码" : "";
  if (field === "teamName") return data.teamName;
  if (field === "teamDescription") return data.teamDescription;
  if (field === "summary") return guideSummary(data, "original", "full").text;
  if (field === "speedChain") {
    const names = guideMemberNames(data, "full");
    return data.members
      .flatMap((m, i) =>
        i && m.occupied && m.fields?.speed && !m.yuhunDisabled
          ? [
              names[i] +
                " " +
                m.fields.speed +
                (m.fields.highestStat === "速度最高" ? " · 速度最高" : ""),
            ]
          : [],
      )
      .join("\n");
  }
  if (slot === null) return "";
  const m = data.members[slot];
  if (!m?.occupied) return "";
  if (binding.kind === "asset")
    return (
      (binding.role === "main" ? m.main : m[binding.role]?.[binding.index])
        ?.name ?? ""
    );
  if (binding.kind === "memberText") return m.fields?.[binding.field] ?? "";
  if (binding.kind === "display") return memberSource(data, binding);
  if (field === "name") return m.main?.name ?? "";
  return "";
}

function invisibleReason(
  field: string,
  slot: number | null,
  data: TeamTemplateData,
  p: GuidePresentation,
  raw: string,
) {
  const m = slot === null ? undefined : data.members[slot];
  if (slot !== null && !m?.occupied) return "当前槽位为空";
  const fieldKey =
    field === "teamQr" ? "qr" : field === "teamDescription" ? "note" : field;
  if (p.mode !== "original" && p.rules?.hidden?.some((k) => k === fieldKey))
    return "模板已隐藏";
  if (field === "teamQr") return "本地样例不含二维码";
  if (m?.yuhunDisabled && slot && field !== "name" && field !== "main")
    return "配装关闭";
  if (!raw) return "码中未填写";
  if (field === "sets" && p.suits === "icons") return "仅显示图标";
  if (field.startsWith("yuhun-") && p.suits === "text") return "仅显示套装文字";
  if (field === "speed" && p.speed === "chain") return "已合入配速链";
  if (field === "summary" && p.details === "member") return "按成员显示";
  if (isPanelField(field) && p.details === "team") return "已合入全队要点";
  if (isPanelField(field) && p.details === "focus")
    return "已归入重点或省略默认值";
  return "当前样式已省略";
}

// All row IDs are based on draft IDs, never on the generated preview UUIDs.
// The same member prototype can occur in five or six different positions.
export function trialEntries(
  draft: GraphDocument,
  drawn: GraphDocument,
  data: TeamTemplateData,
  origins: ReadonlyMap<string, string>,
  preferences: GuidePresentation,
): TrialEntry[] {
  const source = new Map(draft.nodes.map((n) => [n.id, n]));
  const nodes = new Map(drawn.nodes.map((n) => [n.id, n]));
  const counts = new Map<string, number>();
  const entries: TrialEntry[] = [];
  const safe = (value: string) =>
    data.teamCode ? value.replaceAll(data.teamCode, "") : value;
  for (const node of drawn.nodes) {
    const binding = node.properties.templateBinding;
    const sourceId = origins.get(node.id);
    const owner = sourceId && source.get(sourceId);
    if (!binding || !owner || !sourceId) continue;
    const target = identify(binding, nodes);
    if (!target) continue;
    const { slot, field, label } = target;
    if (slot !== null && slot >= data.members.length) continue;
    const original = sourceValue(data, binding, slot, field);
    const visible = node.properties.meta?.visible !== false;
    const value = !visible
      ? ""
      : binding.kind === "teamQr"
        ? "已生成二维码"
        : binding.kind === "asset"
          ? (node.properties.selectedAsset?.name ?? "")
          : displayText(node);
    const editable =
      owner.type === "textNode" &&
      ["display", "text", "memberText", "guide", "assetName"].includes(
        binding.kind,
      );
    const icon =
      slot !== null && binding.kind === "asset"
        ? (binding.role === "main"
            ? data.members[slot]?.main
            : data.members[slot]?.[binding.role]?.[binding.index]
          )?.avatar
        : undefined;
    const id = JSON.stringify([sourceId, slot, field]);
    counts.set(sourceId, (counts.get(sourceId) ?? 0) + 1);
    entries.push({
      id,
      sourceId,
      previewId: node.id,
      slot,
      field,
      label,
      original: safe(original),
      value: safe(value),
      visible,
      editable,
      icon,
      linked: 1,
      reason: visible
        ? undefined
        : invisibleReason(field, slot, data, preferences, original),
    });
  }
  for (const entry of entries) entry.linked = counts.get(entry.sourceId) ?? 1;
  // A threshold can be present in the team summary without having its own
  // text box. Keep a path back to the box that renders the real requirement.
  const chain = entries.find((e) => e.field === "speedChain" && e.visible);
  const summary = entries.find((e) => e.field === "summary" && e.visible);
  const compare = guideComparison(data, preferences, drawn);
  for (const member of compare.members) {
    const slot = member.slot;
    if (!slot || data.members[slot]?.yuhunDisabled) continue;
    const fields = templateFields(slot);
    for (const field of [
      "speed",
      "metric",
      "highestStat",
      "ranges",
      "crit",
      "bonus",
    ]) {
      const linked = entries.filter(
        (e) => e.slot === slot && e.field === field,
      );
      if (linked.some((e) => e.visible)) continue;
      if (
        field === "crit" &&
        drawn.nodes.some((n) => {
          const b = n.properties.templateBinding;
          return (
            b?.kind === "memberText" &&
            b.field === "ranges" &&
            b.slot === slot &&
            n.properties.meta?.visible !== false
          );
        })
      )
        continue;
      const rows = member.rows.filter((row) =>
        row.key.startsWith("ranges")
          ? field === (isCritRange(row.original) ? "crit" : "ranges")
          : row.key === field,
      );
      if (!rows.length) continue;
      const original = rows.map((r) => r.original).join("\n");
      const aggregated = rows.some(
        (row) => row.location === "重点" || row.location === "全队要点",
      );
      const related =
        field === "speed" &&
        chain &&
        data.members[slot]?.speedTargetEnabled !== false
          ? chain
          : aggregated
            ? summary
            : undefined;
      if (linked.length) {
        if (related) for (const entry of linked) entry.relatedId = related.id;
        continue;
      }
      const reason = related
        ? "见" + related.label
        : rows.some((r) => r.reason === "作者隐藏")
          ? "模板已隐藏"
          : "没有独立文本框";
      const display =
        related === chain && chain
          ? original
          : rows
              .filter((r) => r.location)
              .map((r) => r.displayed)
              .filter(Boolean)
              .join("\n");
      const label = fields.find((f) => f.id === field)!.label;
      entries.push({
        id: "constraint:" + slot + ":" + field,
        sourceId: "",
        previewId: "",
        relatedId: related?.id,
        slot,
        field,
        label,
        original: safe(original),
        value: display ? safe(display) : "",
        visible: !!related && !!display,
        editable: false,
        reason,
        linked: 0,
      });
    }
  }
  return entries;
}

type TextStyle = NonNullable<NodeStyle["textStyle"]>;
export interface TrialSnapshot {
  binding: TemplateBinding | undefined;
  style: TextStyle | undefined;
}
export const readTrialNode = (node: GraphNode): TrialSnapshot => ({
  binding: node.properties.templateBinding && {
    ...node.properties.templateBinding,
  },
  style: node.properties.style.textStyle && {
    ...node.properties.style.textStyle,
  },
});
export function restoreTrialNode(node: GraphNode, snapshot: TrialSnapshot) {
  node.properties.templateBinding = snapshot.binding && { ...snapshot.binding };
  node.properties.style.textStyle = snapshot.style && { ...snapshot.style };
}
export function patchTrialNode(node: GraphNode, patch: TrialFieldPatch) {
  if (node.type !== "textNode") return;
  const { binding, ...style } = patch;
  const current = node.properties.templateBinding;
  // In trial mode the source is locked. Only change how that source is shown.
  if (binding) {
    if (
      binding.kind === "display" &&
      current?.kind === "display" &&
      binding.slot === current.slot &&
      binding.field === current.field &&
      isDisplayBindingValid(binding)
    )
      node.properties.templateBinding = { ...binding };
    else if (
      binding.kind === "text" &&
      current?.kind === "text" &&
      binding.field === current.field &&
      validOptionalText(binding.emptyText)
    )
      node.properties.templateBinding = { ...binding };
  }
  if (Object.keys(style).length)
    node.properties.style.textStyle = {
      ...node.properties.style.textStyle,
      ...style,
    };
}

// Avoid crossing from the onmyoji into the shikigami or into a second
// presentation of the same data. Only unambiguous peers can be synchronized.
export function trialPeers(
  all: TrialEntry[],
  active: TrialEntry,
  draft: GraphDocument,
) {
  if (!active.slot || active.linked > 1 || !active.editable) return [];
  const candidates = all.filter(
    (e) => e.slot && e.editable && e.field === active.field,
  );
  const byId = new Map(draft.nodes.map((n) => [n.id, n]));
  const binding = byId.get(active.sourceId)?.properties.templateBinding;
  if (binding?.kind !== "display" && binding?.kind !== "memberText") return [];
  const sameKind = candidates.filter(
    (e) =>
      byId.get(e.sourceId)?.properties.templateBinding?.kind === binding.kind,
  );
  if (sameKind.filter((e) => e.slot === active.slot).length !== 1) return [];
  return sameKind.flatMap((entry) => {
    if (
      entry.sourceId === active.sourceId ||
      entry.linked > 1 ||
      sameKind.some(
        (other) => other.id !== entry.id && entry.slot === other.slot,
      )
    )
      return [];
    const target = byId.get(entry.sourceId);
    return target ? [target] : [];
  });
}
export function syncTrialNode(from: GraphNode, to: GraphNode) {
  const source = from.properties.templateBinding;
  const dest = to.properties.templateBinding;
  if (
    source?.kind === "display" &&
    dest?.kind === "display" &&
    source.field === dest.field
  )
    to.properties.templateBinding = { ...source, slot: dest.slot };
  const style = from.properties.style.textStyle ?? {};
  const copy = { ...to.properties.style.textStyle };
  for (const key of [
    "fontSize",
    "color",
    "align",
    "fontWeight",
    "verticalAlign",
  ] as const) {
    if (style[key] !== undefined) Object.assign(copy, { [key]: style[key] });
  }
  to.properties.style.textStyle = copy;
}
