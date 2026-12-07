import type { GraphDocument, GraphNode } from "@/ts/schema";
import { normalizeNodeStyle } from "@/ts/nodeStyle";
import {
  getAssetDataSource,
  isAssetCatalogLoaded,
} from "@/configs/assetCatalog";
import type { AssetLibraryId } from "@/types/assets";
import type {
  TeamTemplate,
  TemplateBinding,
  TemplateRepeatRule,
} from "@/types/teamTemplate";
import { captureTeamTemplate } from "@/utils/teamTemplate";

export const DEFAULT_TEAM_TEMPLATE_ID = "builtin-classic";
export const BUILTIN_TEAM_TEMPLATE_IDS = [
  "builtin-classic",
  "builtin-compact",
  "builtin-cards",
  "builtin-guide-card",
] as const;
export const isBuiltinTeamTemplate = (id: string) =>
  (BUILTIN_TEAM_TEMPLATE_IDS as readonly string[]).includes(id);

const referenceQrSvg = (): string => {
  const size = 21;
  const modules: string[] = [];
  const reserved = (x: number, y: number) => {
    const inFinder = (originX: number, originY: number) =>
      x >= originX && x < originX + 7 && y >= originY && y < originY + 7;
    return inFinder(0, 0) || inFinder(size - 7, 0) || inFinder(0, size - 7);
  };
  const finder = (x: number, y: number) => {
    const origins = [
      [0, 0],
      [size - 7, 0],
      [0, size - 7],
    ] as const;
    return origins.some(([originX, originY]) => {
      if (x < originX || x >= originX + 7 || y < originY || y >= originY + 7)
        return false;
      const edge =
        x === originX ||
        x === originX + 6 ||
        y === originY ||
        y === originY + 6;
      const center =
        x >= originX + 2 &&
        x <= originX + 4 &&
        y >= originY + 2 &&
        y <= originY + 4;
      return edge || center;
    });
  };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (finder(x, y) || (!reserved(x, y) && (x * 13 + y * 7 + x * y) % 5 < 2))
        modules.push(`<rect x="${x}" y="${y}" width="1" height="1" />`);
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges"><rect width="${size}" height="${size}" fill="#fff"/> <g fill="#111">${modules.join("")}</g></svg>`;
};

const createReferenceGuideTemplate = (): TeamTemplate => {
  const graph: GraphDocument = { nodes: [], edges: [] };
  const navy = "#536c9d";
  const deepNavy = "#2f4b7b";
  const mutedNavy = "#91a2c1";
  const addVector = (
    id: string,
    x: number,
    y: number,
    width: number,
    height: number,
    style: Parameters<typeof normalizeNodeStyle>[0],
    vector: GraphNode["properties"]["vector"],
    zIndex: number,
  ) => {
    graph.nodes.push({
      id,
      type: "vectorNode",
      x,
      y,
      zIndex,
      properties: {
        templateBinding: { kind: "fixed" },
        vector,
        style: normalizeNodeStyle({ width, height, ...style }),
      },
    });
  };
  const addText = (
    id: string,
    content: string,
    x: number,
    y: number,
    width: number,
    height: number,
    style: Parameters<typeof normalizeNodeStyle>[0],
    templateBinding: TemplateBinding,
    zIndex = 10,
  ) => {
    const node: GraphNode = {
      id,
      type: "textNode",
      x,
      y,
      zIndex,
      properties: {
        templateBinding,
        text: { content, rich: false },
        meta: { visible: true },
        style: normalizeNodeStyle({ width, height, ...style }),
      },
    };
    graph.nodes.push(node);
    return node;
  };
  const sampleAsset = (
    library: AssetLibraryId,
    index: number,
    fallbackName: string,
  ) => {
    const sample = isAssetCatalogLoaded()
      ? getAssetDataSource(library, "zh")[index]
      : null;
    return sample
      ? { ...sample, assetId: String(sample.id) }
      : {
          assetId: `guide-${library}-${index}`,
          library,
          name: fallbackName,
          avatar: "",
        };
  };
  const addAssetName = (
    owner: GraphNode,
    content: string,
    x: number,
    y: number,
    width: number,
    height: number,
    style: Parameters<typeof normalizeNodeStyle>[0],
    zIndex = 8,
  ) => {
    const label = addText(
      `guide-label-${owner.id}`,
      content,
      x,
      y,
      width,
      height,
      style,
      { kind: "assetName", ownerId: owner.id },
      zIndex,
    );
    label.properties.meta = {
      ...label.properties.meta,
      assetNameOwnerId: owner.id,
    };
    owner.properties.assetName = {
      visible: true,
      labelNodeId: label.id,
      offsetX: x - (owner.x ?? 0),
      offsetY: y - (owner.y ?? 0),
      lastSyncedAssetName: content,
    };
    return label;
  };

  addVector(
    "guide-background",
    564,
    308,
    1128,
    616,
    {
      fill: "#ffffff",
      stroke: "#edf1f7",
      strokeWidth: 1,
      shadow: { color: "rgba(49, 76, 122, 0.08)", blur: 10, offsetY: 2 },
    },
    { kind: "rect", tileWidth: 1128, tileHeight: 616, fill: "#ffffff" },
    -30000,
  );
  addVector(
    "guide-title-bg",
    168,
    44,
    208,
    48,
    {
      fill: navy,
      stroke: deepNavy,
      strokeWidth: 1,
      radius: 12,
      shadow: { color: "rgba(32, 54, 92, 0.2)", blur: 3, offsetY: 1 },
    },
    { kind: "rect", tileWidth: 208, tileHeight: 48, fill: navy },
    -20000,
  );
  addText(
    "title",
    "1~4 7s1层",
    168,
    44,
    192,
    42,
    {
      fill: "transparent",
      stroke: "transparent",
      textStyle: {
        color: "#ffffff",
        fontFamily: "Arial, system-ui, sans-serif",
        fontSize: 25,
        fontWeight: 800,
        lineHeight: 1.1,
        align: "center",
        verticalAlign: "middle",
        padding: [4, 4, 4, 4],
      },
    },
    { kind: "text", field: "teamName" },
    5,
  );
  addVector(
    "guide-separator",
    232,
    196,
    2,
    176,
    { fill: mutedNavy, stroke: "transparent", strokeWidth: 0 },
    { kind: "rect", tileWidth: 2, tileHeight: 176, fill: mutedNavy },
    -50,
  );
  const columns = [138, 326, 494, 662, 830, 998];
  const memberGroupIds: string[] = [];
  const repeatRules: TemplateRepeatRule[] = [];
  for (let slot = 0; slot < 6; slot++) {
    const x = columns[slot];
    const groupId = `guide-member-${slot}`;
    const childIds: string[] = [];
    const main = {
      id: `guide-main-${slot}`,
      type: "assetSelector",
      x,
      y: 143,
      zIndex: 1,
      properties: {
        templateBinding: {
          kind: "asset",
          slot,
          role: "main",
          index: 0,
        } as TemplateBinding,
        assetLibrary: slot === 0 ? "onmyoji" : "shikigami",
        selectedAsset: sampleAsset(
          slot === 0 ? "onmyoji" : "shikigami",
          slot,
          slot === 0 ? "阴阳师" : `式神 ${slot}`,
        ),
        meta: { visible: true, groupId },
        assetName: {
          visible: true,
          labelNodeId: null,
          offsetX: 0,
          offsetY: 80,
        },
        style: normalizeNodeStyle({
          width: 122,
          height: 122,
          fill: "#ffffff",
          stroke: deepNavy,
          strokeWidth: 1.5,
          radius: 200,
          shadow: { color: "rgba(36, 60, 100, 0.16)", blur: 3, offsetY: 1 },
        }),
      },
    } as GraphNode;
    graph.nodes.push(main);
    childIds.push(main.id);
    const mainLabel = addAssetName(
      main,
      main.properties.selectedAsset?.name ||
        (slot === 0 ? "阴阳师" : `式神 ${slot}`),
      x,
      211,
      146,
      28,
      {
        fill: "#303030",
        stroke: "transparent",
        radius: 3,
        textStyle: {
          color: "#ffffff",
          fontSize: 15,
          fontWeight: 700,
          align: "center",
          verticalAlign: "middle",
          padding: [2, 3, 2, 3],
        },
      },
    );
    mainLabel.properties.meta!.groupId = groupId;
    childIds.push(mainLabel.id);

    const roles =
      slot === 0 ? (["skill"] as const) : (["yuhun", "yuhun"] as const);
    roles.forEach((role, roleIndex) => {
      const width = slot === 0 ? 146 : 68;
      const offset = slot === 0 ? 0 : roleIndex === 0 ? -38 : 38;
      const node = {
        id: `guide-${role}-${slot}-${roleIndex}`,
        type: "assetSelector",
        x: x + offset,
        y: 276,
        zIndex: 1,
        properties: {
          templateBinding: {
            kind: "asset",
            slot,
            role,
            index: roleIndex,
          } as TemplateBinding,
          assetLibrary: role === "skill" ? "onmyojiSkill" : "yuhun",
          selectedAsset: sampleAsset(
            role === "skill" ? "onmyojiSkill" : "yuhun",
            slot + roleIndex,
            role === "skill"
              ? `技能 ${roleIndex + 1}`
              : `御魂 ${roleIndex + 1}`,
          ),
          meta: { visible: true, groupId },
          assetName: {
            visible: true,
            labelNodeId: null,
            offsetX: 0,
            offsetY: 0,
          },
          style: normalizeNodeStyle({
            width,
            height: 86,
            fill: navy,
            stroke: "#ffffff",
            strokeWidth: 1,
            radius: 9,
            shadow: { color: "rgba(36, 60, 100, 0.12)", blur: 2, offsetY: 1 },
            textStyle: {
              color: "#ffffff",
              fontSize: slot === 0 ? 15 : 11,
              align: "center",
              verticalAlign: "middle",
            },
          }),
        },
      } as GraphNode;
      graph.nodes.push(node);
      childIds.push(node.id);
      const label = addAssetName(
        node,
        node.properties.selectedAsset?.name ||
          (role === "skill"
            ? `技能 ${roleIndex + 1}`
            : `御魂 ${roleIndex + 1}`),
        x + offset,
        276,
        width - 8,
        80,
        {
          fill: "transparent",
          stroke: "transparent",
          textStyle: {
            color: "#ffffff",
            fontSize: slot === 0 ? 16 : 11,
            fontWeight: 700,
            lineHeight: 1.2,
            align: "center",
            verticalAlign: "middle",
            padding: [4, 3, 4, 3],
          },
        },
        9,
      );
      label.properties.meta!.groupId = groupId;
      childIds.push(label.id);
    });
    const secondaryNodes = graph.nodes.filter(
      (node) => childIds.includes(node.id) && node.type === "assetSelector",
    );
    for (const secondary of secondaryNodes) {
      const b = secondary.properties.templateBinding;
      if (b?.kind !== "asset" || b.role === "main") continue;
      const matchingNodes = secondaryNodes.filter((node) => {
        const other = node.properties.templateBinding;
        return (
          other?.kind === "asset" &&
          other.slot === b.slot &&
          other.role === b.role
        );
      });
      const last = matchingNodes[matchingNodes.length - 1];
      if (secondary.id !== last?.id) continue;
      repeatRules.push({
        slot,
        role: b.role,
        prototypeNodeId: secondary.id,
        stepX: slot === 0 ? 158 : 76,
        stepY: 0,
      });
    }
    graph.nodes.push({
      id: groupId,
      type: "dynamic-group",
      x,
      y: 224,
      zIndex: -10000 + slot,
      children: childIds,
      properties: {
        children: childIds,
        templateBinding: { kind: "member", slot },
        meta: { visible: true, groupId: "guide-team" },
        groupMeta: {
          version: 1,
          groupKind: "shikigami",
          groupName: slot === 0 ? "阴阳师" : `式神 ${slot}`,
          ruleEnabled: slot !== 0,
          ruleScope: ["shikigami-yuhun", "shikigami-shikigami"],
        },
        style: normalizeNodeStyle({
          width: 162,
          height: 236,
          fill: "transparent",
          stroke: "transparent",
          strokeWidth: 0,
          shadow: { color: "transparent" },
        }),
      },
    });
    memberGroupIds.push(groupId);
  }
  addText(
    "description",
    "◆ 配速：茨 >170 > 其它\n◆ 配置：茨·祢面 1.61w+（额外属性填👉爆伤 +27）\n◆ 操作：1~4层👉全程“普攻中间小怪”\n◆ 注：2层 P2 不能触发灯笼鬼/古笼火被动，否则卡秒",
    402,
    420,
    690,
    180,
    {
      fill: "transparent",
      stroke: "transparent",
      textStyle: {
        color: "#30343b",
        fontFamily: "Arial, system-ui, sans-serif",
        fontSize: 18,
        fontWeight: 600,
        lineHeight: 1.55,
        align: "left",
        verticalAlign: "top",
        padding: [2, 4, 2, 4],
      },
    },
    { kind: "text", field: "teamDescription" },
    4,
  );
  addVector(
    "guide-qr-frame",
    950,
    450,
    238,
    220,
    {
      fill: "#ffffff",
      stroke: "#93a9c7",
      strokeWidth: 3,
      radius: 4,
      shadow: { color: "rgba(36, 60, 100, 0.2)", blur: 5, offsetY: 2 },
    },
    { kind: "rect", tileWidth: 238, tileHeight: 220, fill: "#ffffff" },
    -20,
  );
  addVector(
    "guide-qr",
    950,
    445,
    174,
    174,
    { fill: "#ffffff", stroke: "transparent", strokeWidth: 0 },
    {
      kind: "svg",
      tileWidth: 174,
      tileHeight: 174,
      svgContent: referenceQrSvg(),
    },
    0,
  );
  addText(
    "guide-qr-label",
    "阵容码",
    950,
    553,
    174,
    26,
    {
      fill: "transparent",
      stroke: "transparent",
      textStyle: {
        color: deepNavy,
        fontSize: 14,
        fontWeight: 700,
        align: "center",
        verticalAlign: "middle",
      },
    },
    { kind: "fixed" },
    2,
  );
  graph.nodes.push({
    id: "guide-team",
    type: "dynamic-group",
    x: 564,
    y: 222,
    zIndex: -20000,
    children: memberGroupIds,
    properties: {
      children: memberGroupIds,
      templateBinding: { kind: "team" },
      groupMeta: {
        version: 1,
        groupKind: "team",
        groupName: "阵容",
        ruleEnabled: false,
        ruleScope: ["team-shikigami", "team-yuhun", "team-shikigami-yuhun"],
      },
      style: normalizeNodeStyle({
        width: 1128,
        height: 360,
        fill: "transparent",
        stroke: "transparent",
        shadow: { color: "transparent" },
      }),
    },
  });
  return captureTeamTemplate(
    "参考图 · 攻略卡片",
    graph,
    repeatRules,
    "builtin-guide-card",
  );
};

export const createBuiltinTeamTemplates = (): TeamTemplate[] => {
  const variants = [
    { id: "classic", name: "经典", size: 180, gap: 260 },
    { id: "compact", name: "紧凑横排", size: 120, gap: 184 },
    { id: "cards", name: "纵向卡片", size: 110, gap: 190 },
  ];
  const standardTemplates = variants.map((variant) => {
    const graph: GraphDocument = { nodes: [], edges: [] };
    const cards = variant.id === "cards";
    const classic = variant.id === "classic";
    const addText = (
      id: string,
      content: string,
      x: number,
      y: number,
      width: number,
      height: number,
      fontSize: number,
      b: TemplateBinding,
    ) => {
      const node: GraphNode = {
        id,
        type: "textNode",
        x,
        y,
        zIndex: 10,
        properties: {
          templateBinding: b,
          text: { rich: false, content },
          meta: { visible: true },
          style: normalizeNodeStyle({
            width,
            height,
            fill: "transparent",
            stroke: "transparent",
            shadow: { color: "transparent" },
            textStyle: {
              fontSize,
              color: "#303133",
              align: "left",
              fontWeight: id === "title" ? 700 : 400,
            },
          }),
        },
      };
      graph.nodes.push(node);
      return node;
    };
    addText(
      "title",
      "阵容名称",
      classic ? 644 : cards ? 360 : 620,
      classic ? 352 : 80,
      classic ? 860 : cards ? 600 : 1120,
      84,
      32,
      { kind: "text", field: "teamName" },
    );
    addText(
      "description",
      "阵容说明",
      classic ? 644 : cards ? 360 : 620,
      classic ? 680 : cards ? 1380 : 500,
      classic ? 860 : cards ? 600 : 1120,
      100,
      24,
      { kind: "text", field: "teamDescription" },
    );
    const memberGroupIds: string[] = [];
    for (let slot = 0; slot < 6; slot++) {
      const x = classic
        ? 320 + slot * 260
        : cards
          ? 150
          : 150 + slot * variant.gap;
      const y = classic ? 520 : cards ? 230 + slot * variant.gap : 220;
      const groupId = `member-${slot}`;
      const childIds: string[] = [];
      const asset = (
        id: string,
        library: AssetLibraryId,
        role: "main" | "skill" | "yuhun",
        index: number,
        ax: number,
        ay: number,
        width: number,
        height = width,
      ) => {
        const sample = isAssetCatalogLoaded()
          ? getAssetDataSource(library, "zh")[slot + index]
          : null;
        const selectedAsset = sample
          ? { ...sample, assetId: String(sample.id) }
          : {
              assetId: `sample-${id}`,
              library,
              name:
                role === "main"
                  ? slot === 0
                    ? "阴阳师"
                    : `式神 ${slot}`
                  : `${role === "skill" ? "技能" : "御魂"} ${index + 1}`,
              avatar: "",
            };
        const node: GraphNode = {
          id,
          type: "assetSelector",
          x: ax,
          y: ay,
          zIndex: 1,
          properties: {
            templateBinding: { kind: "asset", slot, role, index },
            assetLibrary: library,
            selectedAsset,
            meta: { visible: true, groupId },
            assetName: {
              visible: !classic,
              labelNodeId: null,
              offsetX: 0,
              offsetY: 20,
              lastSyncedAssetName: selectedAsset.name,
            },
            style: normalizeNodeStyle({
              width,
              height,
              fill: role === "main" ? "#ffffff" : "transparent",
              stroke: "#dcdfe6",
              strokeWidth:
                library === "onmyoji" || library === "onmyojiSkill" ? 1 : 0,
              radius:
                library === "shikigami"
                  ? 200
                  : library === "onmyojiSkill"
                    ? 100
                    : 4,
              shadow: { color: "transparent" },
            }),
          },
        };
        graph.nodes.push(node);
        childIds.push(id);
        if (!classic) {
          const label = addText(
            `label-${id}`,
            selectedAsset.name,
            ax,
            ay + height / 2 + 20,
            Math.max(width, 110),
            36,
            role === "main" ? 16 : 12,
            { kind: "assetName", ownerId: id },
          );
          label.properties.style.textStyle!.align = "center";
          label.properties.meta = {
            visible: true,
            assetNameOwnerId: id,
            groupId,
          };
          node.properties.assetName!.labelNodeId = label.id;
          childIds.push(label.id);
        }
      };
      asset(
        `main-${slot}`,
        slot === 0 ? "onmyoji" : "shikigami",
        "main",
        0,
        classic && slot === 0 ? x - 32 : x,
        classic && slot === 0 ? y + 7 : y,
        classic && slot === 0 ? 147 : variant.size,
      );
      for (let index = 0; index < 2; index++) {
        asset(
          `secondary-${slot}-${index}`,
          slot === 0 ? "onmyojiSkill" : "yuhun",
          slot === 0 ? "skill" : "yuhun",
          index,
          classic
            ? x + (slot === 0 ? index * 65 : 20 + index * 41)
            : cards
              ? x + 200 + index * 120
              : x - 42 + index * 84,
          classic ? y + 63 : cards ? y : y + 142,
          classic ? (slot === 0 ? 68 : 75) : 60,
          classic && slot === 0 ? 67 : classic ? 75 : 60,
        );
      }
      const width = cards ? 620 : classic ? 216 : 174;
      const height = cards ? 180 : classic ? 223 : 350;
      graph.nodes.push({
        id: groupId,
        type: "dynamic-group",
        x: cards ? 350 : x,
        y: classic ? y : cards ? y + 10 : y + 80,
        zIndex: -9999 + slot,
        children: childIds,
        properties: {
          children: childIds,
          templateBinding: { kind: "member", slot },
          meta: { visible: true, groupId: "team" },
          groupMeta: {
            version: 1,
            groupKind: "shikigami",
            groupName: slot ? `式神 ${slot}` : "阴阳师",
            ruleEnabled: false,
            ruleScope: ["shikigami-yuhun", "shikigami-shikigami"],
          },
          style: normalizeNodeStyle({
            width,
            height,
            fill: "transparent",
            stroke: "#c7ced9",
            strokeWidth: 1,
            radius: 8,
            shadow: { color: "transparent" },
          }),
        },
      });
      memberGroupIds.push(groupId);
      if (cards)
        graph.nodes.push({
          id: `card-${slot}`,
          type: "vectorNode",
          x: 350,
          y: y + 10,
          zIndex: -11000,
          properties: {
            templateBinding: { kind: "fixed" },
            vector: { kind: "rect", tileWidth: 620, tileHeight: 180 },
            style: normalizeNodeStyle({
              width: 620,
              height: 180,
              fill: "#f6f8fb",
              stroke: "#e4e7ed",
              radius: 16,
              shadow: { color: "transparent" },
            }),
          },
        });
    }
    graph.nodes.push({
      id: "team",
      type: "dynamic-group",
      x: cards ? 350 : classic ? 970 : 610,
      y: cards ? 710 : classic ? 530 : 300,
      zIndex: -10020,
      children: memberGroupIds,
      properties: {
        children: memberGroupIds,
        templateBinding: { kind: "team" },
        groupMeta: {
          version: 1,
          groupKind: "team",
          groupName: "阵容",
          ruleEnabled: false,
          ruleScope: ["team-shikigami", "team-yuhun", "team-shikigami-yuhun"],
        },
        style: normalizeNodeStyle({
          width: cards ? 660 : classic ? 1560 : 1130,
          height: cards ? 1170 : classic ? 300 : 420,
          fill: "transparent",
          stroke: "transparent",
          shadow: { color: "transparent" },
        }),
      },
    });
    return captureTeamTemplate(
      variant.name,
      graph,
      undefined,
      `builtin-${variant.id}`,
    );
  });
  return [...standardTemplates, createReferenceGuideTemplate()];
};
