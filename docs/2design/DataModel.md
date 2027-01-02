# 数据模型（v1）

## 单个图层的内容绑定

可选标记 `properties.meta.independentContent: true` 表示该层已解除内容绑定，未设置时沿用原有的来源解析。解绑不复制或改写阵容数据，也不删除手位、分组和模板定位信息。文字和素材仍使用图层已有字段保存。在生成位置仍存在时，重新排版和源数据修改均保留该层的独立内容，即使曾与来源同值。其他图层仍按各自的绑定更新。该标记随画布 JSON 一起保存，不改变根文档版本。

`guideContentText` 仅按已知来源绑定。攻略标题同步到项目标题和导入的文字草稿，普通倚梦的作者和说明沿用既有字段。明确对应原稿的独立配装备注、阴阳师适用说明和待核实事项通过原草稿校验后回写。拼接文案、单纯显示名和自由文字只改当前图层。PVP 的作者、前言、页尾等继续保留在画布，前言标题与正文一起参与长图和分页间的暂存。旧图仍保留首次重排所需的条件分支记录。

PVP 的 `teamOutput.matchupLayouts` 为可选的对局 ID 到版式覆盖的映射，码内同组多套阵容共用对局 ID。保留旧稿已有的局部设置，编辑器不再提供按局修改的入口。`spacing` 可为 `tight` 或 `wide`，`showNames` 和 `showBadges` 分别控制姓名和头像御魂角标，`operationFontDelta` 表示 −6 到 +6 px 的说明字号调整，`operationTone` 可为 `rose`、`bamboo` 或 `blue`。清空覆盖后沿用全篇设置。分页时保留设置，切回对应的攻略长图后重新生效。没有此字段的旧稿沿用原排版，根文件和攻略版本号不变。

### 图层定位与配装引用

`GameTarget` 描述本次选择的条目、阵容、手位、候选和字段。编辑器不把选区、面板折叠状态或搜索词写入作品。同名候选的显示编号只用于区分界面上的成员，配装按实际引用定位。

修改共用配装时沿用原配置 ID。文字阵容使用「另存给此候选」时，`saveLocalTextBuild` 新建配置并更新目标候选的引用。如果另存会改变其他候选的自动匹配，会先固定它们原来的引用。无法保留其他候选的配装时取消本次写入。

## 独立版浏览器存档

独立版生产构建的本机工作区可引用站内 `theme-art/` 原图，地址中的内容摘要标记版本。恢复工作区和本地模板时按原文件名解析到当前版本，兼容旧的 `?v=` 地址。已内嵌的副本和手动替换的图片保持原样。下载工作区、预览 JSON 或导出模板包时，仅将这些内置图片地址还原为内嵌数据，个人图片和外部链接保持原样。合并图层时，同一内置图的旧内嵌数据和新地址视作相同图片。缩略图不写入作品。

画布保存基线与实际渲染它的编辑器实例和标签页 ID 一起记录。编辑器重新挂载后，新实例在完成该标签的首次渲染之前不能用空图覆盖已保存的内容。实例引用只保存在内存。

根文档仍为 v1。新版独立编辑器优先读 `filesStore.v3`，仅在此键不存在时读旧键 `filesStore`。两者位于同一站点的 localStorage。升级只在内存转换数据，保存只写新版键，原键留给旧版读取和原样下载。新版键通常存放完整 JSON。若超出 localStorage 配额，先把完整新版工作区写入同站点 IndexedDB 的 onmyoji-flow.workspaces 数据库、snapshots 表，事务成功后才把新版键改为 idb:<UUID> 指针。指针只用于本机恢复，导出仍是独立 JSON。今后不向后兼容的存档升级也需隔离写入目标。两个版本的后续修改不互相合并。

无法解析 JSON、遇到不支持的根版本、阵容或攻略信息缺失时保留原存档并暂停写入。能读取的图层仍可查看。手动导入时须在替换当前工作区前通过校验。原存档导出使用读取时的原始字串，常规导出使用当前工作区。工作区包含多个画布时按文件 ID 和原顺序恢复，保留可见性、缩放及位移。仅有画布数据的标签页不自动补写攻略数据。存储空间不足时不删除旧数据腾挪空间。仅显式确认重置才清除两份工作区，不清除同站点其他数据。

“导出工作区 JSON”会提交当前编辑，按画布所属实例同步已渲染的活动页，再校验并立即序列化整个工作区。切换画布或导入其他文件不会改变已发起下载的内容。若结束输入期间切换了工作区或活动画布，本次导出停止并提示重试。读取当前画布失败时不发起下载。提示中的当前画布、画布总数和格式版本取自本次导出的数据。浏览器接收下载请求后，保存位置和写入结果由浏览器管理。

扩展主题沿用 `theme` 字段。常规使用 `builtin-extra-<年份>-<目录名>`，斗技使用 `pvp-extra-<年份>-<目录名>`。年份和目录名在发布后应保持稳定。恢复时若对应主题不可用，沿用现有未知主题的回退规则。

PVP 画布沿用 `theme` 字段。新项目默认使用思祸（`pvp-si-huo-shi`，原思祸石）。倚梦飞行使用 `pvp-fwz-40`，全部可选主题见 [pvpThemes.ts](../../src/configs/pvpThemes.ts)。原思吞祸（`pvp-si-tun-huo`）和祸思（`pvp-huo-si-ku-xi`）仅供旧存档恢复，不再单独显示为主题卡。旧项目仍读取原有 `builtin-*` 主题，历史 PVP 存档缺少有效主题时按 `builtin-sakura` 恢复。常规画布不使用 PVP 专属 ID。

按对局排版的 PVP 长图在画纸节点上记录 `meta.matchupGuide: true`。画纸的 `meta.pvpArtLayout` 区分第一版意象编排（`imagery`，含雪笺映朱）、工作室配色（`studio`）和新版墨色编号与禅吞凤暖色题图（`ink`）。分页画纸也保存新版标记，便于恢复旧配色。首次重新排版时用原版式和色板重建合并基线，打开存档不触发重排。纹样图片的 `meta.pvpOrnament` 表示由画布外层统一应用透明度，取值 `"mirror"` 时水平翻转纹样。配置编号由当前展示顺序生成，不写入攻略数据。

## 阵容模板扩展（2026-09）

常规攻略的倚梦飞行使用独立的 `builtin-dream-flight`，与斗技版的 `pvp-fwz-40` 分开。常规项目沿用 `portrait` 与 `cover`，可选的 `byline` 是署名，队伍的 `columnNotes` 按手位保存作者写入的名称、技能、套装、主属性和指标。仅对对应的 `heroId` 生效，调整阵容导致原码失效时不再套用这份补充文案。它们不修改阵容码或计算目标。旧稿缺少这些字段时使用原阵容内容。

常规画布的可选 `regular` 保存区块显隐、作者与固定题图、竖版前言、页尾文案、阴阳师显示方式与阵容码位置。横版按队重复页头页尾，暂不显示前言，切回竖版仍保留。未指定题图时沿用对应方向的默认取景。切换主题时使用该主题自身的排版，暂时没有展示位置的攻略内容保留在项目中，切回支持的主题后重新显示。切换显示不改动阵容源数据，阵容码只使用当前队伍尚有效的原图。工作区恢复时按白名单读取这些设置，不套用到 PVP。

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

`sessionStorage["filesStore.v3.pending"]` 仅用于当前标签页刷新时恢复尚未写完的大工作区。内容是经 zlib 压缩的 JSON，`base` 为上次已提交的值或 IndexedDB 指针，没有新版存档时取旧存档值。`text` 是通过校验的待保存工作区。仅在基准仍一致时读取，工作区恢复通过校验后重新安排正式写入。正式保存、工作区重置或基准不匹配时清除临时副本。临时空间不可用时仍保留原有的存储写入路径。

**标签名称**　`fileList[].isDefaultName` 标记自动编号的画布。首次在空白页成功生成阵容后，`name` 和 `label` 同步取首队标题，清除默认标记。手动改名同样清除标记。旧工作区仅对无节点、无连线、无阵容来源且名称与标签相同的空白 FLOW 文件识别历史默认名。

**普通图片**　系统粘贴的非阵容图片使用独立的 `imageNode` 和内嵌数据 URL，不记录阵容归属。超过 512 KiB、长边大于 2048 px 或 SVG 的图片在浏览器内栅格化或压缩后保存。

**PVP 版式**　攻略工作区的 `teamOutput.dojoLayout` 可选 `long` 或 `pages`。新建攻略使用 `long`，读取缺少此字段的旧文件按 `pages` 恢复。两种版式共用一份对局、配置、标题和出图设置。旧来源的 `scene`、`operation` 与 `speed` 由阵容码适配器还原。省略 `operation` 且 `presentation.rules.hidden` 不含 `note` 时使用原码说明，显式空串可隐藏该说明，省略 `speed` 时自动计算配速展示。

生成的攻略底纸以可选的 `properties.meta.compactGuide: true` 标识精简翻牌布局。旧版排版只用于还原合并基准。完整的文字、数值与配装引用仍在原项目中。

**长图版式**　新建 PVP、从空白画布切到 PVP、由草稿新建或恢复默认预设时使用基础长图，写入 `longEdition: "article"`。旧文档缺少此字段时继续按旧版布局读取和重排。出图预设只提供长图和分页选择，切换这两种版式时保留原长图版本。分页不读取基础长图的排版参数。工作区仍为 v3，不改写对局、配装、游戏码或静态画布的存储格式。

基础长图可用 `longDisplay` 分别记录 `hero`、`soul`、`master` 和 `skill` 的图文模式。只保留 `icons`、`text` 和 `both`，默认依次为图文、图标、图文、图文。无可用图标时仍展示名称。`longDetails` 可保存 `pickNames`、`badges`、`numbers`、`buildNotes`、`skillLevels` 和 `lineupTitle`、`buildsTitle`、`skillsTitle`、`codesTitle`。翻牌名称、翻牌章节标题与技能等级默认关闭。配装原始顺序和编号不受图文设置影响。`longSections.footer` 默认关闭，页尾富文本保存在画布的 `dojo_long_page_footer` 节点，实测高度记入 `longTextHeights.footer`。

基础长图底纸以 `meta.buildRowLayout: "inline-souls"` 标记同高叠放的配套御魂。`"soul-groups"` 是两件套右下错位的旧版，`"soul-stack"` 是多个候选叠放的旧版。`"metric-first"` 是指标在二四六号位之前、御魂未叠放的旧稿。`"columns"` 表示两列顺序相反的旧稿。已有底纸缺省时按 `meta.centeredBuilds` 区分旧版居中行和最初的分层行。首次手动重排以原排版作为合并基线，打开或切换标签不触发迁移。未绑定阵容条目的手工图层若明确指定 `meta.longSection` 且存在同名章节锚点，跟随该章节移动和显隐。普通自由图层仍保持画布坐标。

配装和翻牌中的可识别御魂以 `assetSelector` 保存，记录 `assetLibrary: "yuhun"` 和目录素材 ID。未指定四件套时展示散件（300000）。两件套效果沿用 `yuhun:team-code-two-piece-effect-<id>` 标识，包含七种内嵌菱形图标。散件占位和效果图标只用于展示，不写入游戏套装 ID 列表。未指定四件套时展示目录中的散件（300000）。两件套效果沿用 `yuhun:team-code-two-piece-effect-<id>` 素材标识，包含七种内嵌菱形图标。散件占位和效果图标只用于展示，不写入游戏的套装 ID 列表。旧版自动生成的御魂图片在显式重排时转为同 ID 的素材节点，保留作者移动和样式。用户已改换图片或效果的图层继续保存为图片。

**长图区块**　PVP 的 v3 工作区可保存 `longSections`（cover、description、author、preface、lineups、builds、skills）及 `longDetails`（title、counts、authorAvatar、authorName、authorBio、tactics、buildNames、requirements、skillUse）。只读取已知布尔项。作者信息和前言默认关闭，其他区块默认开启，空区块不占高度。旧版长图配装姓名缺省沿用 `showNames`，阵容码仍使用 `showQr` 和已有的原码恢复规则。折叠面板的状态只属于当前界面。勾选与折叠均不修改阵容和翻牌数据。

长图生成节点通过 `meta.longSection` 标识所属区块。关闭区块时保留其图层和稳定 ID，标记为不可见，并收回高度。`meta.hiddenBeforeSection` 记录原先单独隐藏的节点，恢复区块时不会强制显示这些节点。可选的 `prefaceHeight` 保存前言正文高度，`longTextHeights` 保存长图卷首标题、数量说明、作者名字和简介及章节标题的实测高度。作者头像、名字和简介分别保存在当前画布的图片与文字节点中。未启用过作者信息的旧长图不增加作者节点。只还原已知字段且高度必须在 0 到 14000 之间（不含 0）。富文本仍保存在画布节点中。

**常用作者与题图**　独立版把收藏和两个默认项 ID 存在当前浏览器的 IndexedDB 数据库 `onmyoji-flow.long-content` 中，常用库不随工作区 JSON 导出。作者收藏包含头像来源、名字与简介的纯文本、三项显隐。题图收藏包含图片来源。上传或粘贴的图片以内嵌数据保存，链接仍指向原地址。画布不依赖收藏 ID。设置保存时在同一个 IndexedDB 事务内比对打开时的快照再写入，避免覆盖其他标签页的收藏修改。

**导出水印**　浏览器 localStorage 中的 `watermark.source` 可选 `custom` 或 `author`。旧设置或未知值按自定义文字处理。两种模式都保留 `watermark.text`，跟随作者时只在预览和导出阶段解析名字，不把作者名写入自定义文字或工作区。

空白 PVP 标签页可以通过可选字段 `pendingLongContent` 暂存作者的名字、简介和头像，以及题图地址。首次生成长图时将内容交给对应图层，并删除暂存副本。显隐与高度沿用现有的区块设置。

长图题图默认跟随主题。导入旧画布时，即使题图和内置图不同，打开或调整其他排版选项也会保留原图。切换主题时，未固定的题图会换成新主题的图片。手动替换题图或应用常用题图后，节点的 `meta.fixedCover` 标记让当前图片保持固定，即使它恰好与主题图相同。选择「跟随主题」并应用到当前长图后清除标记，立即恢复当前主题图。

更换 PVP 主题只重建模板生成的美术层，不按主题另存装饰调整。生成文本的颜色随主题更新，手写文字和强调格式保留。复制或自行添加的图层即使与模板装饰同名，也不会因主题切换而清除。重置标记 `resetThemeArt` 和需确认的修改类型 `themeEdits` 只用于本次合并，不写入存档。手动调整恢复原值后不再提示。

长图与分页往返时，长图题图和主标题对应分页第一页的题图及标题。固定题图只沿用在第一页，其他页可以有自己的题图。重排改变第一页的起始队伍时，首图继续跟随第一页。作者头像、署名、简介、前言、章节名、概览和页尾等长图专属字段若有手改，分页期间会将差异暂存到 `teamOutput.longPageEdits`，保存重开仍可恢复。回到长图后按新排版还原并清除此字段。未改动的字段、阵容码和独立图层不写入该字段。若缺少对应字段或涉及分组、连线等外部引用，保留原画布并提示处理冲突。

长图的正文节点通过 `meta.longBodyText` 标记：`true` 表示参与行高计算，`optional` 表示清空后可收起。可选的 `longBodyHeights` 按生成节点的稳定 ID 存储正文实测高度，单位为画布像素。0 只对可收起的字段生效。未测量的字段沿用首次出图的排版计算。旧工作区不需要增加字段即可打开。独立拖入的文字、图片保持原画布坐标，不自动推断所属区块。

手动设置的最小高度保存在文字节点的 `properties.meta.longMinHeight`，只接受大于 0 且不超过 14000 的有限数值。自动排版采用内容高度和最小高度中的较大值，清空可选字段仍会收起本行。恢复自动高度会移除该字段。当前测量高度仍由画布对应的项目设置保存。存档版本不变。

长图的测量值只与当前图层和内容配对。删除头图会关闭 `longSections.cover`。清空或删除标题与数量说明会关闭对应的 `longDetails` 项，并释放原有高度。正文的零高度表示该处已清空。在图层中重填，或在攻略中给这处空白提供新的内容，会恢复该行。换主题、切换显隐不替换手写文案。清空整张画布时移除已失效的测量值。

独立版按文件对象在内存中保存撤销和重做所需的图层快照、`teamOutput` 与当时的名称及默认标记。仅本次会话自动命名的画布随历史回放恢复名称，手动命名后退出名称回放。快照不写入工作区文件，不改变文件版本。导入同 ID 的另一份工作区也会建立新的历史起点。

首次从旧版长图切换到新版布局时，把旧的自动前言保留为可重新开启的前言节点，手改过的旧内容仍受合并检查保护。隐藏阵容码时，已有题注和章节图层保留原 ID 并收起，不生成二维码图片节点。本地重开或重新导入工作区 JSON 后，重新开启即可显示已保存的原码。

头图替换只更新选中图片节点的 `properties.image.url`，保留原图层尺寸和显示模式。上传或粘贴的头图复用普通粘贴图片的压缩规则，不额外保存一份顶层图片地址。

**攻略关联出图**　批量预览和独立版攻略工作区共用 `linkTeamSources` 的配装匹配逻辑，按槽位与 ID 校验已启用的配置，按式神 ID 做跨码查找，先比较配置再做简称。重复且相同的配装可以复用，不同配装不自动择一。与原始顺序绑定的速度最高标记或动态上界不迁移到其他队。配速建议可手动覆盖，匹配结果和提示实时计算。

独立版在 v1 的 `fileList[]` 上保存可选 `teamOutput`，常规卡片沿用内部版本 1，攻略使用内部版本 3。包含来源顺序、标题、说明、出图预设和追加位置。`layout` 可为 `portrait`、`cover` 或 `dojo`。自定义模板以校验过的 `customTemplate` 设计快照保存。旧的 `dojo` 字段兼容读作攻略。每个来源保存稳定 ID、用途、原文件名、展示文案、原码 SHA-256 摘要，以及从 `formation`、`entities`、`editableTargets` 等白名单字段提取的排版数据。工作区不持久化原始长码、截图文件、服务响应包或匹配缓存。显式显示的二维码以普通 PNG 节点保存。`qrModules` 记录含留白的单边格数，以便在 1080 像素宽的原尺寸导出时按整数像素排列。自动保存、数据预览和工作区 JSON 导出使用同一份数据。图中未绘制的原码以 PNG 数据地址写入画布的可选字段 `qrImages`，键由条目 ID、冒号和原码摘要组成。图中已有的码不重复保存。二维码开关只控制成图，分享 JSON 也会分享隐藏的二维码。旧版浏览器存档的 `localQr` 可继续读取。缺少或无法解析来源时仍载入原画布，不根据已有头像猜测阵容。

常规卡片的 `teamCardId` 对应来源 ID，节点按绑定和用途分配稳定 ID，重排时同步更新分组、名称标签和连线。攻略生成的节点用 `properties.meta.dojoEntryId` 关联来源，页级公用装饰另标 `dojoShared`。节点 ID 由来源和页内用途决定。手工图层没有来源，提取模板时清除实例标记。组合页复用 v1 原生节点，页与页紧接，第一张与既有画布之间保留 24 个单位。矩形底纸使用 `linkedPaper_` 开头的稳定节点 ID，按可见底纸的几何位置识别分图边界。嵌入版一次性导入仍按页分配 `teamCardId`。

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

### 文字攻略草稿

`src/utils/guideLab/draft.ts` 定义供侧栏交换的 `GuideDraft`。它与工作区 JSON、模板包和游戏阵容码各自独立。每个对局以 `condition` 表示适用条件，`base` 中的每一项是一套独立阵容，`operations` 保存文字说明。五手各是一组候选，阴阳师另列，未知手位为空数组。旧数据及解析结果仍可包含 `changes`，用手位覆盖或完整阵容表示，底阵索引从零开始。新编辑的对局把这些选择直接写成并列阵容。每组最多 52 套阵容（含旧数据最多 40 条换人），说明最多 110 行，整篇文字和画布容量限制保持不变。配装独立记录套装、两件套、二四六主属性与要求。待确认内容保留在 `unresolved`。缺少配置不补猜。草稿导出不包含令牌、请求参数、原文副本或模型分数。

### 攻略工作区

根文件仍为 v1。PVP 画布的 `fileList[].teamOutput` 使用 [GuideDocument](../../src/types/guideDocument.ts)，内部版本为 3，`layout` 仍为 `dojo`。道馆和斗技共用以下记录，数组顺序就是展示顺序。

- `matchups[]` 每个对局有稳定 ID、适用条件 `condition`、文字说明 `operations` 和多套 `lineups`。每套阵容有独立 ID、名称、按手位排列的 `picks` 和阴阳师候选 `onmyoji`。每手是有序候选数组，首选在第一位，空位用空数组保留。候选可以用数字 ID 或原文名称表示，未收录式神保留原称。
- `configs[]` 每组记录 ID、可选标题和有序 `members`。成员保存稳定键、槽位、式神与配装。各来源的配装均使用下述 `FormationBuild`。手工和 AI 新增配装默认每五人一组，原码的五人和六人配置保持整组。移动不满五人的组也保留原边界。树、编辑窗口、长图和分页共享次序。
- `onmyoji[]` 保存独立技能，`unresolved[]` 保存待核对项。两者均有稳定 ID。
- 阵容或配置组的可选 `game` 保留原码独有的槽位信息、关联摘要、技能与配装还原所需的信息。不会复制整份解码响应。改变候选后原二维码仍指向原阵容。文字导入的 `importInfo` 保留原项目 ID、标题和主题，用于旧图合并。仅旧版变阵注释图在首次同步前保留 `legacyNotes`，完成合并后移除。

打开旧的 `dojo`、`guideOutput`、v1 的 `teamOutput.entries` 与 `teamOutput.guide`，或 v2 有序攻略时，保留原图次序。v2 的 `build.target`、文字配装和 `buildRef` 在读取时转换，后续保存只写一份 v3 攻略。旧变阵按原手位展开为并列阵容，原有变阵标识沿用为阵容标识。独立草稿的输入限制不变。只有工作区读取和编辑展开后的内容时才允许继承手位增加的文本量。工作区保留原画布标识、变换、手工图层和出图预设。缺少有效来源时仍保留画布。

独立阴阳师配置按 `guideHeroKey` 归一化，导入、追加和恢复时同名条目合并。按原顺序保留首条名称与标识、去重后的技能，以及旧 `when` 字段中的历史信息。单套翻牌的阴阳师候选去重，不限制不同阵容复用同一阴阳师。编辑窗口不再提供技能适用条件、配装备注等文字输入。

#### 配装与翻牌引用

[FormationBuild](../../src/types/formationBuild.ts) 不依赖 UI、草稿格式或游戏协议。阵容码、手动编辑和文字草稿在写入工作区时使用同一结构。配装成员的 `build` 和翻牌自带的 `build` 都使用此类型。槽位由外层成员或手位决定，移动展示顺序不会改动引用。

- `build.id` 唯一标识一套配装，`shikigamiId` 表示式神。已识别的文字名称映射到素材目录 ID，未知或有歧义时保留原名。翻牌候选用 `buildId` 引用具体配装，可以只选式神。原码配装标识由来源 ID 与原槽位组成，文字配装沿用已有 UUID 或稳定的成员键。同名式神的不同配装各有独立标识，不能使用数组位置或名称替代。失效引用不自动替换，单独调整引用不会让原码失效。
- `metricId` 和 `targetScore` 记录计算指标及其下限。`ranges` 记录各属性约束，单边范围省略未给出的端点。速度下限与计算指标下限分开保存。区间中的百分数用百分点，如 100 表示 100%，`extraAttributes` 的额外百分比使用比率，如 0.1 表示 10%。
- `mainStats` 以 2、4、6 为键。`suitRequirements` 表示套装或两件套效果，效果 ID 0 是有效的攻击加成。`suitChoices` 表示同一要求下的有序备选。游戏原始槽位上的备选短 ID、无匹配槽位的目标和目标顺序由游戏适配器保留。对存在备选的组，不能把解码器返回的第一套当作唯一选择。
- `wording` 记录简称、未识别条件、建议、备选与描述顺序。保留无法可靠换算的相对速度和未注明单位的文字，不猜数值。数值发生变化时按新值生成显示文案。`notes` 保留原配装备注。
- 编码时仍需满足游戏接口的独立校验。没有选择单一候选、缺少必填属性或区间单侧缺失时，不应自动补全。Flow 本次没有集成编码请求，也不保存模板长码。

独立文字草稿的 `draft.builds[].buildId` 为可选的小写 UUID。基础阵容和变阵都可写入 `buildRefs`，键为手位 1–5，值为与该手候选一一对应的配置 ID 或 `null` 数组。在 `picks` 和 `fullPicks` 中第一手是数组索引 0，在 `pickOverrides` 中是键 1。导入校验标识唯一、候选数量和式神匹配。移除候选同步移除对应位置，删除配装或更换配装式神则解绑并保留原翻牌名称。旧版无引用草稿继续按原方式读取。

攻略的 `game.edited` 和常规卡片的 `entries[].edited` 为可选的 `true`。修改阵容成员、技能、码内说明或御魂目标后标记，展示标题和攻略文案调整不触发。保留原码摘要以标识来源，已修改的条目不作为解码缓存。可继续展示原二维码。重复导入时可取消或新增队伍，原队伍的内容和缺码状态保持不变。手动新增的攻略队伍也标记为 `edited: true`，无原码摘要和 `qrModules`。新增时使用一个阴阳师和五个式神槽，保留空位。导入的六槽和七槽阵容继续使用原来的槽数与顺序。

文字翻牌和阴阳师头像使用已有的 `assetSelector`。新增可选属性 `NodeProperties.assetFit = "cover"` 让图片铺满圆形外框。未设置时沿用原来的 85% 缩放，既有画布、攻略和常规阵容保持原来的显示方式。

AI 服务配置和凭据单独存放在当前站点 IndexedDB 的 `onmyoji-flow.guide-keys` 数据库中（版本 1）。`providers` 表的 `service-config` 记录隐藏列表和各自建服务的 ID、名称、地址、默认模型和已读取的模型列表。可选的 `presets.openai` 和 `presets.deepseek` 保存 `model` 与 `models`，缺省时沿用内置默认值。凭据另按 `openai`、`deepseek` 或 `custom-<UUID>` 存放不可导出的 CryptoKey、随机 IV 和 AES-GCM 密文。预置服务用原服务标识作为附加认证数据，兼容已有凭据。自建服务额外绑定接口地址。替换时重建密钥，清除或删除时移除对应凭据，更换地址时不沿用旧密钥。配置和凭据变更在同一事务中保存。浏览器内加密无法防护同源恶意脚本。凭据不参与工作区、模板和攻略草稿的序列化。草稿读取时允许单个二四六主属性用字符串表示，校验后仍规范化为候选数组。
