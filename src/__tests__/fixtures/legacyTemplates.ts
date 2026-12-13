import type { GraphDocument, GraphNode } from "@/ts/schema";
import { normalizeNodeStyle } from "@/ts/nodeStyle";
import {
  getAssetDataSource,
  isAssetCatalogLoaded,
} from "@/configs/assetCatalog";
import type { AssetLibraryId } from "@/types/assets";
import type {
  TeamTemplate,
  TemplateAsset,
  TemplateBinding,
  TemplateMemberField,
} from "@/types/teamTemplate";
import { createBriefTemplate } from "./briefTemplate";
import { captureTeamTemplate } from "@/utils/teamTemplate";

// Legacy v1 documents used to exercise importing, editing and recapturing
// existing layouts. These fixtures are never registered in the application.
const createReferenceGuideTemplate = (slotCount: 6 | 7): TeamTemplate => {
  const graph: GraphDocument = { nodes: [], edges: [] };
  const ink = "#192333";
  const navy = "#455f86";
  const blue = "#344f9a";
  const border = "#afbed4";
  const transparentShadow = { color: "transparent" };
  const addVector = (
    id: string,
    x: number,
    y: number,
    width: number,
    height: number,
    style: Parameters<typeof normalizeNodeStyle>[0],
    zIndex: number,
    vector: GraphNode["properties"]["vector"] = {
      kind: "rect",
      tileWidth: width,
      tileHeight: height,
      fill: "transparent",
      stroke: "transparent",
      strokeWidth: 0,
    },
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
        style: normalizeNodeStyle({
          width,
          height,
          fill: "transparent",
          stroke: "transparent",
          strokeWidth: 0,
          radius: 0,
          shadow: transparentShadow,
          ...style,
        }),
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
    templateBinding: TemplateBinding = { kind: "fixed" },
  ): GraphNode => {
    const node: GraphNode = {
      id,
      type: "textNode",
      x,
      y,
      zIndex: 10,
      properties: {
        templateBinding,
        text: { content, rich: false },
        meta: { visible: true },
        style: normalizeNodeStyle({
          width,
          height,
          fill: "transparent",
          stroke: "transparent",
          strokeWidth: 0,
          radius: 0,
          shadow: transparentShadow,
          ...style,
          textStyle: {
            color: ink,
            fontFamily:
              'system-ui, "PingFang SC", "Microsoft YaHei", sans-serif',
            lineHeight: 1.15,
            ...style?.textStyle,
          },
        }),
      },
    };
    graph.nodes.push(node);
    return node;
  };

  addVector("guide-grid", 526, 451, 1052, 902, { fill: "#ffffff" }, -30000, {
    kind: "path",
    tileWidth: 30,
    tileHeight: 30,
    path: "M 0 0.5 H 30 M 0.5 0 V 30",
    fill: "none",
    stroke: "#e9eef6",
    strokeWidth: 1,
  });
  const panel = {
    fill: "#ffffff",
    stroke: border,
    strokeWidth: 2,
    radius: 14,
  };
  addVector("guide-main-bg", 526, 451, 1000, 850, panel, -20000);
  addVector("guide-title-accent", 55, 77, 5, 46, { fill: blue, radius: 3 }, -1);
  addText(
    "title",
    "阵容名称",
    534,
    77,
    930,
    65,
    { textStyle: { fontSize: 44, fontWeight: 820, lineHeight: 1.04 } },
    { kind: "text", field: "teamName" },
  );
  addVector("guide-title-rule", 526, 139, 934, 2, { fill: "#dce4ef" }, -1);
  addText("guide-section", "阵容配置", 131, 187, 144, 41, {
    fill: navy,
    radius: 8,
    textStyle: {
      color: "#ffffff",
      fontSize: 20,
      fontWeight: 750,
      align: "center",
    },
  });
  addVector(
    "guide-separator",
    slotCount === 7 ? 190 : 212,
    282,
    1,
    118,
    { fill: "#dce4ef" },
    -1,
  );

  const columns =
    slotCount === 7
      ? [123, 257, 391, 525, 659, 793, 927]
      : [134, 291, 448, 605, 762, 919];
  const memberGroupIds: string[] = [];
  columns.forEach((x, slot) => {
    const groupId = `guide-member-${slot}`;
    const library = slot === 0 ? "onmyoji" : "shikigami";
    const name = slot === 0 ? "阴阳师" : `式神 ${slot}`;
    const previewAsset = isAssetCatalogLoaded()
      ? getAssetDataSource(library, "zh")[slot]
      : undefined;
    const selectedAsset = previewAsset
      ? { ...previewAsset, assetId: String(previewAsset.id) }
      : ({
          assetId: `guide-${library}-${slot}`,
          library,
          name,
          avatar: "",
        } satisfies TemplateAsset);
    const portraitId = `guide-main-${slot}`;
    const labelId = `guide-label-${portraitId}`;
    const portraitY = 270;
    const portraitSize = 108;
    const labelY = 322;
    graph.nodes.push({
      id: portraitId,
      type: "assetSelector",
      x,
      y: portraitY,
      zIndex: 1,
      properties: {
        templateBinding: { kind: "asset", slot, role: "main", index: 0 },
        assetLibrary: library,
        selectedAsset,
        meta: { visible: true, groupId },
        assetName: {
          visible: true,
          labelNodeId: labelId,
          offsetX: 0,
          offsetY: labelY - portraitY - portraitSize / 2,
          lastSyncedAssetName: selectedAsset.name,
        },
        style: normalizeNodeStyle({
          width: portraitSize,
          height: portraitSize,
          fill: "#f0f3fa",
          stroke: border,
          strokeWidth: 2,
          radius: portraitSize / 2,
          shadow: transparentShadow,
        }),
      },
    });
    const label = addText(
      labelId,
      selectedAsset.name,
      x,
      labelY,
      slotCount === 7 ? 124 : 144,
      34,
      {
        fill: "#252f45",
        radius: 7,
        textStyle: {
          color: "#ffffff",
          fontSize: 15,
          fontWeight: 740,
          align: "center",
        },
      },
      { kind: "assetName", ownerId: portraitId },
    );
    label.properties.meta = {
      visible: true,
      groupId,
      assetNameOwnerId: portraitId,
    };

    const childIds = [portraitId, labelId];
    const addField = (
      field: TemplateMemberField,
      content: string,
      top: number,
      height: number,
      style: Parameters<typeof normalizeNodeStyle>[0],
    ) => {
      const node = addText(
        `guide-${field}-${slot}`,
        content,
        x,
        top + height / 2,
        slotCount === 7 ? 128 : 146,
        height,
        {
          ...style,
          textStyle: { align: "center", fontSize: 15, ...style?.textStyle },
        },
        { kind: "memberText", slot, field },
      );
      node.properties.meta = { visible: true, groupId };
      childIds.push(node.id);
    };
    const upper = {
      fill: navy,
      radius: 8,
      textStyle: { color: "#ffffff", fontWeight: 700, lineHeight: 1.24 },
    };
    if (slot === 0) {
      addField("skills", "技能名称", 350, 112, upper);
    } else {
      addField("sets", "御魂套装", 350, 72, {
        ...upper,
        radius: [8, 8, 2, 2],
      });
      addField("mainStats", "二四六主属性", 424, 52, {
        fill: "#5a7094",
        radius: [2, 2, 8, 8],
        textStyle: { color: "#ffffff", fontSize: 14, fontWeight: 650 },
      });
      addField("metric", "面板指标", 484, 49, {
        fill: "#efedf8",
        radius: 7,
        textStyle: { color: "#564386", fontWeight: 700 },
      });
      addField("speed", "速度", 538, 35, {
        textStyle: { color: blue, fontSize: 14, fontWeight: 760 },
      });
      addField("highestStat", "全队最高属性", 573, 34, {
        textStyle: { color: "#584281", fontWeight: 670 },
      });
      addField("bonus", "计算加成", 698, 76, {
        textStyle: { color: navy, fontSize: 13, lineHeight: 1.14 },
      });
      addField("ranges", "属性范围", 607, 91, {
        textStyle: { color: "#4e607a", fontSize: 13, lineHeight: 1.14 },
      });
    }
    graph.nodes.push({
      id: groupId,
      type: "dynamic-group",
      x,
      y: 498,
      zIndex: -10000 + slot,
      children: childIds,
      properties: {
        children: childIds,
        templateBinding: { kind: "member", slot },
        meta: { visible: true, groupId: "guide-team" },
        groupMeta: {
          version: 1,
          groupKind: "shikigami",
          groupName: name,
          ruleEnabled: slot !== 0,
          ruleScope: ["shikigami-yuhun", "shikigami-shikigami"],
        },
        style: normalizeNodeStyle({
          width: slotCount === 7 ? 132 : 154,
          height: 559,
          fill: "transparent",
          stroke: "transparent",
          strokeWidth: 0,
          shadow: transparentShadow,
        }),
      },
    });
    memberGroupIds.push(groupId);
  });

  addText(
    "description",
    "阵容说明",
    526,
    818,
    932,
    92,
    {
      fill: "#f5f7fc",
      radius: 8,
      textStyle: { color: ink, fontSize: 17, lineHeight: 1.22 },
    },
    { kind: "text", field: "teamDescription" },
  );
  graph.nodes.push({
    id: "guide-team",
    type: "dynamic-group",
    x: 526,
    y: 498,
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
        width: 966,
        height: 570,
        fill: "transparent",
        stroke: "transparent",
        shadow: transparentShadow,
      }),
    },
  });
  return captureTeamTemplate(
    "参考图 · 攻略卡片",
    graph,
    [],
    "builtin-guide-card",
  );
};

export const createLegacyTemplates = (slotCount: 6 | 7 = 6): TeamTemplate[] => {
  const variants = [
    { id: "classic", name: "经典", size: 180, gap: 260 },
    { id: "compact", name: "紧凑横排", size: 120, gap: 184 },
    { id: "cards", name: "纵向卡片", size: 110, gap: 190 },
  ];
  const standardTemplates = variants.map((variant) => {
    const graph: GraphDocument = { nodes: [], edges: [] };
    const cards = variant.id === "cards";
    const extra = (slotCount - 6) * variant.gap;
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
      classic ? 680 : cards ? 1380 + extra : 500,
      classic ? 860 : cards ? 600 : 1120,
      100,
      24,
      { kind: "text", field: "teamDescription" },
    );
    const memberGroupIds: string[] = [];
    for (let slot = 0; slot < slotCount; slot++) {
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
            vector: {
              kind: "rect",
              tileWidth: 620,
              tileHeight: 180,
              fill: "transparent",
              stroke: "transparent",
              strokeWidth: 0,
            },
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
      x: cards ? 350 : (classic ? 970 : 610) + extra / 2,
      y: cards ? 710 + extra / 2 : classic ? 530 : 300,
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
          width: cards ? 660 : (classic ? 1560 : 1130) + extra,
          height: cards ? 1170 + extra : classic ? 300 : 420,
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
  const guide = createReferenceGuideTemplate(slotCount);
  return [...standardTemplates, guide, createBriefTemplate(guide)];
};
