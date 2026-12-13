import type { GraphDocument, GraphNode, NodeStyle } from "@/ts/schema";
import { normalizeNodeStyle } from "@/ts/nodeStyle";
import type { TeamTemplate, TemplateBinding } from "@/types/teamTemplate";
import { captureTeamTemplate, cloneTemplateValue } from "@/utils/teamTemplate";
import {
  getAssetDataSource,
  isAssetCatalogLoaded,
} from "@/configs/assetCatalog";

// A narrow reading order, made of ordinary editable Flow nodes. The reference
// template supplies member groups, asset labels and the original team binding.
export function createBriefTemplate(reference: TeamTemplate): TeamTemplate {
  const graph: GraphDocument = { nodes: [], edges: [] };
  const base = new Map(
    cloneTemplateValue(reference.graph.nodes).map((n) => [n.id, n]),
  );
  const ink = "#172d36",
    teal = "#08695f",
    muted = "#506574",
    red = "#ba481d";
  const font = '"PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
  const node = (
    name: string,
    type: string,
    x: number,
    y: number,
    w: number,
    h: number,
    z: number,
    style: Partial<NodeStyle>,
    templateBinding: TemplateBinding = { kind: "fixed" },
  ) => {
    const n: GraphNode = {
      id: "brief-" + graph.nodes.length,
      type,
      x,
      y,
      zIndex: z,
      properties: {
        templateBinding,
        meta: { name, visible: true },
        style: normalizeNodeStyle({
          width: w,
          height: h,
          fill: "transparent",
          stroke: "transparent",
          strokeWidth: 0,
          radius: 0,
          shadow: { color: "transparent" },
          ...style,
        }),
      },
    };
    graph.nodes.push(n);
    return n;
  };
  const box = (
    name: string,
    top: number,
    w: number,
    h: number,
    fill: string,
    z = -12,
  ) => {
    const n = node(name, "vectorNode", 480, top + h / 2, w, h, z, { fill });
    n.properties.vector = {
      kind: "rect",
      tileWidth: w,
      tileHeight: h,
      fill: "transparent",
      stroke: "transparent",
      strokeWidth: 0,
    };
    return n;
  };
  const text = (
    name: string,
    value: string,
    x: number,
    y: number,
    w: number,
    h: number,
    size: number,
    color: string,
    weight: number,
    binding?: TemplateBinding,
    align: "left" | "right" | "center" = "left",
  ) => {
    const n = node(
      name,
      "textNode",
      x + w / 2,
      y + h / 2,
      w,
      h,
      10,
      {
        textStyle: {
          fontSize: size,
          color,
          fontWeight: weight,
          lineHeight: 1.22,
          align,
          fontFamily: font,
        },
      },
      binding,
    );
    n.properties.text = { content: value, rich: false };
    return n;
  };
  const team = base.get("guide-team")!;
  const groupIds = team.properties.children!;
  const end = 332 + 152 * (groupIds.length - 1);
  box("速览底纸", 0, 960, end + 550, "#ffffff", -30000);
  box("题头标记", 0, 960, 10, teal);
  text("阵容名称", "阵容速览", 32, 27, 896, 89, 52, ink, 850, {
    kind: "text",
    field: "teamName",
  });
  box("配速底色", 128, 960, 82, "#e3f3ee");
  text("配速标题", "配速", 33, 139, 102, 58, 29, teal, 800);
  text("配速内容", "按阵容速度条件排列", 124, 137, 797, 64, 30, ink, 720, {
    kind: "guide",
    field: "speed",
  });
  const yuhun = isAssetCatalogLoaded() ? getAssetDataSource("yuhun", "zh") : [];
  for (const [slot, id] of groupIds.entries()) {
    const group = base.get(id)!;
    const portrait = base.get("guide-main-" + slot)!;
    const label = base.get("guide-label-guide-main-" + slot)!;
    const y = slot ? 332 + (slot - 1) * 152 : 218;
    const h = slot ? 152 : 114;
    const start = graph.nodes.length;
    const size = slot ? 116 : 88;
    portrait.x = 98;
    portrait.y = y + h / 2;
    Object.assign(portrait.properties.style, {
      width: size,
      height: size,
      stroke: "#d2e2de",
      radius: size / 2,
      fill: "#f3f8f7",
    });
    const labelW = 213;
    label.x = 170 + labelW / 2;
    label.y = y + (slot ? 46 : 60);
    Object.assign(label.properties.style, {
      width: labelW,
      height: 62,
      fill: "transparent",
      textStyle: {
        fontSize: slot ? 33 : 32,
        fontFamily: font,
        fontWeight: 780,
        color: ink,
        lineHeight: 1.16,
        align: "left",
      },
    });
    Object.assign(portrait.properties.assetName!, {
      offsetX: label.x - portrait.x,
      offsetY: label.y - portrait.y - size / 2,
    });
    graph.nodes.push(portrait, label);
    if (!slot) {
      text(
        "阴阳师技能",
        "阴阳师技能",
        390,
        y + 7,
        535,
        100,
        28,
        muted,
        590,
        { kind: "memberText", slot, field: "skills" },
        "right",
      );
    } else {
      for (const index of [0, 1]) {
        const d = index ? 42 : 50;
        const icon = node(
          "御魂角标",
          "assetSelector",
          index ? 249 : 201,
          y + 105,
          d,
          d,
          12,
          { radius: d / 2, fill: "#f5f8f8", stroke: "#c4d7d4", strokeWidth: 1 },
          { kind: "asset", slot, role: "yuhun", index },
        );
        const sample = yuhun.find(
          (a) => a.id === (index ? "300052" : "300083"),
        );
        icon.properties.assetLibrary = "yuhun";
        icon.properties.assetName = { visible: false };
        if (sample)
          icon.properties.selectedAsset = {
            ...sample,
            assetId: "yuhun:" + sample.id,
          };
      }
      text("御魂套装", "海荒", 273, y + 80, 110, 53, 26, teal, 760, {
        kind: "memberText",
        slot,
        field: "sets",
      });
      text("主属性", "攻/攻/暴伤", 390, y + 17, 307, 58, 29, ink, 680, {
        kind: "memberText",
        slot,
        field: "mainStats",
      });
      text(
        "速度条件",
        "速度 180–210",
        697,
        y + 17,
        228,
        58,
        26,
        teal,
        680,
        { kind: "memberText", slot, field: "speed" },
        "right",
      );
      text("面板指标", "输出", 390, y + 79, 200, 56, 26, muted, 670, {
        kind: "memberText",
        slot,
        field: "metric",
      });
      text("最高属性", "攻击最高", 590, y + 79, 185, 56, 26, red, 740, {
        kind: "memberText",
        slot,
        field: "highestStat",
      });
      text(
        "面板范围",
        "满暴",
        775,
        y + 79,
        150,
        56,
        27,
        red,
        760,
        { kind: "memberText", slot, field: "ranges" },
        "right",
      );
      const bonus = text(
        "计算加成",
        "计算加成",
        390,
        y + 128,
        535,
        49,
        23,
        muted,
        560,
        { kind: "memberText", slot, field: "bonus" },
      );
      bonus.properties.meta!.visible = false;
    }
    box("成员分隔", y + h - 2, 882, 2, "#e1e8e9");
    const children = graph.nodes.slice(start);
    for (const child of children) {
      child.properties.meta = { ...child.properties.meta, groupId: id };
      child.properties.templateScope = { kind: "member", slot };
    }
    group.children = group.properties.children = children.map((n) => n.id);
    group.x = 480;
    group.y = y + h / 2;
    Object.assign(group.properties.style, { width: 922, height: h });
    graph.nodes.push(group);
  }
  team.x = 480;
  team.y = (218 + end) / 2;
  Object.assign(team.properties.style, { width: 948, height: end - 218 });
  graph.nodes.push(team);
  text("全队要点标题", "全队要点", 32, end + 10, 310, 60, 31, teal, 780);
  text(
    "全队要点内容",
    "合并相同的面板条件",
    32,
    end + 72,
    896,
    62,
    27,
    ink,
    540,
    { kind: "guide", field: "summary" },
  );
  box("说明底色", end + 153, 960, 397, "#f1f5f6");
  text("备注标题", "阵容说明", 32, end + 173, 410, 60, 31, teal, 780);
  text("原码备注", "阵容码中的备注", 32, end + 230, 554, 126, 27, ink, 540, {
    kind: "text",
    field: "teamDescription",
  });
  text(
    "原码标题",
    "阵容码",
    614,
    end + 173,
    306,
    60,
    28,
    teal,
    760,
    undefined,
    "center",
  );
  const qr = node(
    "阵容原码",
    "imageNode",
    767,
    end + 381,
    300,
    300,
    8,
    { fill: "#ffffff" },
    { kind: "teamQr" },
  );
  qr.properties.image = { url: "", fit: "contain" };
  return captureTeamTemplate(
    "阵容速览",
    graph,
    [],
    "builtin-brief",
    { mode: "expanded" },
    { mode: "suggested", names: "short", suits: "both", details: "member" },
  );
}
