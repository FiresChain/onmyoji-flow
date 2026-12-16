import { isDisplayBindingValid, validOptionalText } from "./templateFields";
import {
  createDisplayProjection,
  displayMarkup,
  displayFallback,
} from "./displayFields";
import { guideFocus } from "./guideFocus";
import {
  guideSummary,
  guideMemberNames,
  guideSummaryHtml,
} from "./guideSummary";
import {
  guideCapabilities,
  guideSoulDisplay,
  isPanelField,
  resolvePresentation,
  validatePresentation,
} from "./guidePresentation";
import { layoutBrief, isBrief } from "./briefLayout";
import { visibleGuideData } from "./guideRules";
import {
  guideAlias,
  guideMemberField,
  memberSpeedLabels,
} from "./guidePhrases";
import type { GraphDocument, GraphNode } from "@/ts/schema";
import { validateRootDocumentV1 } from "@/ts/schema";
import { normalizeNodeStyle } from "@/ts/nodeStyle";
import { getDynamicGroupChildIds } from "@/utils/graphSchema";
import {
  createGuideContent,
  layoutMatrixCard,
  fitGuideText,
} from "@/utils/guideContent";
import { createQilingContent } from "@/utils/qilingContent";
import { GUIDE_FIELDS, TEMPLATE_MEMBER_FIELDS } from "@/types/teamTemplate";
import type {
  GuideMode,
  GuidePresentation,
  TeamTemplate,
  TeamTemplateBundle,
  TeamTemplateData,
  TemplateBinding,
  TemplateElementScope,
  TemplateMemberLayout,
  TemplateRepeatRule,
} from "@/types/teamTemplate";

export const cloneTemplateValue = <T>(value: T): T =>
  JSON.parse(JSON.stringify(value));
export const createTemplateId = () => `template-${crypto.randomUUID()}`;
const binding = (node?: GraphNode) => node?.properties.templateBinding;
const assetKey = (b: Extract<TemplateBinding, { kind: "asset" }>) =>
  `${b.slot}:${b.role}:${b.index}`;
const finite = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value);
const slotValid = (value: unknown) =>
  Number.isInteger(value) && Number(value) >= 0 && Number(value) <= 6;
// An empty string makes the editor render its default text on this node.
const blankMemberText = "\u200b";
const fail = (message: string): never => {
  throw new Error(message);
};
export const describeTemplateNode = (node: GraphNode) =>
  `「${node.properties.selectedAsset?.name || node.properties.meta?.name || node.type}」（${node.id}）`;
const validAssetBinding = (
  node: GraphNode,
  b: TemplateBinding | undefined,
): b is Extract<TemplateBinding, { kind: "asset" }> => {
  if (
    b?.kind !== "asset" ||
    node.type !== "assetSelector" ||
    !slotValid(b.slot) ||
    !Number.isInteger(b.index) ||
    b.index < 0 ||
    b.index > 99
  )
    return false;
  const library = node.properties.assetLibrary;
  return b.role === "main"
    ? b.index === 0 && library === (b.slot === 0 ? "onmyoji" : "shikigami")
    : b.role === "skill"
      ? b.slot === 0 && library === "onmyojiSkill"
      : b.role === "yuhun" && b.slot > 0 && library === "yuhun";
};

export const validTemplateElementScope = (
  scope: TemplateElementScope | undefined,
): boolean => {
  if (!scope) return true;
  if (scope.kind === "canvas" || scope.kind === "team") return true;
  if (scope.kind === "member") return slotValid(scope.slot);
  if (
    scope.kind !== "resource" ||
    !slotValid(scope.slot) ||
    !Number.isInteger(scope.index) ||
    scope.index < 0 ||
    scope.index > 99
  )
    return false;
  return scope.role === "main"
    ? scope.index === 0
    : scope.role === "skill"
      ? scope.slot === 0
      : scope.role === "yuhun" && scope.slot > 0;
};

const scopeFromBinding = (
  nodes: Map<string, GraphNode>,
  node?: GraphNode,
): TemplateElementScope | undefined => {
  const b = binding(node);
  if (b?.kind === "asset")
    return {
      kind: "resource",
      slot: b.slot,
      role: b.role,
      index: b.index,
    };
  if (b?.kind === "assetName")
    return scopeFromBinding(nodes, nodes.get(b.ownerId));
  if (b?.kind === "member" || b?.kind === "memberText")
    return { kind: "member", slot: b.slot };
  if (b?.kind === "display")
    return b.slot === undefined
      ? { kind: "team" }
      : { kind: "member", slot: b.slot };
  if (b?.kind === "guide" && b.slot != null)
    return { kind: "member", slot: b.slot };
  if (b?.kind === "team" || b?.kind === "teamQr" || b?.kind === "guide")
    return { kind: "team" };
  return undefined;
};

/**
 * A scope says what an element follows; it is independent from whether the
 * element's own content is fixed or populated from a team-code field.
 */
export const inferTemplateElementScopes = (
  input: GraphDocument,
): GraphDocument => {
  const graph = cloneTemplateValue(input);
  const nodes = new Map(graph.nodes.map((node) => [node.id, node]));
  for (const node of graph.nodes) {
    if (node.properties.templateScope) continue;
    const direct = scopeFromBinding(nodes, node);
    if (direct) {
      node.properties.templateScope = direct;
      continue;
    }
    const container = graph.nodes.find(
      (candidate) =>
        candidate.type === "dynamic-group" &&
        (candidate.id === node.properties.meta?.groupId ||
          getDynamicGroupChildIds(candidate).includes(node.id)),
    );
    node.properties.templateScope = scopeFromBinding(nodes, container) || {
      kind: "canvas",
    };
  }
  return graph;
};

const isScopeVisible = (
  scope: TemplateElementScope | undefined,
  data: TeamTemplateData,
) => {
  if (!scope || scope.kind === "canvas" || scope.kind === "team") return true;
  const member = data.members[scope.slot];
  if (scope.kind === "member") return !!member?.occupied;
  const asset =
    scope.role === "main" ? member?.main : member?.[scope.role]?.[scope.index];
  return !!member?.occupied && !!asset;
};

export const graphAsRoot = (graph: GraphDocument, name = "阵容模板") => ({
  schemaVersion: "1.0.0",
  fileList: [
    {
      id: "template-preview",
      name,
      label: name,
      type: "FLOW",
      visible: true,
      graphRawData: graph,
      transform: { SCALE_X: 1, SCALE_Y: 1, TRANSLATE_X: 0, TRANSLATE_Y: 0 },
    },
  ],
  activeFile: name,
  activeFileId: "template-preview",
});

export const validateTemplateGraph = (
  graph: GraphDocument,
  options: { requiredMainSlots?: number[] } = {},
) => {
  const result = validateRootDocumentV1(graphAsRoot(graph));
  if (!result.valid) fail("模板图数据无效，请检查节点、连线和样式");
  const nodes = new Map(graph.nodes.map((node) => [node.id, node]));
  if (nodes.size !== graph.nodes.length) fail("模板存在重复节点 ID");
  const edgeIds = new Set<string>();
  for (const edge of graph.edges) {
    if (
      !nodes.has(edge.sourceNodeId) ||
      !nodes.has(edge.targetNodeId) ||
      edgeIds.has(edge.id)
    )
      fail("模板存在失效的连线引用或重复连线 ID");
    edgeIds.add(edge.id);
  }
  const keys = new Set<string>();
  for (const node of graph.nodes) {
    if (!finite(node.x) || !finite(node.y)) fail("模板节点坐标无效");
    const p = node.properties;
    if (
      !finite(p.style?.width) ||
      !finite(p.style?.height) ||
      p.style.width <= 0 ||
      p.style.height <= 0
    )
      fail("模板节点尺寸无效");
    if (!validTemplateElementScope(p.templateScope))
      fail(`节点${describeTemplateNode(node)}的归属范围无效`);
    const refs = [
      p.meta?.groupId,
      p.meta?.assetNameOwnerId,
      p.assetName?.labelNodeId,
      ...getDynamicGroupChildIds(node),
    ].filter(Boolean);
    if (refs.some((id) => !nodes.has(id!)))
      fail("模板存在失效的分组或名称标签引用");
    const b = binding(node);
    if (!b || b.kind === "fixed" || b.kind === "hidden") continue;
    if (b.kind === "asset") {
      if (
        node.type !== "assetSelector" ||
        !slotValid(b.slot) ||
        !Number.isInteger(b.index) ||
        b.index < 0 ||
        b.index > 99
      )
        fail(
          `节点${describeTemplateNode(node)}的资源槽位绑定无效。请在保存窗口选择阴阳师、式神 1–6 的对应槽位，或设为固定内容`,
        );
      const expected =
        b.role === "main"
          ? b.slot === 0
            ? "onmyoji"
            : "shikigami"
          : b.role === "skill"
            ? "onmyojiSkill"
            : b.role === "yuhun"
              ? "yuhun"
              : "";
      if (
        !expected ||
        p.assetLibrary !== expected ||
        (b.role === "main" && b.index !== 0) ||
        (b.role === "skill" && b.slot !== 0) ||
        (b.role === "yuhun" && b.slot === 0)
      )
        fail(
          `节点${describeTemplateNode(node)}的绑定角色与资源类型不匹配，请重新选择动态字段`,
        );
      const key = assetKey(b);
      if (keys.has(key))
        fail(
          `节点${describeTemplateNode(node)}重复资源绑定：${key}，请选择其他槽位或设为固定内容`,
        );
      keys.add(key);
    } else if (b.kind === "teamQr") {
      if (node.type !== "imageNode") fail("阵容二维码必须绑定图片节点");
    } else if (b.kind === "guide") {
      const isQiling = b.variant === "qiling";
      const member = (
        isQiling
          ? ["action", "build", "config", "limits"]
          : ["skill", "action", "build", "borrow"]
      ).includes(b.field);
      if (
        b.variant !== undefined &&
        (!isQiling ||
          (!member && !["title", "section", "speed", "note"].includes(b.field)))
      )
        fail("攻略卡片版式无效");
      const type =
        b.field === "fire"
          ? "assetSelector"
          : b.field === "buffIcons"
            ? "vectorNode"
            : "textNode";
      const validNode =
        b.decoration === true
          ? ["textNode", "vectorNode"].includes(node.type) &&
            (isQiling
              ? ["section", "note", "speed", "action", "build"]
              : ["buff", "speed", "config", "operation", "note"]
            ).includes(b.field)
          : b.decoration === undefined && node.type === type;
      if (
        !validNode ||
        !GUIDE_FIELDS.includes(b.field) ||
        (member ? !slotValid(b.slot) : b.slot !== undefined)
      )
        fail("攻略卡片字段绑定无效");
    } else if (b.kind === "text") {
      if (
        node.type !== "textNode" ||
        !["teamName", "teamDescription"].includes(b.field) ||
        !validOptionalText(b.emptyText)
      )
        fail("文本绑定无效");
    } else if (b.kind === "display") {
      if (node.type !== "textNode" || !isDisplayBindingValid(b))
        fail(`节点${describeTemplateNode(node)}的阵容字段、槽位或显示格式无效`);
    } else if (b.kind === "memberText") {
      if (
        node.type !== "textNode" ||
        !slotValid(b.slot) ||
        !TEMPLATE_MEMBER_FIELDS.includes(b.field) ||
        (b.field === "skills" ? b.slot !== 0 : b.slot === 0)
      )
        fail(`节点${describeTemplateNode(node)}的成员文本绑定无效`);
    } else if (b.kind === "assetName") {
      if (
        node.type !== "textNode" ||
        binding(nodes.get(b.ownerId)!)?.kind !== "asset"
      )
        fail("名称标签必须绑定动态资源节点");
      if (
        p.meta?.assetNameOwnerId !== b.ownerId ||
        nodes.get(b.ownerId)?.properties.assetName?.labelNodeId !== node.id
      )
        fail("名称标签关联不一致");
    } else if (b.kind === "member") {
      if (node.type !== "dynamic-group" || !slotValid(b.slot))
        fail("成员分组绑定无效");
    } else if (b.kind === "team") {
      if (node.type !== "dynamic-group") fail("队伍绑定必须用于分组");
    } else fail("不支持的模板字段绑定");
  }
  for (const slot of options.requiredMainSlots || []) {
    if (!keys.has(`${slot}:main:0`))
      fail(`请绑定${slot === 0 ? "阴阳师" : `第 ${slot} 个式神`}槽位`);
  }
  // Group cycles would make the editor's recursive group operations unsafe.
  const visiting = new Set<string>();
  const visited = new Set<string>();
  const visit = (id: string) => {
    if (visiting.has(id)) fail("模板分组存在循环引用");
    if (visited.has(id)) return;
    visiting.add(id);
    getDynamicGroupChildIds(nodes.get(id)).forEach(visit);
    visiting.delete(id);
    visited.add(id);
  };
  graph.nodes.forEach((node) => visit(node.id));
};

export const validateTeamTemplate = (input: unknown): TeamTemplate => {
  const template = cloneTemplateValue(input) as TeamTemplate;
  if (
    !template ||
    template.kind !== "onmyoji-flow-team-template" ||
    template.version !== 1 ||
    typeof template.id !== "string" ||
    !template.id ||
    typeof template.name !== "string" ||
    !template.name.trim()
  )
    fail("不是受支持的阵容模板 v1 文件");
  if (
    !template.graph ||
    !Array.isArray(template.graph.nodes) ||
    !Array.isArray(template.graph.edges) ||
    !Array.isArray(template.repeatRules)
  )
    fail("模板缺少图数据或重复排列规则");
  if (template.presentation !== undefined)
    template.presentation = validatePresentation(template.presentation);
  const layout = template.memberLayout || { mode: "expanded" as const };
  if (layout.mode === "repeat") {
    const prototype = template.graph.nodes.find(
      (node) => node.id === layout.prototypeGroupId,
    );
    const prototypeBinding = binding(prototype);
    if (
      prototype?.type !== "dynamic-group" ||
      prototypeBinding?.kind !== "member" ||
      prototypeBinding.slot < 1 ||
      prototypeBinding.slot > 6 ||
      !["horizontal", "vertical"].includes(layout.direction) ||
      !finite(layout.gap) ||
      layout.gap < 0
    )
      fail("式神重复布局无效，请选择一个式神成员分组并设置方向和间距");
  } else if (layout.mode !== "expanded") fail("式神布局模式无效");
  template.memberLayout = layout;
  validateTemplateGraph(template.graph);
  const ruleKeys = new Set<string>();
  for (const rule of template.repeatRules) {
    const proto = template.graph.nodes.find(
      (node) => node.id === rule.prototypeNodeId,
    );
    const b = proto && binding(proto);
    const key = `${rule.slot}:${rule.role}`;
    if (
      !slotValid(rule.slot) ||
      !["skill", "yuhun"].includes(rule.role) ||
      !finite(rule.stepX) ||
      !finite(rule.stepY) ||
      Math.hypot(rule.stepX, rule.stepY) < 1 ||
      b?.kind !== "asset" ||
      b.slot !== rule.slot ||
      b.role !== rule.role ||
      ruleKeys.has(key)
    )
      fail("重复排列规则无效");
    ruleKeys.add(key);
  }
  template.name = template.name.trim();
  clearTemplateTeamCodes(template.graph);
  return template;
};

export const inferRepeatRules = (
  graph: GraphDocument,
): TemplateRepeatRule[] => {
  const rules: TemplateRepeatRule[] = [];
  for (let slot = 0; slot <= 6; slot++) {
    const role = slot === 0 ? "skill" : "yuhun";
    const nodes = graph.nodes
      .filter((node) => {
        const b = binding(node);
        return b?.kind === "asset" && b.slot === slot && b.role === role;
      })
      .sort((a, b) => (binding(a) as any).index - (binding(b) as any).index);
    const last = nodes[nodes.length - 1];
    if (!last) continue;
    const previous = nodes[nodes.length - 2];
    const dx = previous
      ? last.x! - previous.x!
      : last.properties.style.width + 12;
    const dy = previous ? last.y! - previous.y! : 0;
    rules.push({
      slot,
      role,
      prototypeNodeId: last.id,
      stepX: dx || dy ? dx : last.properties.style.width + 12,
      stepY: dy,
    });
  }
  return rules;
};

/** Proposals for unannotated drawings are shown to the user before saving. */
export const inferTemplateBindings = (input: GraphDocument): GraphDocument => {
  const graph = cloneTemplateValue(input);
  const reserved = new Set<string>();
  for (const node of graph.nodes) {
    const b = binding(node);
    if (b?.kind !== "asset") continue;
    if (!validAssetBinding(node, b) || reserved.has(assetKey(b))) {
      delete node.properties.templateBinding;
    } else reserved.add(assetKey(b));
  }
  const mainNodes = graph.nodes.filter(
    (node) =>
      node.type === "assetSelector" &&
      ["onmyoji", "shikigami"].includes(node.properties.assetLibrary || ""),
  );
  const ordered = [
    ...mainNodes.filter((node) => node.properties.assetLibrary === "onmyoji"),
    ...mainNodes
      .filter((node) => node.properties.assetLibrary === "shikigami")
      .sort((a, b) => a.y! - b.y! || a.x! - b.x!),
  ];
  ordered.forEach((node) => {
    if (binding(node)) return;
    const slots =
      node.properties.assetLibrary === "onmyoji" ? [0] : [1, 2, 3, 4, 5, 6];
    const slot = slots.find(
      (candidate) => !reserved.has(`${candidate}:main:0`),
    );
    if (slot == null) return;
    node.properties.templateBinding = {
      kind: "asset",
      slot,
      role: "main",
      index: 0,
    };
    reserved.add(`${slot}:main:0`);
  });
  for (const group of graph.nodes.filter(
    (node) => node.type === "dynamic-group",
  )) {
    if (group.properties.groupMeta?.groupKind === "team") {
      group.properties.templateBinding ??= { kind: "team" };
      continue;
    }
    const children = getDynamicGroupChildIds(group);
    const mains = mainNodes.filter((node) => children.includes(node.id));
    const main = mains.length === 1 ? mains[0] : undefined;
    const mainBinding = main && binding(main);
    if (mainBinding?.kind === "asset") {
      group.properties.templateBinding ??= {
        kind: "member",
        slot: mainBinding.slot,
      };
      const role = mainBinding.slot === 0 ? "skill" : "yuhun";
      const library = mainBinding.slot === 0 ? "onmyojiSkill" : "yuhun";
      const secondary = graph.nodes
        .filter(
          (node) =>
            children.includes(node.id) &&
            node.properties.assetLibrary === library,
        )
        .sort((a, b) => a.y! - b.y! || a.x! - b.x!);
      secondary.forEach((node) => {
        if (binding(node)) return;
        let index = 0;
        while (reserved.has(`${mainBinding.slot}:${role}:${index}`)) index++;
        node.properties.templateBinding = {
          kind: "asset",
          slot: mainBinding.slot,
          role,
          index,
        };
        reserved.add(`${mainBinding.slot}:${role}:${index}`);
      });
    }
  }
  for (const node of graph.nodes) {
    const ownerId = node.properties.meta?.assetNameOwnerId;
    const owner = ownerId && graph.nodes.find((item) => item.id === ownerId);
    if (owner && binding(owner)?.kind === "asset")
      node.properties.templateBinding ??= { kind: "assetName", ownerId };
    // Ambiguous or excess resources must be confirmed, never given slot 7+.
    if (
      !node.properties.templateBinding &&
      !["onmyoji", "shikigami", "yuhun", "onmyojiSkill"].includes(
        node.properties.assetLibrary || "",
      )
    )
      node.properties.templateBinding = { kind: "fixed" };
  }
  return graph;
};

const syncTemplateNodeDimensions = (node: GraphNode) => {
  const { width, height } = node.properties.style;
  node.width = width;
  node.height = height;
  // LogicFlow's HTML node models initialize from properties, not style.
  Object.assign(node.properties, { width, height });
};

export const remapTemplateGraph = (input: GraphDocument): GraphDocument => {
  const graph = cloneTemplateValue(input);
  const ids = new Map(
    graph.nodes.map((node) => [node.id, crypto.randomUUID()]),
  );
  for (const node of graph.nodes) {
    node.id = ids.get(node.id)!;
    syncTemplateNodeDimensions(node);
    const p = node.properties;
    if (node.children) node.children = node.children.map((id) => ids.get(id)!);
    if (p.children) p.children = p.children.map((id) => ids.get(id)!);
    if (p.meta?.groupId) p.meta.groupId = ids.get(p.meta.groupId);
    if (p.meta?.assetNameOwnerId)
      p.meta.assetNameOwnerId = ids.get(p.meta.assetNameOwnerId);
    if (p.assetName?.labelNodeId)
      p.assetName.labelNodeId = ids.get(p.assetName.labelNodeId);
    if (p.templateBinding?.kind === "assetName")
      p.templateBinding.ownerId = ids.get(p.templateBinding.ownerId)!;
  }
  graph.edges.forEach((edge) => {
    const oldSource = edge.sourceNodeId;
    const oldTarget = edge.targetNodeId;
    edge.id = crypto.randomUUID();
    edge.sourceNodeId = ids.get(oldSource)!;
    edge.targetNodeId = ids.get(oldTarget)!;
    for (const [key, oldId, nextId] of [
      ["sourceAnchorId", oldSource, edge.sourceNodeId],
      ["targetAnchorId", oldTarget, edge.targetNodeId],
    ]) {
      const value = (edge as any)[key];
      if (typeof value === "string" && value.startsWith(oldId))
        (edge as any)[key] = nextId + value.slice(oldId.length);
    }
  });
  return graph;
};

/** Replace the field's text, retaining the first text run's rich formatting. */
export const replaceTemplateText = (node: GraphNode, value: string) => {
  const text = node.properties.text;
  if (!text?.rich) {
    node.properties.text = { content: value, rich: false };
    return;
  }
  const host = document.createElement("div");
  host.innerHTML = text.content;
  const walker = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
  const leaves: Text[] = [];
  while (walker.nextNode()) leaves.push(walker.currentNode as Text);
  const first = leaves.find((leaf) => leaf.textContent?.trim()) || leaves[0];
  leaves.forEach((leaf) => {
    leaf.textContent = leaf === first ? value : "";
  });
  if (!first) host.textContent = value;
  node.properties.text = { content: host.innerHTML, rich: true };
};

export const clearTemplateTeamCodes = (graph: GraphDocument) => {
  for (const node of graph.nodes) {
    if (binding(node)?.kind === "teamQr")
      node.properties.image = { url: "", fit: "contain" };
    const code = (node.properties.groupMeta as any)?.teamCode;
    if (code) {
      code.shortCode = "";
      code.longCode = "";
    }
  }
};

export const expandTemplateGroupBounds = (graph: GraphDocument) => {
  const nodes = new Map(graph.nodes.map((node) => [node.id, node]));
  const done = new Set<string>();
  const expand = (group: GraphNode) => {
    if (group.type !== "dynamic-group" || done.has(group.id)) return;
    done.add(group.id);
    const children = getDynamicGroupChildIds(group)
      .map((id) => nodes.get(id))
      .filter((node): node is GraphNode => !!node);
    children.forEach(expand);
    const visible = children.filter(
      (node) => node.properties.meta?.visible !== false,
    );
    if (!visible.length) return;
    const width = group.properties.style.width;
    const height = group.properties.style.height;
    const left = Math.min(
      group.x! - width / 2,
      ...visible.map((node) => node.x! - node.properties.style.width / 2 - 12),
    );
    const right = Math.max(
      group.x! + width / 2,
      ...visible.map((node) => node.x! + node.properties.style.width / 2 + 12),
    );
    const top = Math.min(
      group.y! - height / 2,
      ...visible.map((node) => node.y! - node.properties.style.height / 2 - 12),
    );
    const bottom = Math.max(
      group.y! + height / 2,
      ...visible.map((node) => node.y! + node.properties.style.height / 2 + 12),
    );
    group.x = (left + right) / 2;
    group.y = (top + bottom) / 2;
    group.width = group.properties.style.width = right - left;
    group.height = group.properties.style.height = bottom - top;
    Object.assign(group.properties, {
      width: group.width,
      height: group.height,
    });
  };
  graph.nodes.forEach(expand);
};

/** Hand-drawn templates need the same validation groups as decoded diagrams. */
export const ensureTemplateValidationGroups = (graph: GraphDocument) => {
  const memberGroups: GraphNode[] = [];
  const makeGroup = (
    b: TemplateBinding,
    groupKind: "team" | "shikigami",
    groupName: string,
    children: string[],
  ) => {
    const child = graph.nodes.find((node) => node.id === children[0]);
    const group: GraphNode = {
      id: crypto.randomUUID(),
      type: "dynamic-group",
      x: child?.x ?? 0,
      y: child?.y ?? 0,
      children,
      zIndex: groupKind === "team" ? -10020 : -9999,
      properties: {
        templateBinding: b,
        children,
        meta: { visible: child?.properties.meta?.visible !== false },
        style: normalizeNodeStyle({
          width: 1,
          height: 1,
          fill: "transparent",
          stroke: "#c7ced9",
          shadow: { color: "transparent" },
        }),
        groupMeta: {
          version: 1,
          groupKind,
          groupName,
          ruleEnabled: true,
          ruleScope:
            groupKind === "team"
              ? ["team-shikigami", "team-yuhun", "team-shikigami-yuhun"]
              : ["shikigami-yuhun", "shikigami-shikigami"],
        },
      },
    };
    graph.nodes.push(group);
    return group;
  };
  for (let slot = 0; slot <= 6; slot++) {
    const assets = graph.nodes.filter((node) => {
      const b = binding(node);
      return b?.kind === "asset" && b.slot === slot;
    });
    const labels = graph.nodes.filter((node) => {
      const b = binding(node);
      return (
        b?.kind === "assetName" &&
        assets.some((asset) => asset.id === b.ownerId)
      );
    });
    const children = [...assets, ...labels].map((node) => node.id);
    const existing = graph.nodes.find((node) => {
      const b = binding(node);
      return (
        node.type === "dynamic-group" && b?.kind === "member" && b.slot === slot
      );
    });
    const main = assets.find((node) => {
      const b = binding(node);
      return b?.kind === "asset" && b.role === "main";
    });
    if (!existing && !assets.length) continue;
    const group =
      existing ||
      makeGroup(
        { kind: "member", slot },
        "shikigami",
        main?.properties.selectedAsset?.name || "",
        children,
      );
    group.children = group.properties.children = [
      ...new Set([...getDynamicGroupChildIds(group), ...children]),
    ];
    if (group.properties.groupMeta)
      group.properties.groupMeta.ruleEnabled = slot !== 0;
    memberGroups.push(group);
  }
  const title = graph.nodes.find((node) => {
    const b = binding(node);
    return b?.kind === "text" && b.field === "teamName";
  });
  const team =
    graph.nodes.find((node) => binding(node)?.kind === "team") ||
    makeGroup(
      { kind: "team" },
      "team",
      title?.properties.text?.content || "阵容",
      memberGroups.map((node) => node.id),
    );
  team.children = team.properties.children = [
    ...new Set([
      ...getDynamicGroupChildIds(team),
      ...memberGroups.map((node) => node.id),
    ]),
  ];
  expandTemplateGroupBounds(graph);
};

const memberSlotOfScope = (scope: TemplateElementScope | undefined) =>
  scope?.kind === "member" || scope?.kind === "resource"
    ? scope.slot
    : undefined;

const memberAccessorySlot = (node: GraphNode) => {
  const value = binding(node);
  if (
    value?.kind === "display" ||
    value?.kind === "memberText" ||
    value?.kind === "guide"
  )
    return value.slot;
  if (value?.kind === "fixed")
    return memberSlotOfScope(node.properties.templateScope);
  return undefined;
};

const collectGroupNodeIds = (graph: GraphDocument, groupId: string) => {
  const nodes = new Map(graph.nodes.map((node) => [node.id, node]));
  const ids = new Set<string>();
  const visit = (id: string) => {
    if (ids.has(id) || !nodes.has(id)) return;
    ids.add(id);
    getDynamicGroupChildIds(nodes.get(id)).forEach(visit);
  };
  visit(groupId);
  return ids;
};

const rewriteMemberSlot = (
  node: GraphNode,
  sourceSlot: number,
  targetSlot: number,
) => {
  const binding = node.properties.templateBinding;
  if (
    (binding?.kind === "asset" ||
      binding?.kind === "member" ||
      binding?.kind === "display" ||
      binding?.kind === "memberText" ||
      binding?.kind === "guide") &&
    binding.slot === sourceSlot
  )
    binding.slot = targetSlot;
  const scope = node.properties.templateScope;
  if (
    (scope?.kind === "member" || scope?.kind === "resource") &&
    scope.slot === sourceSlot
  )
    scope.slot = targetSlot;
};

/**
 * Repeat templates store exactly one shikigami member prototype. A drawing may
 * start with independent member groups; saving in repeat mode reduces it
 * to the chosen source group without modifying the editor draft.
 */
export const prepareMemberRepeatTemplate = (
  input: GraphDocument,
  rules: TemplateRepeatRule[],
  layout: TemplateMemberLayout,
): {
  graph: GraphDocument;
  repeatRules: TemplateRepeatRule[];
  memberLayout: TemplateMemberLayout;
} => {
  if (layout.mode !== "repeat")
    return {
      graph: cloneTemplateValue(input),
      repeatRules: cloneTemplateValue(rules),
      memberLayout: layout,
    };
  const graph = cloneTemplateValue(input);
  const prototype = graph.nodes.find(
    (node) => node.id === layout.prototypeGroupId,
  );
  const prototypeBinding = binding(prototype);
  if (
    prototype?.type !== "dynamic-group" ||
    prototypeBinding?.kind !== "member" ||
    prototypeBinding.slot < 1 ||
    prototypeBinding.slot > 6
  )
    fail("式神重复布局缺少有效的原型成员分组");
  const sourceSlot = (
    prototypeBinding as Extract<TemplateBinding, { kind: "member" }>
  ).slot;
  const prototypeIds = memberNodeIds(graph, prototype, sourceSlot);
  const removable = new Set<string>();
  for (const group of graph.nodes.filter((node) => {
    const value = binding(node);
    return (
      node.type === "dynamic-group" &&
      value?.kind === "member" &&
      value.slot > 0 &&
      value.slot !== sourceSlot
    );
  }))
    collectGroupNodeIds(graph, group.id).forEach((id) => removable.add(id));
  for (const node of graph.nodes) {
    const value = binding(node);
    const accessorySlot = memberAccessorySlot(node);
    if (
      ((value?.kind === "asset" && value.slot > 0) ||
        (accessorySlot != null && accessorySlot > 0)) &&
      !prototypeIds.has(node.id)
    )
      removable.add(node.id);
  }
  for (const node of graph.nodes) {
    const value = binding(node);
    if (value?.kind === "assetName" && removable.has(value.ownerId))
      removable.add(node.id);
    if (
      node.properties.meta?.groupId &&
      removable.has(node.properties.meta.groupId)
    )
      removable.add(node.id);
  }
  graph.nodes = graph.nodes.filter((node) => !removable.has(node.id));
  graph.edges = graph.edges.filter(
    (edge) =>
      !removable.has(edge.sourceNodeId) && !removable.has(edge.targetNodeId),
  );
  for (const node of graph.nodes) {
    rewriteMemberSlot(node, sourceSlot, 1);
    const children = getDynamicGroupChildIds(node).filter(
      (id) => !removable.has(id),
    );
    if (children.length || node.type === "dynamic-group") {
      node.children = children;
      node.properties.children = children;
    }
  }
  const repeatRules = rules
    .filter((rule) => rule.slot === 0 || rule.slot === sourceSlot)
    .map((rule) => ({
      ...rule,
      slot: rule.slot === sourceSlot ? 1 : rule.slot,
    }));
  return {
    graph,
    repeatRules,
    memberLayout: { ...layout, prototypeGroupId: prototype.id },
  };
};

export const captureTeamTemplate = (
  name: string,
  graph: GraphDocument,
  repeatRules = inferRepeatRules(graph),
  id = createTemplateId(),
  memberLayout: TemplateMemberLayout = { mode: "expanded" },
  presentation?: GuidePresentation,
): TeamTemplate => {
  const prepared = prepareMemberRepeatTemplate(
    graph,
    repeatRules,
    memberLayout,
  );
  const template = validateTeamTemplate({
    kind: "onmyoji-flow-team-template",
    version: 1,
    id,
    name,
    graph: prepared.graph,
    repeatRules: prepared.repeatRules,
    memberLayout: prepared.memberLayout,
    ...(presentation ? { presentation } : {}),
  });
  for (const node of template.graph.nodes) {
    syncTemplateNodeDimensions(node);
    if (node.properties.meta) {
      if (node.properties.meta.hiddenByTemplateScope) {
        node.properties.meta.visible = true;
        delete node.properties.meta.hiddenByTemplateScope;
      }
      delete node.properties.meta.teamCardId;
      delete node.properties.meta.dojoEntryId;
      delete node.properties.meta.dojoShared;
      delete node.properties.meta.guidePresentation;
      delete node.properties.meta.templateRepeat;
    }
  }
  clearTemplateTeamCodes(template.graph);
  return template;
};

export const parseTemplateBundle = (input: unknown): TeamTemplate[] => {
  const raw = input as TeamTemplate | TeamTemplateBundle;
  if (raw?.kind === "onmyoji-flow-team-template")
    return [validateTeamTemplate(raw)];
  if (
    raw?.kind !== "onmyoji-flow-team-template-bundle" ||
    raw.version !== 1 ||
    !Array.isArray(raw.templates) ||
    !raw.templates.length
  )
    fail("不是受支持的阵容模板包");
  return raw.templates.map(validateTeamTemplate);
};

function memberNodeIds(graph: GraphDocument, group: GraphNode, slot: number) {
  const ids = collectGroupNodeIds(graph, group.id);
  for (const node of graph.nodes) {
    const b = binding(node);
    if (
      memberAccessorySlot(node) === slot ||
      (b?.kind === "asset" && b.slot === slot)
    )
      ids.add(node.id);
  }
  for (const node of graph.nodes) {
    const b = binding(node);
    if (b?.kind === "assetName" && ids.has(b.ownerId)) ids.add(node.id);
  }
  return ids;
}

/** Make the single, explicitly bound shikigami a repeatable design. Do
 * not guess whether an unrelated shape or a neighbouring portrait belongs. */
export function createMemberPrototype(graph: GraphDocument): GraphNode {
  const mains = graph.nodes.filter((n) => {
    const b = binding(n);
    return b?.kind === "asset" && b.role === "main" && b.slot > 0;
  });
  if (
    mains.length !== 1 ||
    graph.nodes.some((n) => {
      const b = binding(n);
      return b?.kind === "member" && b.slot > 0;
    })
  )
    return fail(
      "请先绑定一个式神图标。已有多个式神时，请先将要重复的式神放入动态分组",
    );
  const main = mains[0];
  const b = binding(main);
  if (!validAssetBinding(main, b)) return fail("原型式神图标绑定无效");
  const ids = memberNodeIds(graph, main, b.slot);
  if (
    graph.nodes.some((n) =>
      getDynamicGroupChildIds(n).some((id) => ids.has(id)),
    )
  ) {
    return fail("请先将原型元素移出原有分组，或选择已有的式神分组");
  }
  const group: GraphNode = {
    id: crypto.randomUUID(),
    type: "dynamic-group",
    x: main.x,
    y: main.y,
    zIndex: -9999,
    children: [...ids],
    properties: {
      children: [...ids],
      templateBinding: { kind: "member", slot: b.slot },
      templateScope: { kind: "member", slot: b.slot },
      meta: { visible: true },
      groupMeta: {
        version: 1,
        groupKind: "shikigami",
        groupName: main.properties.selectedAsset?.name || "式神原型",
        ruleEnabled: false,
        ruleScope: ["shikigami-yuhun", "shikigami-shikigami"],
      },
      style: normalizeNodeStyle({
        width: 1,
        height: 1,
        fill: "transparent",
        stroke: "transparent",
        strokeWidth: 0,
        shadow: { color: "transparent" },
      }),
    },
  };
  const members = graph.nodes.filter((n) => ids.has(n.id));
  for (const n of members)
    n.properties.meta = { ...n.properties.meta, groupId: group.id };
  expandTemplateGroupBounds({ nodes: [group, ...members], edges: [] });
  graph.nodes.push(group);
  return group;
}

// A regular five-column custom design (e.g. the creator samples) can fit a
// sixth shikigami inside the same row. Never guess a position in a freeform
// design, or silently drop a member from an otherwise successful import.
function fitExpandedRow(graph: GraphDocument, rules: TemplateRepeatRule[]) {
  const groups = graph.nodes
    .filter((node) => {
      const b = binding(node);
      return b?.kind === "member" && b.slot > 0;
    })
    .sort((a, b) => a.x! - b.x!);
  const first = groups[0];
  const last = groups[4];
  if (
    isBrief(graph) &&
    groups.length === 5 &&
    groups.every((group, i) => {
      const b = binding(group);
      return (
        b?.kind === "member" &&
        b.slot === i + 1 &&
        (i === 0 || group.y! > groups[i - 1].y!)
      );
    })
  ) {
    return {
      prototype: last,
      sourceSlot: 5,
      stepX: 0,
      stepY: last.properties.style.height,
    };
  }
  const pitch = groups.length === 5 ? (last.x! - first.x!) / 4 : 0;
  const isRow =
    pitch > 0 &&
    groups.every((group, i) => {
      const b = binding(group);
      return (
        b?.kind === "member" &&
        b.slot === i + 1 &&
        Math.abs(group.x! - first.x! - i * pitch) < pitch * 0.1 &&
        Math.abs(group.y! - first.y!) < pitch * 0.1
      );
    });
  if (!isRow)
    return fail(
      "此模板无法自动排列第六个式神。请绑定式神 6、使用重复布局或选择内置模板",
    );
  const scale = 5 / 6;
  const left = first.x! - pitch / 2;
  const row = new Set<string>();
  groups.forEach((group, i) =>
    memberNodeIds(graph, group, i + 1).forEach((id) => row.add(id)),
  );
  if (
    graph.edges.some(
      (edge) => row.has(edge.sourceNodeId) || row.has(edge.targetNodeId),
    )
  )
    return fail("式神区域含有连线，请先在模板中绑定第六个式神");
  for (const node of graph.nodes) {
    if (!row.has(node.id)) continue;
    const style = node.properties.style;
    node.x = left + (node.x! - left) * scale;
    if (style.width === style.height && node.type !== "textNode") {
      style.height *= scale;
      const label = node.properties.assetName;
      if (label?.labelNodeId)
        label.offsetY = (label.offsetY || 0) + (style.width - style.height) / 2;
    }
    style.width *= scale;
    if (style.textStyle?.fontSize)
      style.textStyle.fontSize = Math.max(
        1,
        Math.round(style.textStyle.fontSize * scale),
      );
  }
  for (const rule of rules) if (rule.slot > 0) rule.stepX *= scale;
  return { prototype: last, stepX: pitch * scale, stepY: 0, sourceSlot: 5 };
}

function repeatPlacement(
  graph: GraphDocument,
  layout: Extract<TemplateMemberLayout, { mode: "repeat" }>,
) {
  const prototype = graph.nodes.find(
    (node) => node.id === layout.prototypeGroupId,
  )!;
  return {
    prototype,
    sourceSlot: 1,
    stepX:
      layout.direction === "horizontal"
        ? prototype.properties.style.width + layout.gap
        : 0,
    stepY:
      layout.direction === "vertical"
        ? prototype.properties.style.height + layout.gap
        : 0,
  };
}

const materializeMemberRepeat = (
  input: GraphDocument,
  rules: TemplateRepeatRule[],
  layout: TemplateMemberLayout | undefined,
  added: Set<string>,
  slotCount: number,
  copiesById?: Map<string, string>,
) => {
  const repeating = layout?.mode === "repeat";
  const prepared = repeating
    ? prepareMemberRepeatTemplate(input, rules, layout)
    : { graph: input, repeatRules: rules };
  const { graph } = prepared;
  // A single hand-placed portrait may intentionally be the only dynamic
  // asset. Only infer an extra column on a complete five-member row.
  if (
    !repeating &&
    slotCount === 7 &&
    graph.nodes.some((n) => binding(n)?.kind === "display") &&
    graph.nodes.filter((n) => {
      const b = binding(n);
      return b?.kind === "asset" && b.role === "main" && b.slot > 0;
    }).length < 5
  )
    return prepared;
  if (
    !repeating &&
    (slotCount !== 7 ||
      !graph.nodes.some((node) => {
        const field = binding(node);
        return (
          field?.kind === "asset" && field.role === "main" && field.slot > 0
        );
      }) ||
      graph.nodes.some((node) => {
        const b = binding(node);
        return b?.kind === "asset" && b.role === "main" && b.slot === 6;
      }))
  )
    return prepared;

  const { prototype, sourceSlot, stepX, stepY } = repeating
    ? repeatPlacement(graph, layout)
    : fitExpandedRow(graph, prepared.repeatRules);
  const prototypeIds = memberNodeIds(graph, prototype, sourceSlot);
  const sourceNodes = graph.nodes.filter((node) => prototypeIds.has(node.id));
  const sourceRules = prepared.repeatRules.filter(
    (rule) => rule.slot === sourceSlot,
  );
  const team = graph.nodes.find(
    (node) =>
      node.type === "dynamic-group" &&
      (binding(node)?.kind === "team" ||
        getDynamicGroupChildIds(node).includes(prototype.id)),
  );
  const repeatRules = cloneTemplateValue(prepared.repeatRules);
  for (let slot = sourceSlot + 1; slot < slotCount; slot++) {
    const ids = new Map(
      sourceNodes.map((node) => [node.id, crypto.randomUUID()]),
    );
    const groupId = ids.get(prototype.id)!;
    const shift = {
      x: stepX * (slot - sourceSlot),
      y: stepY * (slot - sourceSlot),
    };
    const copies = sourceNodes.map((source) => {
      const node = cloneTemplateValue(source);
      node.id = ids.get(source.id)!;
      copiesById?.set(node.id, source.id);
      node.x = (source.x || 0) + shift.x;
      node.y = (source.y || 0) + shift.y;
      node.children = (node.children || []).map((id) => ids.get(id) || id);
      if (node.properties.children)
        node.properties.children = node.properties.children.map(
          (id) => ids.get(id) || id,
        );
      const value = binding(node);
      rewriteMemberSlot(node, sourceSlot, slot);
      if (value?.kind === "assetName")
        value.ownerId = ids.get(value.ownerId) || value.ownerId;
      const parent = node.properties.meta?.groupId;
      if (parent && node.properties.meta)
        node.properties.meta.groupId = ids.get(parent) ?? parent;
      if (node.properties.meta?.assetNameOwnerId)
        node.properties.meta.assetNameOwnerId =
          ids.get(node.properties.meta.assetNameOwnerId) ||
          node.properties.meta.assetNameOwnerId;
      if (node.properties.assetName?.labelNodeId)
        node.properties.assetName.labelNodeId =
          ids.get(node.properties.assetName.labelNodeId) ||
          node.properties.assetName.labelNodeId;
      if (repeating) added.add(node.id);
      return node;
    });
    graph.nodes.push(...copies);
    const copiedEdges = graph.edges
      .filter(
        (edge) =>
          prototypeIds.has(edge.sourceNodeId) &&
          prototypeIds.has(edge.targetNodeId),
      )
      .map((edge) => ({
        ...cloneTemplateValue(edge),
        id: crypto.randomUUID(),
        sourceNodeId: ids.get(edge.sourceNodeId)!,
        targetNodeId: ids.get(edge.targetNodeId)!,
      }));
    graph.edges.push(...copiedEdges);
    if (team) {
      const children = getDynamicGroupChildIds(team);
      team.children = [...children, groupId];
      team.properties.children = team.children;
    }
    repeatRules.push(
      ...sourceRules.map((rule) => ({
        ...rule,
        slot,
        prototypeNodeId: ids.get(rule.prototypeNodeId)!,
      })),
    );
  }
  return { graph, repeatRules };
};

export const instantiateTeamTemplate = (
  template: TeamTemplate,
  data: TeamTemplateData,
  mode?: GuideMode,
  overrides?: GuidePresentation,
  // Optional only during authoring. Never store trial IDs on the graph.
  trialOrigins?: Map<string, string>,
): { graph: GraphDocument; warnings: string[] } => {
  const checked = validateTeamTemplate(template);
  const prefs = { ...checked.presentation, ...overrides };
  const presentation = resolvePresentation(checked.graph, prefs);
  const capabilities = guideCapabilities(checked.graph);
  // Programmatic v1 callers without author preferences retain raw field values.
  mode =
    mode ??
    (checked.presentation || overrides || capabilities.free
      ? presentation.mode
      : "original");
  const added = new Set<string>();
  const copiesById = trialOrigins && new Map<string, string>();
  const materialized = materializeMemberRepeat(
    cloneTemplateValue(checked.graph),
    checked.repeatRules,
    checked.memberLayout,
    added,
    data.members.length,
    copiesById,
  );
  const graph = materialized.graph;
  const guideFields = graph.nodes
    .map(binding)
    .filter((b) => b?.kind === "guide");
  const central = presentation.details === "team";
  const showSummary =
    central || presentation.details === "both" || !capabilities.details;
  const useLabels =
    !!prefs.names || presentation.details === "focus" || capabilities.free;
  const rules = mode === "original" ? undefined : presentation.rules;
  const alias = guideAlias(
    data,
    useLabels ? presentation.names : "short",
    rules,
  );
  const qiling = guideFields.some((b) => b.variant === "qiling")
    ? createQilingContent(
        data,
        mode,
        guideFields.some((b) => b.variant === "qiling" && b.field === "speed"),
        alias,
      )
    : null;
  const guide = guideFields.some((b) => !b.variant)
    ? createGuideContent(
        data,
        mode,
        new Set(
          guideFields.flatMap((b) =>
            !b.variant && b.field === "action" && !b.decoration && b.slot
              ? [b.slot]
              : [],
          ),
        ),
        alias,
        presentation.names,
        rules,
      )
    : null;
  const names = guideMemberNames(data, presentation.names, rules);
  const visibleData = visibleGuideData(data, rules);
  const souls = guideSoulDisplay(graph, data, presentation.suits);
  const display = createDisplayProjection(
    data,
    visibleData,
    { ...presentation, mode, rules },
    souls.iconsOnly,
  );
  const hideMemberSpeed =
    presentation.speed === "chain" &&
    (!!guide?.render("speed") ||
      graph.nodes.some((n) => {
        const b = binding(n);
        return (
          b?.kind === "display" && b.field === "speedChain" && !!display(b)
        );
      }));
  // Eligibility and ordering (especially 速度最高) always come from the
  // unmodified formation. Only the member text projection consumes remaining.
  const focused =
    presentation.details === "focus"
      ? guideFocus(
          visibleData,
          mode,
          presentation.names,
          presentation.focus!,
          rules,
        )
      : undefined;
  const summary = focused
    ? guideSummaryHtml(focused.lines, true, rules?.highlight)
    : showSummary && guideFields.some((b) => b.field === "summary")
      ? guideSummaryHtml(
          guideSummary(visibleData, mode, presentation.names, rules).lines,
          false,
          rules?.highlight,
        )
      : "";
  const speedLabels =
    mode === "original"
      ? []
      : memberSpeedLabels(data, alias, rules?.bounds === "full");
  // Snapshot only source decorations. Newly appended decoration copies must not
  // become another prototype during a long yuhun/skill list.
  const fixedResourceDecorations = graph.nodes.filter((node) => {
    const scope = node.properties.templateScope;
    return binding(node)?.kind === "fixed" && scope?.kind === "resource";
  });
  for (const rule of materialized.repeatRules) {
    const assets = data.members[rule.slot]?.[rule.role] || [];
    const prototype = graph.nodes.find(
      (node) => node.id === rule.prototypeNodeId,
    )!;
    const pb = binding(prototype) as Extract<
      TemplateBinding,
      { kind: "asset" }
    >;
    const existing = new Set(
      graph.nodes
        .filter((node) => {
          const b = binding(node);
          return (
            b?.kind === "asset" && b.slot === rule.slot && b.role === rule.role
          );
        })
        .map((node) => (binding(node) as typeof pb).index),
    );
    for (let index = 0; index < assets.length; index++) {
      if (
        existing.has(index) ||
        (rule.role === "yuhun" && !souls.showIcon(rule.slot, index))
      )
        continue;
      const node = cloneTemplateValue(prototype);
      node.id = crypto.randomUUID();
      copiesById?.set(node.id, copiesById.get(prototype.id) ?? prototype.id);
      node.x = prototype.x! + rule.stepX * (index - pb.index);
      node.y = prototype.y! + rule.stepY * (index - pb.index);
      node.properties.templateBinding = { ...pb, index };
      graph.nodes.push(node);
      added.add(node.id);
      const label = graph.nodes.find(
        (item) => item.properties.meta?.assetNameOwnerId === prototype.id,
      );
      if (label) {
        const copy = cloneTemplateValue(label);
        copy.id = crypto.randomUUID();
        copiesById?.set(copy.id, copiesById.get(label.id) ?? label.id);
        copy.x = label.x! + node.x - prototype.x!;
        copy.y = label.y! + node.y - prototype.y!;
        copy.properties.meta = {
          ...copy.properties.meta,
          assetNameOwnerId: node.id,
        };
        copy.properties.templateBinding = {
          kind: "assetName",
          ownerId: node.id,
        };
        node.properties.assetName = {
          ...node.properties.assetName,
          labelNodeId: copy.id,
        };
        graph.nodes.push(copy);
        added.add(copy.id);
      } else if (node.properties.assetName)
        node.properties.assetName.labelNodeId = null;
      for (const decoration of fixedResourceDecorations) {
        const scope = decoration.properties.templateScope;
        if (
          scope?.kind !== "resource" ||
          scope.slot !== pb.slot ||
          scope.role !== pb.role ||
          scope.index !== pb.index
        )
          continue;
        const copy = cloneTemplateValue(decoration);
        copy.id = crypto.randomUUID();
        copy.x = decoration.x! + node.x - prototype.x!;
        copy.y = decoration.y! + node.y - prototype.y!;
        copy.properties.templateScope = { ...scope, index };
        graph.nodes.push(copy);
        added.add(copy.id);
        for (const group of graph.nodes.filter(
          (item) => item.type === "dynamic-group",
        )) {
          const children = getDynamicGroupChildIds(group);
          if (!children.includes(decoration.id)) continue;
          group.children = [...children, copy.id];
          group.properties.children = group.children;
        }
      }
      for (const group of graph.nodes.filter(
        (item) => item.type === "dynamic-group",
      )) {
        const children = getDynamicGroupChildIds(group);
        if (children.includes(prototype.id)) {
          children.push(node.id);
          if (node.properties.assetName?.labelNodeId)
            children.push(node.properties.assetName.labelNodeId);
          group.children = children;
          group.properties.children = children;
        }
      }
    }
  }
  for (const node of graph.nodes) {
    const b = binding(node);
    const p = node.properties;
    if (!b || b.kind === "hidden") {
      if (node.type === "assetSelector") {
        p.selectedAsset = null;
        if (p.assetName) p.assetName.lastSyncedAssetName = "";
      }
      if (node.type === "textNode") replaceTemplateText(node, "");
      p.meta = { ...p.meta, visible: false };
      continue;
    }
    if (b.kind === "fixed" || b.kind === "assetName") continue;
    let visible = true;
    if (b.kind === "teamQr") {
      p.image = { url: visibleData.teamQr || "", fit: "contain" };
      visible = !!p.image.url;
    } else if (b.kind === "guide") {
      const content =
        b.field === "summary"
          ? summary
          : (b.variant === "qiling" ? qiling! : guide!).render(
              b.field,
              b.slot,
              b.slot !== undefined && souls.iconsOnly.has(b.slot),
            );
      visible = !!content;
      if (node.type === "textNode" && !b.decoration)
        p.text = content
          ? { content: "<p>" + content + "</p>", rich: true }
          : { content: blankMemberText, rich: false };
    } else if (b.kind === "asset") {
      const member = data.members[b.slot];
      const asset =
        b.role === "main" ? member?.main : member?.[b.role]?.[b.index];
      visible = !!member?.occupied && !!asset;
      if (b.role === "yuhun") visible = souls.showIcon(b.slot, b.index);
      p.selectedAsset = visible ? cloneTemplateValue(asset!) : null;
      if (p.assetName)
        p.assetName.lastSyncedAssetName = visible ? asset?.name || "" : "";
    } else if (b.kind === "text") {
      const raw = visibleData[b.field];
      const hidden =
        b.field === "teamDescription" && rules?.hidden?.includes("note");
      const value = raw?.trim() ? raw : hidden ? "" : b.emptyText?.trim() || "";
      replaceTemplateText(node, value);
      visible = !!value;
    } else if (b.kind === "display") {
      const computedValue = display(b);
      const value =
        computedValue || displayFallback(b, data, { ...presentation, mode });
      visible = !!value;
      // Fresh plain nodes may use the formatter. Preserve hand-styled rich
      // runs, and never keep the previous team's computed highlights.
      if (
        p.text?.rich &&
        !p.text.content.startsWith('<p data-flow-display="1">')
      )
        replaceTemplateText(node, value || blankMemberText);
      else {
        const html = computedValue && displayMarkup(b, value, rules?.highlight);
        p.text = html
          ? { content: html, rich: true }
          : { content: value || blankMemberText, rich: false };
      }
    } else if (b.kind === "memberText") {
      const member = (focused?.remaining ?? visibleData).members[b.slot];
      let value = member?.occupied ? member.fields?.[b.field] : undefined;
      if (b.field === "speed" && mode !== "original")
        value = speedLabels[b.slot];
      if (member?.yuhunDisabled)
        value = b.field === "metric" ? "配装关闭" : undefined;
      if (
        (hideMemberSpeed && b.field === "speed") ||
        (central && isPanelField(b.field)) ||
        (b.field === "sets" && souls.iconsOnly.has(b.slot))
      )
        value = undefined;
      if (value && mode !== "original")
        value = guideMemberField(b.field, value, mode, member?.main, rules);
      visible = !!value?.trim();
      replaceTemplateText(node, visible ? value! : blankMemberText);
    } else if (b.kind === "member") {
      visible = !!data.members[b.slot]?.occupied;
      if (p.groupMeta)
        p.groupMeta.groupName = data.members[b.slot]?.main?.name || "";
    } else if (b.kind === "team" && p.groupMeta)
      p.groupMeta.groupName = data.teamName;
    p.meta = { ...p.meta, visible };
    const code = (p.groupMeta as any)?.teamCode;
    if (code) {
      code.shortCode = "";
      code.longCode = code.enabled ? data.teamCode : "";
      code.preferred = "long";
    }
  }
  // Fixed decorations retain their content, while their scope controls whether
  // they accompany an absent member or resource.
  for (const node of graph.nodes) {
    if (binding(node)?.kind !== "fixed") continue;
    if (!node.properties.templateScope) continue;
    const meta = (node.properties.meta ??= {});
    const authorVisible =
      meta.hiddenByTemplateScope === true || meta.visible !== false;
    meta.visible =
      authorVisible && isScopeVisible(node.properties.templateScope, data);
    if (authorVisible && !meta.visible) meta.hiddenByTemplateScope = true;
    else delete meta.hiddenByTemplateScope;
  }
  for (const node of graph.nodes) {
    const b = binding(node);
    if (b?.kind !== "assetName") continue;
    const owner = graph.nodes.find((item) => item.id === b.ownerId)!;
    const asset = binding(owner);
    const label =
      asset?.kind === "asset" && asset.role === "main" && useLabels
        ? names[asset.slot]
        : owner.properties.selectedAsset?.name;
    replaceTemplateText(node, label || "");
    node.properties.meta = {
      ...node.properties.meta,
      visible:
        owner.properties.meta?.visible !== false &&
        owner.properties.assetName?.visible !== false,
    };
  }
  // Never allow a code from the source design to survive on a fixed group.
  for (const node of graph.nodes) {
    const code = (node.properties.groupMeta as any)?.teamCode;
    if (code) {
      code.shortCode = "";
      code.longCode = code.enabled ? data.teamCode : "";
      code.preferred = "long";
    }
  }
  const visibleNodes = graph.nodes.filter(
    (node) =>
      node.properties.meta?.visible !== false && node.type !== "dynamic-group",
  );
  const warnings: string[] = [];
  const overlaps = visibleNodes.some(
    (a) =>
      added.has(a.id) &&
      visibleNodes.some((b) => {
        if (
          a === b ||
          a.properties.meta?.assetNameOwnerId === b.id ||
          b.properties.meta?.assetNameOwnerId === a.id
        )
          return false;
        return (
          Math.abs(a.x! - b.x!) <
            (a.properties.style.width + b.properties.style.width) / 2 &&
          Math.abs(a.y! - b.y!) <
            (a.properties.style.height + b.properties.style.height) / 2
        );
      }),
  );
  if (overlaps)
    warnings.push("新增御魂或技能与其他内容重叠，可在画布中调整排列");
  if (capabilities.brief) layoutBrief(graph, !!focused, rules);
  else if (guide) layoutMatrixCard(graph);
  if (capabilities.brief || capabilities.free) {
    // Only the display choices travel with the generated card. This also
    // works after a workspace round trip or extraction from a multi-card page.
    const team =
      graph.nodes.find((n) => binding(n)?.kind === "team") ??
      graph.nodes.find((n) => binding(n)?.kind === "display");
    if (team)
      team.properties.meta = {
        ...team.properties.meta,
        guidePresentation: { ...presentation, mode },
      };
  }
  if (capabilities.free && checked.memberLayout?.mode === "repeat") {
    const { prototypeGroupId, direction, gap } = checked.memberLayout;
    const prototype = graph.nodes.find((n) => n.id === prototypeGroupId);
    if (prototype)
      prototype.properties.meta = {
        ...prototype.properties.meta,
        templateRepeat: { direction, gap },
      };
  }
  if (guide || qiling || capabilities.free || mode !== "original")
    warnings.push(...fitGuideText(graph));
  expandTemplateGroupBounds(graph);
  const result = remapTemplateGraph(graph);
  validateTemplateGraph(result);
  if (trialOrigins) {
    trialOrigins.clear();
    // remapTemplateGraph changes IDs only, retaining the projection order.
    result.nodes.forEach((node, index) => {
      const id = graph.nodes[index].id;
      trialOrigins.set(node.id, copiesById?.get(id) ?? id);
    });
  }
  return { graph: result, warnings };
};
