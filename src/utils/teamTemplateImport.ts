import type { GraphNode, RootDocument } from "@/ts/schema";
import { normalizePropertiesWithStyle } from "@/ts/nodeStyle";
import {
  normalizeGraphRawDataSchema,
  getDynamicGroupChildIds,
} from "@/utils/graphSchema";
import type { TeamTemplateImport, TemplateAsset } from "@/types/teamTemplate";
import { resolveTeamCodeFormation } from "@/utils/teamCodeProjection";
import { cloneTemplateValue, graphAsRoot } from "@/utils/teamTemplate";

const adaptDecodedFormation = (
  source: Record<string, any>,
  teamCode: string,
): TeamTemplateImport => {
  const formation = resolveTeamCodeFormation(source);
  const root = graphAsRoot({ nodes: [], edges: [] }, formation.teamName);
  const fileId = crypto.randomUUID();
  root.fileList[0].id = fileId;
  root.activeFileId = fileId;
  const now = Date.now();
  return {
    root: {
      ...root,
      fileList: root.fileList.map((file) => ({
        ...file,
        createdAt: now,
        updatedAt: now,
      })),
    },
    data: { ...formation, teamCode },
  };
};

const plainText = (node?: GraphNode) => {
  const text = node?.properties.text;
  if (!text) return "";
  if (!text.rich) return text.content;
  const host = document.createElement("div");
  host.innerHTML = text.content;
  return host.textContent || "";
};

/** Only this adapter knows the legacy API projection's node ordering. */
export const adaptTeamCodeDocument = (
  input: unknown,
  teamCode: string,
): TeamTemplateImport => {
  const source = cloneTemplateValue(input) as Record<string, any>;
  if (source?.formation) return adaptDecodedFormation(source, teamCode);
  const slotCount = source?.slotCount;
  if (
    !source ||
    !Array.isArray(source.fileList) ||
    source.fileList.length !== 1 ||
    !Array.isArray(source.entities) ||
    (slotCount !== 6 && slotCount !== 7) ||
    source.entities.length !== slotCount
  ) {
    throw new Error(
      slotCount === 7
        ? "当前 API 的七槽位阵容显示数据不完整，暂不支持导入"
        : "阵容码响应缺少完整的成员槽位数据，请检查 decode 接口版本",
    );
  }
  if (
    source.entities.some(
      (entity: any, slot: number) =>
        entity.index !== slot ||
        entity.kind !== (slot === 0 ? "onmyoji" : "shikigami") ||
        typeof entity.occupied !== "boolean",
    )
  )
    throw new Error("阵容码成员顺序或类型无效");
  const file = source.fileList[0];
  const graph = normalizeGraphRawDataSchema(file.graphRawData);
  graph.nodes.forEach((node) => {
    node.properties = normalizePropertiesWithStyle(node.properties);
  });
  const members: TeamTemplateImport["data"]["members"] = [];
  let slot = -1;
  const mainIds = new Map<string, number>();
  for (const node of graph.nodes as GraphNode[]) {
    if (node.type !== "assetSelector") continue;
    const p = node.properties;
    const library = p.assetLibrary;
    if (library === "onmyoji" || library === "shikigami") {
      slot++;
      if (
        slot >= slotCount ||
        library !== (slot === 0 ? "onmyoji" : "shikigami")
      )
        throw new Error("阵容码画布成员结构不匹配");
      mainIds.set(node.id, slot);
      members.push({
        occupied: source.entities[slot].occupied,
        main: p.selectedAsset as TemplateAsset,
        yuhun: [],
        skill: [],
      });
      p.templateBinding = { kind: "asset", slot, role: "main", index: 0 };
    } else {
      const role =
        library === "yuhun"
          ? "yuhun"
          : library === "onmyojiSkill"
            ? "skill"
            : null;
      if (
        !role ||
        slot < 0 ||
        (slot === 0) !== (role === "skill") ||
        !p.selectedAsset
      )
        throw new Error("阵容码御魂或技能归属无法识别");
      p.templateBinding = {
        kind: "asset",
        slot,
        role,
        index: members[slot][role].length,
      };
      members[slot][role].push(p.selectedAsset);
    }
    p.meta = { ...p.meta, visible: source.entities[slot].occupied };
    if (!source.entities[slot].occupied) p.selectedAsset = null;
  }
  if (members.length !== slotCount)
    throw new Error("阵容码画布缺少成员，已停止导入");
  const texts = graph.nodes.filter(
    (node) =>
      node.type === "textNode" && !node.properties.meta?.assetNameOwnerId,
  );
  if (texts.length < 1 || texts.length > 2)
    throw new Error("阵容码标题或说明结构不匹配");
  texts[0].properties.templateBinding = { kind: "text", field: "teamName" };
  if (texts[1])
    texts[1].properties.templateBinding = {
      kind: "text",
      field: "teamDescription",
    };
  for (const node of graph.nodes.filter(
    (node) => node.type === "dynamic-group",
  )) {
    const child = getDynamicGroupChildIds(node).find((id) => mainIds.has(id));
    node.properties.templateBinding = child
      ? { kind: "member", slot: mainIds.get(child)! }
      : { kind: "team" };
  }
  file.graphRawData = graph;
  const root = source as unknown as RootDocument;
  return {
    root,
    data: {
      teamName: plainText(texts[0]) || source.teamName || file.name,
      teamDescription: plainText(texts[1]),
      teamCode,
      members,
    },
  };
};
