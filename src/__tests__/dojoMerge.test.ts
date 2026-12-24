import { describe, expect, it } from "vitest";
import type { GraphDocument, GraphNode } from "@/ts/schema";
import { mergeDojoGraph } from "@/utils/dojoMerge";

function label(
  id: string,
  x: number,
  y: number,
  content: string,
  entryId?: string,
): GraphNode {
  return {
    id,
    type: "textNode",
    x,
    y,
    width: 100,
    height: 30,
    zIndex: 10,
    properties: {
      style: {
        width: 100,
        height: 30,
        textStyle: { color: "navy", fontSize: 16 },
      },
      meta: { name: id, dojoEntryId: entryId },
      text: { content, rich: false },
    },
  };
}

const graph = (...nodes: GraphNode[]): GraphDocument => ({ nodes, edges: [] });

describe("重新排版道馆画布", () => {
  it("重排时把原始御魂图升级为素材选择器，保留位移及手动替换的图片", () => {
    const id = "dojo_team_config_member_0_sets_icon_0";
    const icon = label(id, 120, 100, "", "team");
    icon.type = "assetSelector";
    delete icon.properties.text;
    Object.assign(icon.properties, {
      assetLibrary: "yuhun",
      assetFit: "cover",
      assetName: { visible: false },
      selectedAsset: {
        id: "300019",
        assetId: "yuhun:300019",
        name: "火灵",
        library: "yuhun",
        avatar: "/fire.png",
      },
    });
    const saved = label(id, 137, 100, "", "team");
    saved.type = "imageNode";
    delete saved.properties.text;
    saved.properties.image = {
      url: "/fire.png",
      fit: "contain",
      effect: "still",
    };
    const next = graph({ ...icon, y: 240 });
    const upgrade = () =>
      mergeDojoGraph(graph(icon), graph(saved), next).nodes[0];
    const migrated = upgrade();
    expect(migrated).toMatchObject({
      type: "assetSelector",
      x: 137,
      y: 240,
      properties: {
        assetLibrary: "yuhun",
        selectedAsset: { assetId: "yuhun:300019" },
      },
    });
    expect(migrated.properties.image).toBeUndefined();
    saved.properties.image.url = "/custom.png";
    expect(upgrade()).toMatchObject({
      type: "imageNode",
      x: 137,
      y: 240,
      properties: { image: { url: "/custom.png" } },
    });
  });

  it("配装撑高只移动绑定页尾的附加内容，独立图层原地保留", () => {
    const footer = label("dojo_long_page_footer", 540, 400, "署名", "A");
    const caption = label("caption", 540, 280, "请单独扫码");
    caption.properties.meta!.longSection = "footer";
    const free = label("free", 460, 280, "自由批注");
    const updated = mergeDojoGraph(
      graph(footer),
      graph(footer, caption, free),
      graph({ ...footer, y: 600 }),
    );
    expect(updated.nodes.find((n) => n.id === caption.id)?.y).toBe(480);
    expect(updated.nodes.find((n) => n.id === free.id)).toEqual(free);
  });

  it("常规转道馆允许编辑器自动补的展开状态，但仍保护作者主动折叠的组", () => {
    const group = label("member", 10, 20, "式神");
    group.type = "dynamic-group";
    group.properties.meta = { name: "式神", teamCardId: "team" };
    const original = graph(group);
    const live = structuredClone(original);
    Object.assign(live.nodes[0].properties, { isCollapsed: false });
    expect(mergeDojoGraph(original, live, graph())).toEqual(graph());
    Object.assign(live.nodes[0].properties, { isCollapsed: true });
    expect(() => mergeDojoGraph(original, live, graph())).toThrow("手动修改");
  });

  it("重排时保留节点身份、手改文案、位移以及改单项样式", () => {
    const previous = graph(
      label("A-name", 40, 30, "甲", "A"),
      label("A-speed", 40, 60, "100", "A"),
      label("B-name", 40, 130, "乙", "B"),
    );
    const live = structuredClone(previous);
    const name = live.nodes[0];
    name.x += 6;
    name.y += 12;
    name.zIndex = 42;
    name.properties.text = { content: "甲（自订）", rich: false };
    name.properties.style.textStyle.color = "red";
    const free = label("independent", 40, 60, "与自动字段重叠的说明");
    live.nodes.splice(2, 0, free);

    const next = graph(
      label("B-name", 40, 30, "乙", "B"),
      label("A-name", 40, 120, "甲（新生成）", "A"),
      label("A-speed", 40, 150, "130", "A"),
    );
    next.nodes[1].properties.style.textStyle.fontSize = 20;
    const merged = mergeDojoGraph(previous, live, next);
    expect(merged.nodes).toEqual([
      expect.objectContaining({
        id: "A-name",
        x: 46,
        y: 132,
        zIndex: 42,
        properties: expect.objectContaining({
          text: { content: "甲（自订）", rich: false },
          style: expect.objectContaining({
            textStyle: { color: "red", fontSize: 20 },
          }),
        }),
      }),
      expect.objectContaining({
        id: "A-speed",
        y: 150,
        properties: next.nodes[2].properties,
      }),
      free,
      next.nodes[0],
    ]);
    merged.nodes[2].properties.text.content = "独立副本";
    expect(live.nodes[2]).toEqual(free);
    expect(live.nodes[2].properties.text.content).toBe("与自动字段重叠的说明");
    expect(next.nodes[1].properties.text.content).toBe("甲（新生成）");
  });

  it("保留整队位移并带动新增字段，删除未修改的旧文字和二维码", () => {
    const qr = label("A-qr", 40, 110, "", "A");
    qr.type = "imageNode";
    delete qr.properties.text;
    qr.properties.image = { url: "data:image/png;base64,qr", fit: "contain" };
    const header = label("page-header", 40, 10, "标题", "A");
    header.properties.meta.dojoShared = true;
    const previous = graph(
      header,
      label("A-name", 40, 30, "队名", "A"),
      label("A-speed", 40, 60, "100", "A"),
      qr,
    );
    const live = structuredClone(previous);
    for (const node of live.nodes) {
      if (!node.properties.meta.dojoShared) {
        node.x += 15;
        node.y += 25;
      }
      // LogicFlow serializes dimensions inside properties and fills style defaults.
      node.properties.meta.locked = false;
      node.properties.meta.visible = true;
      node.properties.style.opacity = 1;
      Object.assign(node.properties, {
        width: node.width,
        height: node.height,
      });
      delete node.width;
      delete node.height;
    }
    const next = graph(
      header,
      label("A-name", 40, 130, "队名", "A"),
      label("A-operation", 40, 160, "操作", "A"),
    );

    expect(
      mergeDojoGraph(previous, live, next).nodes.map(({ id, x, y }) => ({
        id,
        x,
        y,
      })),
    ).toEqual([
      { id: "page-header", x: 40, y: 10 },
      { id: "A-name", x: 55, y: 155 },
      { id: "A-operation", x: 55, y: 185 },
    ]);
  });

  it("允许移除画布只补齐过隐藏名称默认值的头像", () => {
    const portrait = label("portrait", 40, 30, "", "A");
    portrait.type = "assetSelector";
    portrait.properties.assetLibrary = "shikigami";
    portrait.properties.selectedAsset = {
      assetId: "a",
      library: "shikigami",
      name: "甲",
    };
    portrait.properties.assetName = { visible: false };
    const previous = graph(portrait);
    const live = structuredClone(previous);
    live.nodes[0].properties.assetName = {
      visible: false,
      labelNodeId: null,
      offsetX: 5,
      offsetY: 6,
      lastSyncedAssetName: "",
    };
    expect(mergeDojoGraph(previous, live, graph())).toEqual(graph());
  });

  it("保留手动删除的自动字段及调整过的尺寸", () => {
    const previous = graph(
      label("name", 40, 30, "标题", "A"),
      label("speed", 40, 60, "100", "A"),
    );
    const live = graph(structuredClone(previous.nodes[0]));
    Object.assign(live.nodes[0].properties, { width: 160, height: 35 });
    delete live.nodes[0].width;
    delete live.nodes[0].height;
    const next = graph(
      label("name", 40, 130, "新标题", "A"),
      label("speed", 40, 160, "130", "A"),
    );
    expect(mergeDojoGraph(previous, live, next).nodes).toEqual([
      expect.objectContaining({
        id: "name",
        width: 160,
        height: 35,
        properties: expect.objectContaining({
          width: 160,
          height: 35,
          style: expect.objectContaining({ width: 160, height: 35 }),
          text: { content: "新标题", rich: false },
        }),
      }),
    ]);
  });

  it("保留手工连线并将端点移到重排后的图层", () => {
    const previous = graph(label("name", 40, 30, "标题", "A"));
    const live: GraphDocument = {
      nodes: [...previous.nodes, label("note", 150, 30, "说明")],
      edges: [
        {
          id: "e",
          type: "polyline",
          sourceNodeId: "name",
          targetNodeId: "note",
          properties: { stroke: "green" },
          ...{
            startPoint: { x: 90, y: 30 },
            endPoint: { x: 100, y: 30 },
            pointsList: [
              { x: 90, y: 30 },
              { x: 95, y: 30 },
              { x: 100, y: 30 },
            ],
          },
        },
      ],
    };
    const next = graph(label("name", 40, 130, "标题", "A"));
    expect(mergeDojoGraph(previous, live, next).edges).toEqual([
      expect.objectContaining({
        id: "e",
        sourceNodeId: "name",
        targetNodeId: "note",
        properties: { stroke: "green" },
        startPoint: { x: 90, y: 130 },
        endPoint: { x: 100, y: 30 },
        pointsList: [
          { x: 90, y: 130 },
          { x: 95, y: 30 },
          { x: 100, y: 30 },
        ],
      }),
    ]);
    expect(() => mergeDojoGraph(previous, live, graph())).toThrow(
      "移除连线使用的图层",
    );
  });

  it("如移除会损失手改文案，或破坏手工分组，则保留原画布", () => {
    const previous = graph(label("name", 40, 30, "标题", "A"));
    const live = structuredClone(previous);
    live.nodes[0].properties.text.content = "手工标题";
    expect(() => mergeDojoGraph(previous, live, graph())).toThrow(
      "移除手动修改过的",
    );
    expect(live.nodes[0].properties.text.content).toBe("手工标题");

    const group = label("group", 40, 30, "");
    group.type = "dynamic-group";
    group.children = ["name"];
    expect(() =>
      mergeDojoGraph(previous, graph(...previous.nodes, group), graph()),
    ).toThrow("分组或名称标签");
  });

  it("重排忽略自动时间戳，遇到多处手改时一起提示且不破坏原图", () => {
    const previous = graph(
      label("甲", 40, 30, "原文"),
      label("乙", 40, 130, "说明"),
    );
    const live = structuredClone(previous);
    live.nodes[0].properties.meta!.updatedAt = 1234;
    expect(mergeDojoGraph(previous, live, graph()).nodes).toHaveLength(0);
    live.nodes[0].properties.text!.content = "改过的标题";
    live.nodes[1].x! += 50;
    expect(() => mergeDojoGraph(previous, live, graph())).toThrow(
      "「甲」、「乙」等 2 个图层",
    );
    expect(live.nodes[0].properties.text!.content).toBe("改过的标题");
  });

  it("拒绝使用现有独立图层的 ID 创建新图层", () => {
    const live = graph(label("reused-id", 30, 30, "自己的说明"));
    const next = graph(label("reused-id", 40, 40, "新的自动字段", "A"));
    expect(() => mergeDojoGraph(graph(), live, next)).toThrow("现有图层重名");
    expect(live.nodes[0].properties.text.content).toBe("自己的说明");
  });
});
