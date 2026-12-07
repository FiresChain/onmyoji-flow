import type { GraphDocument, GraphNode } from "@/ts/schema";
import { validateRootDocumentV1 } from "@/ts/schema";
import { normalizeNodeStyle } from "@/ts/nodeStyle";
import { getDynamicGroupChildIds } from "@/utils/graphSchema";
import type {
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
  Number.isInteger(value) && Number(value) >= 0 && Number(value) < 6;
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
  if (b?.kind === "member") return { kind: "member", slot: b.slot };
  if (b?.kind === "team") return { kind: "team" };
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
          `节点${describeTemplateNode(node)}的资源槽位绑定无效。请在保存窗口选择阴阳师、式神 1–5 的对应槽位，或设为固定内容`,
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
    } else if (b.kind === "text") {
      if (
        node.type !== "textNode" ||
        !["teamName", "teamDescription"].includes(b.field)
      )
        fail("文本绑定无效");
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
      prototypeBinding.slot > 5 ||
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
  for (let slot = 0; slot < 6; slot++) {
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
      node.properties.assetLibrary === "onmyoji" ? [0] : [1, 2, 3, 4, 5];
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
    // Ambiguous or excess resources must be confirmed, never given slot 6+.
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

export const remapTemplateGraph = (input: GraphDocument): GraphDocument => {
  const graph = cloneTemplateValue(input);
  const ids = new Map(
    graph.nodes.map((node) => [node.id, crypto.randomUUID()]),
  );
  for (const node of graph.nodes) {
    node.id = ids.get(node.id)!;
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
  for (let slot = 0; slot < 6; slot++) {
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
    (binding?.kind === "asset" || binding?.kind === "member") &&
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
 * start with five independent member groups; saving in repeat mode reduces it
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
    prototypeBinding.slot > 5
  )
    fail("式神重复布局缺少有效的原型成员分组");
  const sourceSlot = (
    prototypeBinding as Extract<TemplateBinding, { kind: "member" }>
  ).slot;
  const prototypeIds = collectGroupNodeIds(graph, prototype.id);
  for (const node of graph.nodes) {
    const scopeSlot = memberSlotOfScope(node.properties.templateScope);
    if (binding(node)?.kind === "fixed" && scopeSlot === sourceSlot)
      prototypeIds.add(node.id);
  }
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
    const scopeSlot = memberSlotOfScope(node.properties.templateScope);
    if (
      ((value?.kind === "asset" && value.slot > 0) ||
        (value?.kind === "fixed" && !!scopeSlot && scopeSlot > 0)) &&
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
  });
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

const materializeMemberRepeat = (
  input: GraphDocument,
  rules: TemplateRepeatRule[],
  layout: TemplateMemberLayout | undefined,
  added: Set<string>,
) => {
  if (layout?.mode !== "repeat") return { graph: input, repeatRules: rules };
  const prepared = prepareMemberRepeatTemplate(input, rules, layout);
  const graph = prepared.graph;
  const memberLayout = prepared.memberLayout as Extract<
    TemplateMemberLayout,
    { mode: "repeat" }
  >;
  const prototype = graph.nodes.find(
    (node) => node.id === memberLayout.prototypeGroupId,
  )!;
  const prototypeIds = collectGroupNodeIds(graph, prototype.id);
  for (const node of graph.nodes) {
    const scopeSlot = memberSlotOfScope(node.properties.templateScope);
    if (binding(node)?.kind === "fixed" && scopeSlot === 1)
      prototypeIds.add(node.id);
  }
  const sourceNodes = graph.nodes.filter((node) => prototypeIds.has(node.id));
  const sourceRules = prepared.repeatRules.filter((rule) => rule.slot === 1);
  const team = graph.nodes.find(
    (node) =>
      node.type === "dynamic-group" &&
      (binding(node)?.kind === "team" ||
        getDynamicGroupChildIds(node).includes(prototype.id)),
  );
  const repeatRules = cloneTemplateValue(prepared.repeatRules);
  for (let slot = 2; slot < 6; slot++) {
    const ids = new Map(
      sourceNodes.map((node) => [node.id, crypto.randomUUID()]),
    );
    const groupId = ids.get(prototype.id)!;
    const shift =
      layout.direction === "horizontal"
        ? {
            x: (prototype.properties.style.width + layout.gap) * (slot - 1),
            y: 0,
          }
        : {
            x: 0,
            y: (prototype.properties.style.height + layout.gap) * (slot - 1),
          };
    const copies = sourceNodes.map((source) => {
      const node = cloneTemplateValue(source);
      node.id = ids.get(source.id)!;
      node.x = (source.x || 0) + shift.x;
      node.y = (source.y || 0) + shift.y;
      node.children = (node.children || []).map((id) => ids.get(id) || id);
      if (node.properties.children)
        node.properties.children = node.properties.children.map(
          (id) => ids.get(id) || id,
        );
      const value = binding(node);
      if (value?.kind === "asset" || value?.kind === "member")
        value.slot = slot;
      else if (value?.kind === "assetName")
        value.ownerId = ids.get(value.ownerId) || value.ownerId;
      const scope = node.properties.templateScope;
      if (scope?.kind === "member" || scope?.kind === "resource")
        scope.slot = slot;
      if (node.properties.meta?.groupId === prototype.id)
        node.properties.meta.groupId = groupId;
      if (node.properties.meta?.assetNameOwnerId)
        node.properties.meta.assetNameOwnerId =
          ids.get(node.properties.meta.assetNameOwnerId) ||
          node.properties.meta.assetNameOwnerId;
      if (node.properties.assetName?.labelNodeId)
        node.properties.assetName.labelNodeId =
          ids.get(node.properties.assetName.labelNodeId) ||
          node.properties.assetName.labelNodeId;
      added.add(node.id);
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
): { graph: GraphDocument; warnings: string[] } => {
  const checked = validateTeamTemplate(template);
  const added = new Set<string>();
  const materialized = materializeMemberRepeat(
    cloneTemplateValue(checked.graph),
    checked.repeatRules,
    checked.memberLayout,
    added,
  );
  const graph = materialized.graph;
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
      if (existing.has(index)) continue;
      const node = cloneTemplateValue(prototype);
      node.id = crypto.randomUUID();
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
      if (p.meta?.assetNameOwnerId) replaceTemplateText(node, "");
      p.meta = { ...p.meta, visible: false };
      continue;
    }
    if (b.kind === "fixed" || b.kind === "assetName") continue;
    let visible = true;
    if (b.kind === "asset") {
      const member = data.members[b.slot];
      const asset =
        b.role === "main" ? member?.main : member?.[b.role]?.[b.index];
      visible = !!member?.occupied && !!asset;
      p.selectedAsset = visible ? cloneTemplateValue(asset!) : null;
      if (p.assetName)
        p.assetName.lastSyncedAssetName = visible ? asset?.name || "" : "";
    } else if (b.kind === "text") {
      const value = data[b.field];
      replaceTemplateText(node, value);
      visible = !!value;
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
    node.properties.meta = {
      ...node.properties.meta,
      visible:
        node.properties.meta?.visible !== false &&
        isScopeVisible(node.properties.templateScope, data),
    };
  }
  for (const node of graph.nodes) {
    const b = binding(node);
    if (b?.kind !== "assetName") continue;
    const owner = graph.nodes.find((item) => item.id === b.ownerId)!;
    replaceTemplateText(node, owner.properties.selectedAsset?.name || "");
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
  expandTemplateGroupBounds(graph);
  const result = remapTemplateGraph(graph);
  validateTemplateGraph(result);
  return { graph: result, warnings };
};
