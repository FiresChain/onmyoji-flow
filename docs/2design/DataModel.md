# 数据模型（v1）

## 阵容模板扩展（2026-09）

RootDocument 保持 `schemaVersion: "1.0.0"`。可选 `NodeProperties.templateBinding` 保存显示字段的角色，旧文档继续兼容：

- `asset`：`slot` 为 0（阴阳师）或 1–6（式神），`role` 为 `main/yuhun/skill`，`index` 为该角色内的资源序号。
- `text` 绑定 `teamName/teamDescription`，保留整队标题与原码说明。
- `display` 将自由文本框绑定到按码生成的一项内容。整队字段为 `speedChain`、`summary`，不带槽位。阴阳师槽 0 支持 `name` 和 `skills`。式神槽 1–6 支持 `name`、`sets`、`mainStats`、`metric`、`speed`、`ranges`、`crit`、`highestStat`、`bonus`。其中 `ranges` 排除暴击，保留暴伤。旧 `memberText.ranges` 仍含暴击。来源不修改素材名称、ID 或原始约束。
- `display.format` 省略时跟随模板。设为 `original` 可保留原字段，`exact` 使用按码简写，`suggested` 允许建议配速和暴击简写。全局原始明细优先。可选 `prefix/suffix` 各限 24 个 Unicode 码点，允许换行。多个文本框可引用同一数据，各自独立配置。
- `text` 和 `display` 可选 `emptyText`，上限 120 个 Unicode 码点，缺少原始内容时才显示。缺值文案独立于前后缀，空槽和明确隐藏的项目不显示该文案。作者输入按纯文本转义。
- `memberText`：将文字节点绑定到一个成员的展示字段。槽位 0 支持 `skills`，槽位 1–6 支持 `sets`、`mainStats`、`metric`、`speed`、`ranges`、`highestStat`、`bonus`。重复成员时同步重映射槽位。字段缺失时清空并隐藏文字，保留绑定以便再次提取模板。沿用 v1 文档，使用新绑定的模板需要支持该字段的编辑器。
- `teamQr` 绑定图片节点。导入时从原码本地生成 PNG 并写入 `image.url`，提取、校验及分享模板时清空该图片。画布导出保留图片，编辑画布不重编码游戏数据。
- `guide` 兼容已保存的组合字段。省略 `variant` 时采用默认排版，`variant: "qiling"` 按成员展示 `config` 指标和 `limits` 主属性、范围。绑定按原码槽位计算，栏目装饰通过 `decoration` 跟随字段显隐。
- `assetName`：`ownerId` 指向资源节点，和 `meta.assetNameOwnerId`、资源的 `assetName.labelNodeId` 保持一致。
- `member/team`：成员分组或队伍分组；`member` 带 `slot`。
- `hidden`：明确不绑定任何阵容码字段；导入时不生成该节点，并保留此状态供之后重新绑定。
- `fixed`：固定设计内容，不替换为新阵容数据。

节点坐标继续使用 LogicFlow 的画布绝对 `x/y`。首版不提供相对成员或资源的定位设置；边框、图片和注释等额外节点以固定内容保留。旧模板中的 `templateScope` 可继续读取，以保持已保存模板兼容，但保存窗口不再将它作为用户设置。

模板文件使用独立格式 `kind: "onmyoji-flow-team-template"`、`version: 1`，包含 `id/name/graph/repeatRules`；
模板包使用 `kind: "onmyoji-flow-team-template-bundle"`、`version: 1`、`templates`。
可选 `presentation` 仅记录模板的显示默认值。当前导入的临时选项优先，生成后画布保存普通节点。没有显示设置的旧 v1 模板仍可使用。读取时枚举值无效会拒绝该模板。采用新增字段的模板需要新版编辑器。

| 字段 | 可选值 | 作用 |
| --- | --- | --- |
| `mode` | `suggested` / `exact` / `original` | 攻略建议、按码简写、原始明细 |
| `names` | `short` / `full` | 成员标签与要点使用的名字，不改素材 ID |
| `suits` | `text` / `icons` / `both` | 同槽有图标及文字时支持切换，图标不完整保留文字 |
| `details` | `member` / `team` / `focus` / `both` | 按成员、全队汇总、仅汇总重点，或在自由布局中让各字段独立显示 |
| `focus` | `FocusField[]` | 重点类别，按勾选顺序保存，不含阵容数据 |
| `speed` | `both` / `chain` | 默认保留个人速度，配速链有内容时才可省略成员速度 |
| `rules` | `GuideRules` | 可选的自由布局或速览模板作者规则，仅影响展示 |

`rules.heroes` 用式神全名作键，`rules.suits` 用一个确定套装或两个按原码顺序以换行连接的套装全名作键。每类最多 500 项。简称为 1–12 个字符，可含字母、汉字、十进制数字和间隔号，须含文字，同表不可重复。队中不同式神的简称与其他全名或简称冲突时回退至全名，同一式神按槽位编号。御魂候选、多套选择和两件套属性保留原表达。

`bounds` 为 `compact`（默认）或 `full`。完整区间保留默认端点，配速采用按码关系，速度最高的动态上限仍由前序成员决定。`crit` 为 `short`（允许简写）或 `numeric`（保留数值），只在简化区间的攻略建议下影响暴击写法。`highlight` 为六位十六进制颜色。未指定时保留原设计。

`hidden` 是不重复的可选列表，可包含 `mainStats`、`metric`、`highestStat`、`ranges`、`crit`、`bonus`、`skills`、`note`、`qr`。暴伤归入 ranges，暴击单列。关闭配装状态保留。`order` 须为 `speed`、`members`、`summary` 的完整排列，无内容的区块自动收起。原始明细保留规则但暂停应用。清空规则会移除这个可选字段。

`memberText.bonus` 是计算加成。解码结果 `extraAttributes` 中 `attackPercent`、`crit`、`critDamage` 是比例，显示时转成百分比，`attack` 保留固定值。普通 `ranges` 百分比已经是百分点。缺失、无效或停用的配置不产生加成行。`guide.summary` 只归纳评分指标、最高属性、面板范围、额外计算加成和明确关闭的成员。配速、御魂与操作另行展示。

速览设计同时具备成员面板与全队要点绑定时可重点前置。自由布局通过 `display.summary` 和「仅汇总重点」显示同一组条件，放置位置由作者决定。区块顺序 `order` 仅在速览生效。四个合法类别依次为 `highestStat`（最高属性）、`metric`（带数值的评分门槛）、`ranges`（暴击之外的面板范围，包括暴伤）和 `crit`（暴击条件）。没有指定数组时使用此默认顺序，空数组表示不前置。拒绝未知类别和重复项。同一组成员的条件合并到首次出现的位置。

生成的速览卡或自由布局在队伍节点（没有分组时取第一个展示字段）的可选 `meta.guidePresentation` 上记录展示偏好，便于重新打开后从一张卡提取模板。只包含偏好，不含解码响应、原始二维码或用于预览的对照文本。模板捕获后偏好归入顶层 `presentation`，清除节点上的副本。旧图不要求该字段，工作区版本不变。

自由布局的重复成员只在第一个原型组上保留 `meta.templateRepeat` 的方向和间距。提取成图时以该节点的当前 ID 找回原型，可切换为展开保留逐人调整。固定装饰因所属槽位缺失而隐藏时，`meta.hiddenByTemplateScope` 用于区分手动隐藏。再次捕获后清理这些运行时标记，避免下次套用时永久丢失装饰。

重复排列规则记录 `slot/role/prototypeNodeId/stepX/stepY`。模型类型在 `src/types/teamTemplate.ts`。
本地库使用 `onmyoji-flow.team-templates.v1`，保存自定义模板和默认模板 ID；空默认 ID 表示不使用模板。

可选 `memberLayout` 描述式神成员排版：`expanded` 保留式神 1–6 的独立节点；`repeat` 保存一个成员分组原型、`horizontal/vertical` 方向和 `gap`。重复模板写入时只保留原型，导入时复制整组并将成员、资源、名称标签和成员／资源归属的固定装饰重映射到槽位 1–6。实际成员数由阵容码决定，槽位 0 为阴阳师，后续为 5 或 6 个式神，空位保留索引。旧展开模板有五个按槽位顺序等距横排且无连线的式神组时，导入七槽阵容会在原宽度内沿用末组样式增补第六组。其他缺少该槽位的自由布局提示补绑，保留模板原件。技能和御魂不预分配 1–10；实际存在的节点构成资源集合，最后一个绑定节点和其排列规则充当追加原型。

试套的 `origins` 仅在内存中把每个预览节点 ID 映射回草稿节点 ID。预览与导入均按原码顺序映射成员槽位，节点映射不写入工作区或模板。成员的临时 `suitCounts` 只保存槽位、式神 ID、御魂 ID 和件数均可核实的 2 件或 4 件数据。禁用配装、含候选或来源不明确时不推断。原有模板和工作区格式版本均不变。

成员字段使用现有解码响应。阴阳师技能按素材目录解析。式神的配装状态和计算目标通过槽位与式神 ID 核对，套装保留组内候选，速度和其他属性区间直接使用接口提供的单位。最高属性只展示接口返回的一项。评分阈值保留原始数值精度，不推断单位。旧画布响应没有约束时不推断。

`GuideMode` 可由模板的 `presentation.mode` 提供默认值，导入时可以覆盖。`original` 保留原展示路径，`exact` 只归纳确定的配置关系，`suggested` 可附带标明“建议”的配速链。成员的 `speedTargetEnabled` 仅存在于解码投影，供速度关系按槽位计算时排除未启用目标。存在速度最高标记时，后续参与配装的成员保留下限，最近标记者的实际速度是严格上限。原始解码字段与 QR 不变。

模板保存完整图设计，但清除源阵容码。实例化重新生成节点及连线 ID，重映射标签、分组、连线端点，
替换动态资源及文本，隐藏空成员和缺省字段，按重复排列规则补充资源。图中实体按槽位绑定，重复式神不按资源 ID 合并。
固定装饰保持原内容；`hidden` 节点不输出到生成的阵容文档。
生成文档直接携带样式、坐标和绑定，不需要模板库即可打开。校验失败不替换工作区，`importData` 返回布尔结果。
公开内置模板只包含月下神社、花见春笺、云岫墨卷、朱阙华灯、疾风速查和星轨阵列。选择器、编辑副本、批量导入与导出原创六款使用同一份目录。初始值或失效的旧默认值回退到 `builtin-moon`。本地已保存的自定义模板和显式空默认值不受影响。

原创包沿用 v1 模板格式。内置标识以 `builtin-` 开头，单独分享的设计使用 `flow-original-` 标识，导入后走既有的副本重名处理。模板保留可编辑元素、绑定和显示偏好，不保存本次试套的式神、备注或阵容码。

**速度区间展示**　`src/data/guideSpeeds.json` 是按式神 ID 索引的六星 40 级速度快照。运行 `node scripts/sync-guide-speeds.mjs` 从同工作区的 onmyoji-team 本地面板生成，合并基础速度和固定觉醒速度，浏览器不读取相邻仓库。新版式神在面板更新前以官网模拟器的属性补齐，缺少可信数值时保留两端。非定值区间按式神 ID 严格匹配默认下限（基础速度）和默认上限（基础速度 + 165）。简写时只显示非默认的一端，两端都是默认值时省略个人速度。动态限速仍保留“慢于某成员”。默认下限不作为建议链的数字门槛。区间排序、动态限速和原始明细继续使用原始数据。

**非速度属性展示**　同一脚本还生成 `src/data/guidePanelStats.json`。直接使用本地面板的基础属性，百分比转为百分点，不叠加配装的额外计算属性。数据源明确标为不支持的面板不参与新规则。 `guideBounds.ts` 只处理已知式神、单位正确的非定值区间。以基础值为候选下界，候选上界见下表。将参考端点格式化到原码的一位小数后逐端比较，不对输入取整或使用浮动容差。

| 属性 | 样本中采用的候选上界 |
| --- | --- |
| 攻击、生命、防御 | 各自的基础值分别加 18000、75000、2800 |
| 暴击 | 基础暴击加 208 个百分点 |
| 效果命中、效果抵抗 | 基础为 0 时按 238% 匹配 |
| 暴击伤害 | 仅因幡辉夜姬（ID 372，基础 165%）匹配 432% |

以上是从公开样本归纳的输入范围，不能用来指导面板计算。阵容码没有默认值标志，当前公开投影也没有成员等级。等级、觉醒或旧版面板会导致端点与参考值不同，遇到不匹配的边界继续保留原值。仅“攻略建议”另外沿用满暴等宽区间简称。“原始明细”直接展示码中的区间。

**单队与逐队排列**　每次导入按单队实例化，保留原始解码队名和二维码，批量改名只用于显示。每张卡单独完成绑定校验。已生成的多队画布仍是一个 v1 图，节点和连线使用独立 ID，按预览顺序向下平移，卡片间距为 24 个画布单位。独立版由阵容树保存可重排的来源，嵌入版只导入图形。单队模板的槽位唯一性校验不应用于多队工作区。

每次排入画布时会给同一张卡的节点写入同一个可选 `properties.meta.teamCardId`，不改变 RootDocument 版本、成员分组或连线。整卡操作按标记识别成员，不按空间范围猜测。独立手写说明和旧文件不需要该字段。从长图提取选中单卡时只复制卡内节点和内部连线，坐标还原到局部原点，保存模板时去掉实例标记。

**横版封面**　使用现有图像、资产、矩形和文本节点。独立封面的底纸 ID 以 `videoCover_` 开头，按底纸边界移除通用截图留白，批量封面能按页导出。主标题是阵容名的展示文案，副标题独立编辑，不写回原阵容码。

**标签名称**　`fileList[].isDefaultName` 标记自动编号的画布。首次在空白页成功生成阵容后，`name` 和 `label` 同步取首队标题，清除默认标记。手动改名同样清除标记。旧工作区仅对无节点、无连线、无阵容来源且名称与标签相同的空白 FLOW 文件识别历史默认名。

**普通图片**　系统粘贴的非阵容图片使用独立的 `imageNode` 和内嵌数据 URL，不记录阵容归属。超过 512 KiB、长边大于 2048 px 或 SVG 的图片在浏览器内栅格化或压缩后保存。

**道馆版式**　道馆工作区的 `teamOutput.dojoLayout` 可选 `long` 或 `pages`。新建道馆使用 `long`，读取缺少此字段的旧文件按 `pages` 恢复。两种版式共用同一份 `entries`、`title`、`note` 和出图设置。逐条 `scene`、`operation` 与 `speed` 为展示文案。省略 `operation` 时使用原码说明，显式空串可隐藏该说明，省略 `speed` 时自动计算配速展示。

**道馆关联出图**　批量预览和独立版道馆工作区共用 `linkTeams`，按槽位与 ID 校验已启用的配置，按式神 ID 做跨码查找，先比较配置再做简称。重复且相同的配装可以复用，不同配装不自动择一。与原始顺序绑定的速度最高标记或动态上界不迁移到其他队。配速建议可手动覆盖，匹配结果和提示实时计算。

独立版在 v1 的 `fileList[]` 上保存可选 `teamOutput`，其内部版本为 1。包含来源顺序、标题、说明、出图预设和追加位置。`layout` 可为 `portrait`、`cover` 或 `dojo`。自定义模板以校验过的 `customTemplate` 设计快照保存。旧的 `dojo` 字段兼容读作道馆。每个来源保存稳定 ID、用途、原文件名、展示文案、原码 SHA-256 摘要，以及从 `formation`、`entities`、`editableTargets` 等白名单字段提取的排版数据。工作区不持久化原始长码、截图文件、服务响应包或匹配缓存。显式显示的二维码以普通 PNG 节点保存。`qrModules` 记录含留白的单边格数，以便在 1080 像素宽的原尺寸导出时按整数像素排列。隐藏后仅在当前会话保留图片，重开后可按摘要重新关联原图。缺少或无法解析来源时仍载入原画布，不根据已有头像猜测阵容。

常规卡片的 `teamCardId` 对应来源 ID，节点按绑定和用途分配稳定 ID，重排时同步更新分组、名称标签和连线。道馆生成的节点用 `properties.meta.dojoEntryId` 关联来源，页级公用装饰另标 `dojoShared`。节点 ID 由来源和页内用途决定。手工图层没有来源，提取模板时清除实例标记。组合页复用 v1 原生节点，页与页紧接，第一张与既有画布之间保留 24 个单位。矩形底纸使用 `linkedPaper_` 开头的稳定节点 ID，按可见底纸的几何位置识别分图边界。嵌入版一次性导入仍按页分配 `teamCardId`。

长图以 `linkedPaper_long_` 开头的单张底纸覆盖整卷，统一宽度为 1080 个画布单位。卷首、技能索引、配装表头与章节标题使用稳定的共享 ID。配装行仍绑定各自的配置码。旧长图加载时保留原画布，下次重排按分组标题和表头节点识别旧布局，用旧布局作为合并基线，再生成连续表格。附录二维码仍与原阵容关联，并以 `dojoShared` 排除出正文定位范围。仅有一张可见长图底纸时直接下载完整 PNG，保留纸外可见元素，不显示单张 ZIP 按钮。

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
  effect?: "still" | "moon" | "sakura" | "ink" | "palace" | "white" | "pulse";
}
```

缺省 `effect` 为普通图片。`still` 将题图铺满并保持静止，其余六个取值启用预设装饰。未知值沿用普通图显示。阵容码节点始终忽略动效。效果参数只保存预设名称，不携带动画脚本或时间状态。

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
  kind: "path" | "rect" | "ellipse" | "polygon" | "svg" | "fancyFrame";
  frameOnly?: boolean; // 镂空边框仅在边缘接收点击，内部可选择下方节点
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
