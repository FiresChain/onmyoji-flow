# 数据模型（v1）

## 阵容模板扩展（2026-09）

RootDocument 保持 `schemaVersion: "1.0.0"`。可选 `NodeProperties.templateBinding` 保存显示字段的角色，旧文档继续兼容：

- `asset`：`slot` 为 0（阴阳师）或 1–5（式神），`role` 为 `main/yuhun/skill`，`index` 为该角色内的资源序号。
- `text`：`field` 为 `teamName/teamDescription`。
- `assetName`：`ownerId` 指向资源节点，和 `meta.assetNameOwnerId`、资源的 `assetName.labelNodeId` 保持一致。
- `member/team`：成员分组或队伍分组；`member` 带 `slot`。
- `hidden`：明确不绑定任何阵容码字段；导入时不生成该节点，并保留此状态供之后重新绑定。
- `fixed`：固定设计内容，不替换为新阵容数据。

节点坐标继续使用 LogicFlow 的画布绝对 `x/y`。首版不提供相对成员或资源的定位设置；边框、图片和注释等额外节点以固定内容保留。旧模板中的 `templateScope` 可继续读取，以保持已保存模板兼容，但保存窗口不再将它作为用户设置。

模板文件使用独立格式 `kind: "onmyoji-flow-team-template"`、`version: 1`，包含 `id/name/graph/repeatRules`；
模板包使用 `kind: "onmyoji-flow-team-template-bundle"`、`version: 1`、`templates`。
重复排列规则记录 `slot/role/prototypeNodeId/stepX/stepY`。模型类型在 `src/types/teamTemplate.ts`。
本地库使用 `onmyoji-flow.team-templates.v1`，保存自定义模板和默认模板 ID；空默认 ID 表示不使用模板。

可选 `memberLayout` 描述式神成员排版：`expanded` 保留式神 1–5 的独立节点；`repeat` 保存一个成员分组原型、`horizontal/vertical` 方向和 `gap`。重复模板写入时只保留原型，导入时复制整组并将成员、资源、名称标签和成员／资源归属的固定装饰重映射到槽位 1–5。技能和御魂不预分配 1–10；实际存在的节点构成资源集合，最后一个绑定节点和其排列规则充当追加原型。

模板保存完整图设计，但清除源阵容码。实例化重新生成节点及连线 ID，重映射标签、分组、连线端点，
替换动态资源及文本，隐藏空成员和缺省字段，按重复排列规则补充资源。图中实体按槽位绑定，重复式神不按资源 ID 合并。
固定装饰保持原内容；`hidden` 节点不输出到生成的阵容文档。
生成文档直接携带样式、坐标和绑定，不需要模板库即可打开。校验失败不替换工作区，`importData` 返回布尔结果。
内置模板包含经典、紧凑横排、纵向卡片，以及参考图风格的“攻略卡片”；内置模板只能另存为自定义模板后编辑。

从已有画布提取模板优先复用有效绑定；手工画布按资源类型及成员分组提出建议。
字段可以显式不绑定，保存为 `hidden`，表示导入时不绘制该字段；它不会阻止保存，也不会在下次编辑时被自动重新绑定。额外成员不分配越界槽位。模板导入校验格式版本、绑定、分组循环和节点引用，整包校验通过后才写入。

目标：在保持 LogicFlow 原生 GraphData 结构不改造的前提下，只定义顶层导出结构（Root Document）和节点业务字段，并通过 `schemaVersion` 管理导入导出与迁移，让精力集中在阴阳师业务数据上。

## 顶层导出结构（Root Document）

- 约定导出/本地持久化数据统一为如下结构，并包含 `schemaVersion`。

```json
{
  "schemaVersion": "1.0.0",
  "fileList": [
    {
      "id": "file-1",
      "label": "File 1",
      "name": "File 1",
      "type": "FLOW",
      "visible": true,
      "graphRawData": { "nodes": [], "edges": [] },
      "transform": {
        "SCALE_X": 1,
        "SCALE_Y": 1,
        "TRANSLATE_X": 0,
        "TRANSLATE_Y": 0
      },
      "createdAt": 0,
      "updatedAt": 0
    }
  ],
  "activeFileId": "file-1",
  "activeFile": "File 1"
}
```

- 存量数据（无 `schemaVersion`）在加载时默认视为 `"0.x"`，并通过迁移器补齐。

## Graph/Node 基础模型

Graph/Node 结构整体沿用 LogicFlow 的 GraphData 定义（nodes/edges、id/type/x/y/width/height 等）；我们只约定节点 `properties` 中的业务字段，并在需要时适配 LogicFlow 的样式/图层信息，而不是重新定义一套独立的画布数据模型。

```ts
// Graph 文档（嵌入在每个 file.graphRawData 内）
interface GraphDocument {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

interface GraphNode {
  id: string;
  type: string; // imageNode | textNode | vectorNode | shikigamiSelect | yuhunSelect | propertySelect | ...
  x?: number; // LogicFlow 原生定位
  y?: number;
  width?: number; // 渲染冗余：由 properties.style.width 同步而来
  height?: number; // 渲染冗余：由 properties.style.height 同步而来
  zIndex?: number; // 规范层级字段（唯一语义）
  properties: NodeProperties;
}

interface GraphEdge {
  id: string;
  type?: string;
  sourceNodeId: string;
  targetNodeId: string;
  properties?: Record<string, any>;
}

interface NodeProperties {
  style: NodeStyle; // 通用样式
  meta?: NodeMeta; // 通用元信息（锁定/可见/分组等）
  groupMeta?: DynamicGroupMeta; // dynamic-group 队伍/式神组元信息
  // 具体节点类型的扩展字段（如下）
  assetName?: AssetNameProps; // 资产节点名称文本（独立 textNode）控制
  image?: ImageProps;
  text?: TextProps;
  vector?: VectorProps;
  shikigami?: ShikigamiProps;
  yuhun?: YuhunProps;
  property?: PropertyRuleProps;
}

interface NodeStyle {
  // 尺寸与变换（单一事实来源）
  width: number; // px
  height: number; // px
  rotate?: number; // deg，逆时针为正；围绕节点中心旋转

  // 形状/外观
  fill?: string; // 颜色：#RGB/#RRGGBB/#RRGGBBAA/rgba()/transparent 等
  stroke?: string; // 描边色
  strokeWidth?: number; // px，≥ 0
  radius?: number | [number, number, number, number]; // 圆角；rect 有效，path/polygon 无效
  opacity?: number; // 0..1

  // 阴影
  shadow?: {
    color?: string;
    blur?: number; // px
    offsetX?: number; // px
    offsetY?: number; // px
  };

  // 文本样式（当 text 节点或带文本的复合节点需要）
  textStyle?: {
    color?: string;
    fontFamily?: string;
    fontSize?: number; // px，> 0
    fontWeight?: number | string; // 400/700 或 normal/bold
    lineHeight?: number; // 1..3
    align?: "left" | "center" | "right";
    verticalAlign?: "top" | "middle" | "bottom"; // 多行：用容器高度+行高模拟
    letterSpacing?: number; // px
    padding?: [number, number, number, number]; // 上右下左，≥ 0
    background?: string; // 可选
  };
}
interface NodeMeta {
  locked?: boolean; // 锁定（不可选/不可拖动）
  visible?: boolean; // 可见性
  groupId?: string; // 组合/分组标识
  name?: string; // 可选显示名
  assetNameOwnerId?: string; // 当节点为资产名称 textNode 时，指向所属 assetSelector 节点 ID
  createdAt?: number;
  updatedAt?: number;
}
```

> 说明：上述 `GraphDocument`、`GraphNode`、`GraphEdge`、`NodeStyle`、`NodeMeta` 主要用于说明结构，实际实现直接使用 LogicFlow 提供的 GraphData；样式/图层字段属于可选扩展，v1 只要求节点 `properties` 中的业务字段与阴阳师相关业务数据。

## 节点类型扩展字段

- Image（imageNode）

```ts
interface ImageProps {
  url: string; // 图片地址（本地 base64 或 assetId 由上层解析）
  fit?: "fill" | "contain" | "cover"; // 渲染适配
}
```

- Text（textNode）

```ts
interface TextProps {
  content: string; // 文本内容（富文本后续扩展）
  rich?: boolean; // 是否富文本（v1 仅纯文本）
}
```

- Asset Name（assetSelector 的名称文本联动）

```ts
interface AssetNameProps {
  visible?: boolean; // 是否显示名称文本
  labelNodeId?: string | null; // 关联的 textNode ID
  offsetX?: number; // 相对资产节点中心的 X 偏移
  offsetY?: number; // 相对资产节点底部的 Y 偏移
  lastSyncedAssetName?: string; // 最近一次由 selectedAsset 同步的名称
}
```

- Vector（vectorNode）

```ts
interface VectorProps {
  kind: "path" | "rect" | "ellipse" | "polygon";
  path?: string; // 当 kind=path 时的 SVG Path 数据（M/L/C...）
  points?: Array<[number, number]>; // 当 polygon 时的顶点（可选）
}
```

- Shikigami/阴阳师节点（保留现有结构）

```ts
interface ShikigamiProps {
  name: string;
  avatar: string;
  rarity: string;
}
interface YuhunProps {
  name: string;
  type: string;
  avatar: string;
  shortName?: string;
}
// PropertyRuleProps（属性/御魂要求）延用现有字段，后续按规则引擎再细化
interface PropertyRuleProps {
  [k: string]: any;
}
```

- Dynamic Group（dynamic-group）

```ts
interface DynamicGroupMeta {
  version: number;
  groupKind: "team" | "shikigami";
  groupName: string;
  ruleEnabled: boolean;
  ruleScope: string[];
  teamCode?: TeamCodeConfig; // 仅 groupKind="team" 时有效
}

interface TeamCodeConfig {
  enabled: boolean;
  shortCode: string; // 官方短码，可能有时效
  longCode: string; // 完整阵容码，默认推荐复制
  preferred: "long" | "short";
  label: string; // 预览复制按钮文案，空值使用默认文案
}
```

`teamCode` 属于队伍组的结构化元数据，不作为画布节点渲染；预览复制按钮由嵌入组件 overlay 渲染，导出图片时应隐藏。

## 同步与渲染约定

- 源数据以 `properties.style.width/height` 为准；渲染时将其同步到节点 `width/height`。
- 层级以节点顶层字段 `zIndex` 为准；渲染前对 nodes 进行稳定排序（先 zIndex，再 createdAt）。
- 兼容导入：若旧数据存在 `properties.meta.z`/`properties.meta.zIndex`，加载时迁移为节点顶层 `zIndex` 并移除旧字段。
- 通用样式仅描述；具体生效由各节点视图组件（.vue）解释执行。

- `vector.kind='rect'` 时 `radius` 生效；`path/polygon` 忽略；`fill/stroke/strokeWidth/opacity` 对所有 kind 生效。
- 旋转以节点中心为基点；正值逆时针；不单独提供 `transformOrigin` 字段（如需将以兼容方式新增）。

## 默认值（v1）

```ts
const DefaultNodeStyle: NodeStyle = {
  width: 180,
  height: 120,
  rotate: 0,
  fill: "#ffffff",
  stroke: "#dcdfe6",
  strokeWidth: 1,
  radius: 4,
  opacity: 1,
  shadow: { color: "rgba(0,0,0,0.1)", blur: 4, offsetX: 0, offsetY: 2 },
  textStyle: {
    color: "#303133",
    fontFamily: "system-ui",
    fontSize: 14,
    fontWeight: 400,
    lineHeight: 1.4,
    align: "left",
    verticalAlign: "top",
    letterSpacing: 0,
    padding: [8, 8, 8, 8],
  },
};
```

## useStore 接入点与 schemaVersion

- 保存/导出：在 `saveStateToLocalStorage` 与 `exportData` 输出中添加 `schemaVersion: "1.0.0"`。
- 读取/导入：`loadStateFromLocalStorage`/`importData` 检测 `schemaVersion`；无则走迁移器补齐：
  - 若 `node.width/height` 存在但 `properties.style` 缺失，创建 `style` 并拷贝宽高；
  - 给所有节点补 `meta.visible=true`，`meta.locked=false`；
  - 生成 `createdAt/updatedAt`（以当前时间或从已有字段推断）。
- 常量：`const CURRENT_SCHEMA_VERSION = '1.0.0'` 存放于 `src/ts/useStore.ts` 或 `src/ts/schema.ts`。
- RootDocument JSON Schema：`src/schemas/root-document.v1.json`（导入/恢复/导出前均执行结构校验）。

- 导出：同时写出 `activeFileId` 与 `activeFile`（名称），以兼容旧版。
- 导入：优先使用 `activeFileId` 匹配；若缺失则回退按 `activeFile`（名称）匹配；两者都缺则选首个文件。

## schemaVersion 迁移矩阵

| 输入版本                   | 处理路径                                                    | 输出版本 |
| -------------------------- | ----------------------------------------------------------- | -------- |
| 无 `schemaVersion`（v0.x） | `migrateToV1` 迁移 + `validateRootDocumentV1` 校验          | `1.0.0`  |
| `1.0.0`                    | 规范化（字段补齐/兼容迁移） + `validateRootDocumentV1` 校验 | `1.0.0`  |
| 其他版本                   | 直接拒绝导入（schema 校验失败）                             | N/A      |

## 迁移策略（v0 → v1）

1. 判定：无 `schemaVersion` 视为 v0。
2. 节点迁移：
   - 将节点的 `width/height` 写入 `properties.style`；
   - 将 `properties.meta.z`（或 `properties.meta.zIndex`）迁移到节点顶层 `zIndex`；
   - 若节点已有颜色/文本样式散落在 `properties`，合并到 `properties.style.*` 或 `textStyle`；
   - 未定义的字段保持原样存放于 `properties`，由节点视图兼容。
3. 文件级：给每个 file 增加 `id/createdAt/updatedAt`（可选）。
4. 顶层：补 `schemaVersion='1.0.0'`。

## 示例（含三类基础节点）

```json
{
  "schemaVersion": "1.0.0",
  "fileList": [
    {
      "id": "file-1",
      "label": "海报示例",
      "name": "海报示例",
      "type": "FLOW",
      "visible": true,
      "graphRawData": {
        "nodes": [
          {
            "id": "n-image-1",
            "type": "imageNode",
            "x": 200,
            "y": 160,
            "zIndex": 1,
            "properties": {
              "style": {
                "width": 300,
                "height": 200,
                "radius": 8,
                "opacity": 1
              },
              "meta": { "visible": true, "locked": false },
              "image": { "url": "/assets/banner.png", "fit": "cover" }
            }
          },
          {
            "id": "n-text-1",
            "type": "textNode",
            "x": 220,
            "y": 180,
            "zIndex": 2,
            "properties": {
              "style": {
                "width": 260,
                "height": 80,
                "textStyle": {
                  "color": "#111",
                  "fontFamily": "Microsoft YaHei",
                  "fontSize": 24,
                  "fontWeight": 700,
                  "align": "left"
                }
              },
              "meta": { "visible": true, "locked": false },
              "text": { "content": "阴阳师阵容编辑器" }
            }
          },
          {
            "id": "n-vector-1",
            "type": "vectorNode",
            "x": 180,
            "y": 300,
            "zIndex": 0,
            "properties": {
              "style": { "width": 360, "height": 6, "fill": "#409EFF" },
              "meta": { "visible": true, "locked": false },
              "vector": { "kind": "rect" }
            }
          }
        ],
        "edges": []
      },
      "transform": {
        "SCALE_X": 1,
        "SCALE_Y": 1,
        "TRANSLATE_X": 0,
        "TRANSLATE_Y": 0
      }
    }
  ],
  "activeFileId": "file-1",
  "activeFile": "海报示例"
}
```

## 校验要点（建议）

- width/height > 0；opacity ∈ [0,1]；strokeWidth ≥ 0；radius ≥ 0 或四元组均合法。
- 文本：fontSize > 0；lineHeight ∈ [1, 3]；padding 四元组 ≥ 0。
- zIndex 可为空（使用插入顺序），若存在必须为整数。
- `radius` 仅在 `vector.kind='rect'` 生效，其他 `kind` 忽略。

## 实施清单（与代码关联）

1. `src/ts/useStore.ts`
   - 导出/保存时写入 `schemaVersion`；导入/读取时若缺失则调用 `migrateToV1(state)`。
   - 定义 `CURRENT_SCHEMA_VERSION = '1.0.0'`；新增 `migrateToV1`（按上文迁移策略）。
2. `src/components/flow/FlowEditor.vue`
   - 渲染前对 `nodes` 按 `zIndex` 与 `createdAt` 稳定排序；
   - `render` 前将 `properties.style.width/height` 同步到节点尺寸。
3. 节点视图（\*.vue）
   - image/text/vector 节点按 `properties.style` 解析样式；
   - 旧字段兼容期内保留 fallback，逐步迁出。
4. 属性面板 `PropertyPanel.vue`
   - 统一读取/写入 `properties.style.*`；文本属性写入 `textStyle` 与 `text.content`。

---

附注：v1 仅定义统一样式容器与最小字段集合；后续可在不破坏兼容的前提下增量扩展（如 blendMode、滤镜等），并通过 `schemaVersion` 控制迁移。
