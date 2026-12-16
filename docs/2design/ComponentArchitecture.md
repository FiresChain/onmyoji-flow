# 组件化改造设计文档

## 阵容模板（2026-09）

`src/configs/originals` 生成六套常规 Flow 图。六款题图各用一个固定图片节点保存内嵌的 WebP，边线、题签等装饰由独立的矢量节点绘制。文字、头像、御魂和阵容码分别绑定到标准节点。月下神社与星轨阵列预留第六位式神，空位随作用域隐藏。四款横排设计按槽数生成列，导出副本沿用既有横排扩展。模板管理器与 `build:originals` 共用 `createOriginalBundle`，只从原创设计清单构建副本，不读取当前用户模板库。

`ImagePanel` 允许为图片选择题图动效。`ImageAtmosphere` 只在题图边界内用 Web Animations API 播放小型装饰，响应系统的减少动态效果设置，卸载时取消播放。画布导出保留效果名称，PNG 快照使用静止画面。替换底图不影响阵容绑定。

「文件」菜单提供保存当前设计、管理阵容模板的入口。嵌入版的「阵容码出图」弹窗只在阵容码模式下处理图片粘贴。粘贴、点选图片和主动读取剪贴板共用本地识码及批量预览流程，关闭弹窗或切换来源会使未完成的识别失效。普通文字粘贴由输入框处理。

`useTeamTemplates` 在每个 Toolbar 实例中管理当前模板选择、捕获草稿与模板编辑文件来源。
`TeamTemplateDialogs` 提供保存及管理界面。保存窗口左侧是紧凑的模板结构树，右侧合并为预览和绑定面板：选择字段后，绑定面板显示当前画布节点、兼容候选项和“不绑定”；预览会高亮对应节点。技能和御魂在树中是资源集合，不生成 1–10 的预设项。
式神结构支持 `expanded` 和 `repeat`：前者逐个绑定式神 1–6，后者选择一个成员分组原型，并设置水平／竖直方向和间距。每次导入根据解码槽位数选择同一内置模板的六槽或七槽布局，混合批次逐队处理。属性面板仍可编辑单个元素的样式，并将额外元素保留为固定内容。
`TeamTemplatePreview` 使用隔离的 LogicFlowScope。「放大查看」创建独立只读预览，支持适应整图、适合宽度与缩放滚动。关闭时释放实例并恢复焦点，Esc 留在外层对话框。
本地持久化模板可共享读取；实例内草稿及运行中的画布不通过全局单例共享，其他实例保存默认值不会切换当前实例画布。

`guidePhrases.ts` 负责已核实的御魂双套简称、可逆的主属性分隔和面板阈值简写。`guideSpeed.ts` 按槽位计算确定关系与可选建议。名称标签可按模板配置保留全名。动态文本在导入时按文本框尺寸测量，必要时缩小字体并在无法容纳时给出提示。固定装饰和模板原件保持原样。

`guideBounds.ts` 只在展示阶段按式神 ID 识别常见属性的默认端点。通用攻略字段、成员范围和全队要点共用 `guideRanges`。若一个区间双端都省略，隐藏其文字并跳过对应汇总条件。合并时比较简化后的约束，避免因不同式神的默认上限不同而重复。仅在“攻略建议”下按宽区间下限简写暴击。御魂图标沿用成员槽位的资源绑定。同一槽位已有攻略配装文字且关闭资源名称时，仅显示与对应套装名一致、有头像且启用配装的图标。多选组合和属性效果仍由文字说明。

`TeamPresentationOptions` 由导入弹窗和作者面板共用。`guidePresentation.ts` 根据可用绑定裁剪选项。模板副本保留展示偏好，导入弹窗中的「存为新模板」直接复制来源设计与当前显示设置，清空动态码，保留原默认模板。模板库使用本地样例展示带偏好的设计。

`templateFields.ts` 定义整队、阴阳师、各式神槽可选的数据字段。`TemplateFieldShelf`、右栏和模板结构树使用同一目录。左侧点击或拖放直接创建带绑定的原生元素，组合提供六个可分开调整的元素。已放置数量和定位依赖当前编辑器的事件，切换标签后重建。定位由宿主同步给当前 FlowEditor 的属性面板。宿主与组件库使用各自的 LogicFlow 实例。

`TeamFieldBindingEditor` 在属性面板编辑当前画布，在保存窗口仅编辑模板草稿。同一文字可有多个绑定位置，绑定图标时防止重复使用同一资源槽。内置资产名称和素材关联继续由原机制管理。样式面板写入已存在的 `textStyle`，设置垂直对齐的文字占满实际节点高度。

`displayFields.ts` 复用配速、简称、属性边界和重点汇总。只生成已绑定的内容，保留固定坐标。独立文本框能分别选择表达，缺值时跳过前后缀，明确配置的备用文案不会改变输入。汇总与个人速度独立于成员可见性过滤。普通文字进行必要的数字强调或主属性换行，手工富文本保留首个样式。原码对照读取当前成图，保留重复引用和作者文案。

`GuideRuleEditor` 共用于单码导入、模板草稿和离线试排。识别速览底纸或自由展示字段后启用。`guideRules.ts` 在模板载入和临时覆盖时校验简称、颜色、显隐和顺序。成员文本、重点、汇总和原码对照共用显示过滤，速度推断始终读取完整输入。旧模板保留现有显示方式。`briefLayout.ts` 以底纸为定位基准，每次从头排列可见栏目，避免捕获成图再换顺序时累积位移。

单码预览和确认共用 `prepareTeamCodeImport`。单次打开弹窗时，以码和校验开关为键复用解码结果，切换展示只重新排版。输入或模板变化时取消过期预览的写回，关闭后清除缓存。预览使用隔离的 LogicFlow 实例，只有确认导入才修改工作区。

`guideSummary.ts` 比较按成员和按条件的组合，合并时保留每项约束的适用成员。重复角色按原槽顺序编号。兼容的旧速览布局由现有素材、文字、分组、色块和二维码节点构成，`briefLayout.ts` 在生成时重排纵向行、加成、汇总及说明区域。依靠命名底纸识别该设计，重映射 ID 后仍可从成图提取。任意自由布局不套用这套位置规则。

`guideFocus.ts` 根据作者的优先级输出重点行和剩余成员字段。普通指标和计算加成不参与前置。速度计算继续使用完整输入，避免因前置“速度最高”失去关联。相同条件先按作用槽位归并，再连接攻击、生命、防御中具有共同端点的闭区间。无法唯一连接的范围分列。摘要文本通过 `guideSummaryHtml` 转义后写入可编辑的文字节点。速览的 `layoutBrief` 按文字高度给重点留出位置，默认放在配速下方、成员行上方。没有重点时收起此区。

单码预览的 `TeamGuideComparison` 读取临时的无长码投影、有效展示设置和本次图节点。对照表复用显示规则并检查绑定，建议配速另附按码条件。换码、关闭和异步请求失效时清空旧对照。表格和复制操作不修改原码或画布，复制内容仅含当前配速和要点。手机试排页复用同一组组件和模板处理函数。

模板结构树可选择标题、说明、配速链及二维码。标题与说明同时识别原有 `guide` 和普通 `text` 绑定。预览和保存共用 `captureDraftTemplate` 生成独立快照，`previewCapture` 默认用本地六槽或七槽样例试套。真实码模式下点「解析并试套」才调用现有解码服务。长码或选图、临时投影和二维码仅在当前保存窗口中使用。切换样例、改输入或关闭窗口会丢弃旧结果，迟到的请求不能覆盖新预览。修改展示设置复用本次投影。试套不写入模板库或工作区。只有一个已绑定的式神头像时可以在草稿内建立重复原型。独立版和显示工具栏的嵌入版都可以从字段库直接打开本次试套。编辑副本独立打开，选用模板和持久化默认模板分开。

### 试套时按成员编辑

参考御魂项目 ManualTargetEditor 的槽位、套装和二四六分区。Flow 展示解析结果，修改范围是设计草稿。顶部 `TeamSlotStrip` 按槽位识别同名成员，方向键和 Home、End 可切换。桌面预览和 `TeamSlotFields` 互相定位，窄屏把成图切为单独视图。全局设置通过原有的 `TeamPresentationOptions` 修改。

`TemplateTrialStudio` 接受设计草稿、试套投影、显示偏好和本次的 ID 映射。每次换样本或修改会生成新预览。字段以原始设计 ID、槽号和字段名为稳定标识，避免每次重排导致输入焦点丢失。重复成员和自动补列保留对实际原型的引用。单个字段的修改只复制相应节点，始终沿用原绑定的字段和槽号。批量同步仅匹配同类型、同字段、每个式神恰好一份且不共享原型的目标。保留各自位置、尺寸和来源。撤销同步恢复这一批提交前的内容，撤销本项恢复进入试套时的设置。简称属于模板规则，另行恢复。

模板库「试套与调整」直接复制设计与重复规则到独立草稿，始终保存为新副本，不关联当前画布。字段面板「试套这个字段」则从当前画布创建草稿，按选中节点定位。「使用本卡」只接受当前单卡上唯一的动态 PNG 二维码，固定图片和外部 URL 不触发读取。用户主动点击后才把图片交给原来的识码与解码流程。关闭或切换数据源时清空临时输入并废弃旧请求。

模板结构树只选择字段，不直接修改绑定；字段选择“不绑定”后保存为 `hidden`，导入时不生成该节点。额外元素从预览中选择后可保留为固定内容。这样自由画布不需要反向重建为刚性的布局模型。
阵容码导入依次执行解码、显示投影适配、单队模板实例化及校验。`useTeamBatchImport` 在当前导入弹窗中暂存每张图片的处理结果、显示标题和顺序。重选只重试目标项，关闭后丢弃未确认的结果。`TeamBatchPreview` 只编辑草稿。
独立画布按文件 ID 和文件列表整体替换恢复图，分别应用缩放和位移。窄屏通过底栏切换组件库和属性面板。`TeamCardActions` 只在点选带实例标记的节点后出现。移动时只将最外层节点交给 LogicFlow，避免嵌套成员重复平移。删除前检查锁定、跨卡分组和跨卡连线，并请求用户确认。

确认时，`useToolbarImportExportCommands` 从当前作用域读取实时画布，`stackTeamCards` 一次合成排好位置的图并保留原节点与图层。选择新标签时只合成此次输入的各队。JSON 工作区导入仍沿用原有逻辑。
`useFilesStore.addGraphTab` 用于在独立文件打开模板设计副本，遵守当前 LogicFlowScope 和文件切换边界。

独立应用与嵌入 edit 模式共用模板界面；preview 模式仅渲染生成后的 GraphData。
`EditorConfig.theme` 保持原含义，不作为阵容模板选择接口；本次不增加组件公开 props 或 expose 方法。

### 嵌入版阵容码出图的三种排版

`TeamOutputTabs` 控制弹窗顶部的横版、竖版和道馆。 `useTeamOutput` 在当前实例中区分默认竖版与用户手选。 `hasLinkedPair` 只在整队开启配装和整队明确关闭配装的两类输入之间找到可关联的式神 ID 时才触发自动建议。手选优先。 `DojoInputs` 的两块输入按用途接收选择、拖放、粘贴和追加。按行保存用途，已处理的粘贴不再重复触发弹窗的导入逻辑。

竖版继续走原有单队模板。横版共用解码及预览缓存，`createTeamVideoCover` 使用六款原创题图和颜色生成 1280 × 720 的普通编辑节点。预览和导入使用相同的标题处理。横版与道馆不会添加新的单队模板或修改已保存的默认值。

`TeamBatchPreview` 切到道馆时，`useLinkedBatch` 将当前顺序、逐项用途和展示文案交给 `linkTeams`。调整用途、顺序、风格和文案不需要重新读取服务。缓存以码和校验状态为键。生产端点的批量请求由当前实例串行处理，间隔至少 2.6 秒，给 10 秒 5 次的入口限制留一次预检。收到可读的 429 后按 Retry-After 冷却，未给时间时等待 10.4 秒，最多补试一次。关闭弹窗、切换校验或卸载会中止待处理请求。

`createLinkedPages` 使用六款内置设计的题图、配色和普通节点。预览和画布共用分页算法，关联出图不改变单队模板协议。截图以一次 LogicFlow 快照为准，按页底纸相对整图的位置裁切，保留用户在画布上的修改。分图通过 fflate 打包，按图上位置排序。

### 独立版阵容工作区

`App.vue` 用 `useDojoWorkspace` 连接文件仓库、阵容树、图层和当前编辑器。每个根绑定一个可见标签。切换标签页或点击带来源的节点会同步高亮树上的条目，可用 Link with Editor 关闭跟随。独立版文件菜单和树标题栏都通过 `openWorkspaceFile` 直接打开 JSON 文件选择器。模板管理器将选中的设计发送到工作区。首次打开编辑器不自动弹更新日志。

独立版在挂载后解绑当前 LogicFlow 实例自带的复制和粘贴快捷键，交由浏览器分发原生事件。画布选区只在当前实例中保存，系统剪贴板只记录随机引用。该引用匹配才粘贴节点，复制外部图片后旧选区不会抢占粘贴。输入框、富文本和弹窗保留原生行为。

阵容树的分组优先指定用途。选择文件时粘贴投向当前画布，点击树留白取消高亮后，下一次粘贴会先验证、再新建常规画布。取消和失败不创建标签页。内部选区粘贴到新文件时会同时复制组内成员和内部连线，解除原队的来源关联。独立版的图片粘贴先在本地读码，检查 `#TA#`、Base64 和 zlib 头，只有通过初筛的码才进入解码队列。普通图片和其他二维码用 `insertPastedImage` 插入当前视口中心，切走画布时废弃迟到的结果。文件选择器与拖到树上的图片仍按显式阵容导入处理。常规与道馆只允许空画布互转，打开菜单及执行前均检查活动画布的实时节点和边，非活动画布读取已保存图。

独立版的 `TeamImportMask` 使用原生模态对话框。识别、解码和排版共用工作区的 `busy` 状态，期间编辑器容器为 `inert`。遇到粘贴选择或重复码确认时，只显示可交互的 `TeamPasteDialog`。取消按钮和 Esc 都通过当前批次的 AbortController 停止处理，旧批次结束时不会移除新批次的遮罩。

`useTeamPasteChoices` 在单个工作区实例中处理选择与取消，首次识别和同画布重复项分别记忆在浏览器的 `onmyoji-flow.team-paste.v1`。偏好不写入画布。查重基于当前画布的原码摘要及本批次已识别的码，汇总后再发解码请求。已有来源或本批已解码的同码会复用展示数据。切走标签页时取消待处理的选择。缺失的二维码可单独补回。

左下角齿轮控制下区出图预设，和上区阵容、组件、图层独立显隐。上下区同开时分隔条可以在 20% 到 80% 之间调整。电脑保留组合和比例，手机抽屉单独维护临时状态。关闭侧栏不影响粘贴。常规方向、风格和开关沿用已有解码数据。

`useWorkspaceSidebar` 统一管理独立版的阵容、组件和图层宽度。默认 280 px，桌面下限 248 px，上限按可用画布空间动态限定，最多 440 px。小于 720 px 时改用浮层抽屉，不改变桌面宽度偏好。组件库仅在独立版交给外层调整宽度，嵌入版保留原有拖动手柄。侧栏偏好写入浏览器的 `onmyoji-flow.workspace-sidebar.v1`，与工作区 JSON 分开。

树内拖动和「移动到」菜单共用 `TeamTransfer`，按来源画布、条目 ID、目标画布、分组和锚点位置移动。`useTeamWorkspaceDrag` 只在当前树内记录拖动来源，浏览器拖放数据只放操作标记。外部文件拖放仍走批量导入。

`planTeamTransfer` 校验用途与锚点并生成新顺序。跨页时先读取来源图中的二维码，分别基于两边的预设生成、合并和校验布局。活动页取实时图，非活动页取已保存的图。只有目标页渲染成功才更新两边的来源，随后定位目标条目并保存。移动不调用解码接口，页面模式和独立手工图层保持不变。

`buildRegularGraph` 生成常规竖版或横版，`buildDojoGraph` 生成关联排版。`mergeDojoGraph` 对比上次生成布局、实时画布和新布局，逐字段保留改动和位移，手动元素只在图层列出。若重排会破坏手工修改、分组或连线则中止。校验通过后渲染并同步工作区。LogicFlow 复用同 ID 视图时，`useNodeAppearance` 在重绘后读取新模型。仅在宿主订阅时序列化完整图变更事件。

### 道馆长图与文案

独立版的 `DojoPresetPanel` 在道馆下提供长图与分页切换。标题、前言和逐队打法先在本地草稿中编辑，保存时按来源 ID 合并，只提交发生变化的文案。未编辑的操作仍可使用码内说明。切换画布、重排或开始导入会关闭旧草稿。

`buildDojoGraph` 复用匹配结果和原生排版节点。分页版使用 `createLinkedPages`，长图版使用 `createDojoLongPage` 生成一张连续底纸。题图和前言只出现一次。长图的配装表共用一个表头，按来源顺序逐行排版，跳过空组。翻牌保持原始站位，按阴阳师及技能组合汇总适用的阵容编号，附录按翻牌与配置分排二维码。定位时以正文范围为准，避开整张底纸和附录。普通模板和嵌入版仍使用原有排版路径。

## 背景与目标

### 为什么需要组件化改造

**当前状态**：
- onmyoji-flow 是一个独立的单页应用（SPA）
- 只能作为独立应用运行
- 无法嵌入到其他项目中

**目标**：
- 将 onmyoji-flow 改造为可嵌入的 Vue 组件
- 支持在 onmyoji-wiki 中作为块插件使用
- 保持独立应用功能不变（双重角色）

### 预期效果

**角色 1：独立编辑器**（保持不变）
- 完整的流程图编辑应用
- 支持本地运行和使用
- 完整的 UI（工具栏、组件库、属性面板）

**角色 2：可嵌入组件**（新增）
- 作为 onmyoji-wiki 的块插件
- 支持预览/编辑模式
- 轻量级，只包含核心编辑功能
- 数据接口清晰

---

## 技术方案

### 核心思路

**不修改现有代码，创建独立的嵌入式组件**

```
onmyoji-flow/
├── src/
│   ├── App.vue                    # 独立应用（保持不变）
│   ├── YysEditorEmbed.vue         # 嵌入式组件（新增）⭐
│   ├── components/                # 共享组件
│   │   ├── flow/
│   │   │   ├── FlowEditor.vue     # 画布核心（共享）
│   │   │   ├── PropertyPanel.vue  # 属性面板（共享）
│   │   │   └── ComponentsPanel.vue # 组件库（共享）
│   │   └── Toolbar.vue            # 工具栏（共享）
│   └── ts/
│       ├── useStore.ts            # 状态管理（共享）
│       └── useLogicFlow.ts        # LogicFlow 封装（共享）
└── dist/                          # 构建输出
    ├── onmyoji-flow.es.js         # ES Module（库模式）
    └── onmyoji-flow.umd.js        # UMD（库模式）
```

### 架构设计

#### 1. 双模式架构

```
┌─────────────────────────────────────────────────────────┐
│                    onmyoji-flow 项目                       │
├─────────────────────────────────────────────────────────┤
│                                                          │
│  ┌──────────────────┐         ┌──────────────────┐     │
│  │   独立应用模式    │         │   嵌入组件模式    │     │
│  │   (App.vue)      │         │ (YysEditorEmbed) │     │
│  └──────────────────┘         └──────────────────┘     │
│          │                            │                 │
│          └────────────┬───────────────┘                 │
│                       ↓                                 │
│              ┌─────────────────┐                        │
│              │   共享核心组件   │                        │
│              ├─────────────────┤                        │
│              │ FlowEditor.vue  │                        │
│              │ PropertyPanel   │                        │
│              │ ComponentsPanel │                        │
│              │ Toolbar         │                        │
│              └─────────────────┘                        │
│                       ↓                                 │
│              ┌─────────────────┐                        │
│              │   状态管理层     │                        │
│              ├─────────────────┤                        │
│              │ useStore        │                        │
│              │ useLogicFlow    │                        │
│              │ useCanvasSettings│                       │
│              └─────────────────┘                        │
│                                                          │
└─────────────────────────────────────────────────────────┘
```

#### 2. 嵌入式组件模式切换

```
┌─────────────────────────────────────────────────────────┐
│              YysEditorEmbed 组件                         │
├─────────────────────────────────────────────────────────┤
│                                                          │
│  Props: { mode: 'preview' | 'edit', data: GraphData }   │
│                                                          │
│  ┌──────────────────┐         ┌──────────────────┐     │
│  │   预览模式        │         │   编辑模式        │     │
│  │   (preview)      │         │   (edit)         │     │
│  ├──────────────────┤         ├──────────────────┤     │
│  │ ✅ 画布（只读）   │         │ ✅ 画布（可编辑） │     │
│  │ ❌ 工具栏        │         │ ✅ 工具栏         │     │
│  │ ❌ 组件库        │         │ ✅ 组件库         │     │
│  │ ❌ 属性面板      │         │ ✅ 属性面板       │     │
│  │ ❌ 交互          │         │ ✅ 完整交互       │     │
│  └──────────────────┘         └──────────────────┘     │
│                                                          │
│  Emits: { 'update:data', 'save', 'cancel', 'error' }    │
│                                                          │
└─────────────────────────────────────────────────────────┘
```

---

## 数据模型

### Props 接口

```typescript
interface YysEditorEmbedProps {
  // 初始数据（LogicFlow GraphData 格式）
  data?: GraphData

  // 模式：preview（预览）/ edit（编辑）
  mode?: 'preview' | 'edit'

  // 尺寸
  width?: string | number
  height?: string | number

  // UI 控制（仅在 edit 模式有效）
  showToolbar?: boolean
  showPropertyPanel?: boolean // 编辑模式下控制属性面板显示
  showComponentPanel?: boolean

  // 配置选项（最小实现已生效：grid/snapline/keyboard）
  config?: EditorConfig
}

// LogicFlow 标准数据格式
interface GraphData {
  nodes: NodeData[]
  edges: EdgeData[]
}

interface NodeData {
  id: string
  type: string
  x: number
  y: number
  properties?: Record<string, any>
  text?: { value: string }
}

interface EdgeData {
  id: string
  type: string
  sourceNodeId: string
  targetNodeId: string
  properties?: Record<string, any>
}

// 编辑器配置（当前最小实现：grid/snapline/keyboard）
interface EditorConfig {
  // 画布配置
  grid?: boolean
  snapline?: boolean
  keyboard?: boolean

  // 主题
  theme?: 'light' | 'dark'

  // 语言
  locale?: 'zh' | 'ja' | 'en'
}
```

### Emits 接口

```typescript
interface YysEditorEmbedEmits {
  // 数据变更（实时）
  'update:data': (data: GraphData) => void

  // 保存（用户点击保存按钮）
  'save': (data: GraphData) => void

  // 取消（用户点击取消按钮）
  'cancel': () => void

  // 错误
  'error': (error: Error) => void
}
```

### 默认值

```typescript
const defaultProps = {
  mode: 'edit',
  width: '100%',
  height: '600px',
  showToolbar: true,
  showPropertyPanel: true, // 编辑模式默认显示属性面板
  showComponentPanel: true,
  config: { // 当前最小实现已生效（grid/snapline/keyboard）
    grid: true,
    snapline: true,
    keyboard: true,
    theme: 'light',
    locale: 'zh'
  }
}
```

### 契约状态（2026-03）

1. `showPropertyPanel`：在 `mode='edit'` 下生效，用于控制右侧属性面板显示；默认值 `true`。
2. `config`：当前最小可用实现已生效 `grid/snapline/keyboard` 三项。
3. `config` 其余字段（如 `theme/locale`）仍为兼容保留，暂未接入运行时消费。

---

## 实现细节

### 1. YysEditorEmbed.vue 组件结构

```vue
<template>
  <div
    class="yys-editor-embed"
    :class="{ 'preview-mode': mode === 'preview' }"
    :style="containerStyle"
  >
    <!-- 编辑模式：完整 UI -->
    <template v-if="mode === 'edit'">
      <!-- 工具栏 -->
      <Toolbar
        v-if="showToolbar"
        @save="handleSave"
        @cancel="handleCancel"
      />

      <!-- 主内容区 -->
      <div class="editor-content">
        <!-- 左侧组件库 -->
        <ComponentsPanel v-if="showComponentPanel" />

        <!-- 中间画布 -->
        <FlowEditor
          ref="flowEditorRef"
          :initial-data="data"
          @graph-data-change="handleDataChange"
        />
      </div>
    </template>

    <!-- 预览模式：只有画布 -->
    <template v-else>
      <FlowEditor
        ref="flowEditorRef"
        :initial-data="data"
        :readonly="true"
      />
    </template>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted } from 'vue'
import FlowEditor from './components/flow/FlowEditor.vue'
import Toolbar from './components/Toolbar.vue'
import ComponentsPanel from './components/flow/ComponentsPanel.vue'
import type { GraphData, EditorConfig } from './ts/schema'

// Props
const props = withDefaults(defineProps<{
  data?: GraphData
  mode?: 'preview' | 'edit'
  width?: string | number
  height?: string | number
  showToolbar?: boolean
  showPropertyPanel?: boolean // 编辑模式下控制属性面板显示
  showComponentPanel?: boolean
  config?: EditorConfig // 最小实现已生效（grid/snapline/keyboard）
}>(), {
  mode: 'edit',
  width: '100%',
  height: '600px',
  showToolbar: true,
  showPropertyPanel: true, // 编辑模式默认显示属性面板
  showComponentPanel: true
})

// Emits
const emit = defineEmits<{
  'update:data': [data: GraphData]
  'save': [data: GraphData]
  'cancel': []
  'error': [error: Error]
}>()

// Refs
const flowEditorRef = ref<InstanceType<typeof FlowEditor>>()

// Computed
const containerStyle = computed(() => ({
  width: typeof props.width === 'number' ? `${props.width}px` : props.width,
  height: typeof props.height === 'number' ? `${props.height}px` : props.height
}))

// Methods
const handleDataChange = (data: GraphData) => {
  emit('update:data', data)
}

const handleSave = () => {
  try {
    const data = flowEditorRef.value?.getGraphData()
    if (data) {
      emit('save', data)
    }
  } catch (error) {
    emit('error', error as Error)
  }
}

const handleCancel = () => {
  emit('cancel')
}

// 公开方法（供父组件调用）
const getGraphData = () => {
  return flowEditorRef.value?.getGraphData()
}

const setGraphData = (data: GraphData) => {
  flowEditorRef.value?.setGraphData(data)
}

defineExpose({
  getGraphData,
  setGraphData
})

// 监听 data 变化
watch(() => props.data, (newData) => {
  if (newData && flowEditorRef.value) {
    flowEditorRef.value.setGraphData(newData)
  }
}, { deep: true })

// 初始化
onMounted(() => {
  if (props.data && flowEditorRef.value) {
    flowEditorRef.value.setGraphData(props.data)
  }
})
</script>

<style scoped>
.yys-editor-embed {
  display: flex;
  flex-direction: column;
  background: #f5f5f5;
  overflow: hidden;
}

.editor-content {
  display: flex;
  flex: 1;
  overflow: hidden;
}

.preview-mode {
  background: transparent;
}
</style>
```

### 2. 状态隔离策略

**问题**：同页多实例嵌入时，若沿用模块级共享状态，会出现跨实例互相污染（画布实例、画布设置、store 写入目标串扰）。

**已落地方案（Phase 1）**：以 `LogicFlowScope` 作为实例边界，三层隔离对齐到同一 scope。

```typescript
// YysEditorEmbed.vue
import { createPinia } from 'pinia'
import { useFilesStore } from '@/ts/useStore'
import { createLogicFlowScope, provideLogicFlowScope } from '@/ts/useLogicFlow'

// 1) 每个嵌入实例创建独立 Pinia
const localPinia = createPinia()

// 2) 每个嵌入实例创建并 provide 独立 LogicFlowScope
const logicFlowScope = provideLogicFlowScope(createLogicFlowScope())

// 3) store 显式绑定当前 scope，确保 updateTab/switch/save 读写本实例画布
const filesStore = useFilesStore(localPinia)
filesStore.bindLogicFlowScope(logicFlowScope)
```

```typescript
// FlowEditor.vue / useCanvasSettings.ts
import { useLogicFlowScope, setLogicFlowInstance } from '@/ts/useLogicFlow'
import { useCanvasSettings } from '@/ts/useCanvasSettings'

const scope = useLogicFlowScope()
setLogicFlowInstance(lfInstance, scope)
const { selectionEnabled, snapGridEnabled, snaplineEnabled } = useCanvasSettings(scope)
```

实现要点：
1. `useLogicFlow` 使用 `Map<LogicFlowScope, LogicFlow>` 管理实例，组件卸载时按 scope 销毁。
2. `useCanvasSettings` 使用 `Map<LogicFlowScope, CanvasSettingsState>` 管理画布设置，跨实例不共享开关状态。
3. `useStore` 通过 `bindLogicFlowScope(scope)` 显式绑定画布来源，避免切换文件时误写其他实例数据。

### 3. 样式隔离策略

**问题**：避免样式冲突

**方案**：
1. 使用 scoped styles
2. 添加命名空间前缀 `.yys-editor-embed`
3. 使用 CSS Modules（可选）

```vue
<style scoped>
.yys-editor-embed {
  /* 所有样式都在这个命名空间下 */
}
</style>
```

### 4. 构建配置

#### vite.config.ts（库模式）

```typescript
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { resolve } from 'path'

export default defineConfig({
  plugins: [vue()],

  build: {
    lib: {
      // 入口文件
      entry: resolve(__dirname, 'src/YysEditorEmbed.vue'),
      name: 'YysEditor',
      // 输出文件名
      fileName: (format) => `onmyoji-flow.${format}.js`
    },
    rollupOptions: {
      // 外部化依赖（不打包进库）
      external: ['vue', 'element-plus'],
      output: {
        // 全局变量名
        globals: {
          vue: 'Vue',
          'element-plus': 'ElementPlus'
        }
      }
    }
  }
})
```

#### package.json

```json
{
  "name": "@rookie4show/onmyoji-flow",
  "version": "0.1.0",
  "type": "module",
  "main": "./dist/onmyoji-flow.umd.js",
  "module": "./dist/onmyoji-flow.es.js",
  "exports": {
    ".": {
      "import": "./dist/onmyoji-flow.es.js",
      "require": "./dist/onmyoji-flow.umd.js"
    },
    "./style.css": "./dist/onmyoji-flow.css"
  },
  "files": [
    "dist/onmyoji-flow.css",
    "dist/onmyoji-flow.es.js",
    "dist/onmyoji-flow.es.js.map",
    "dist/onmyoji-flow.umd.js",
    "dist/onmyoji-flow.umd.js.map"
  ],
  "scripts": {
    "dev": "vite",
    "build": "vite build --config vite.config.lib.js",
    "build:lib": "vite build --config vite.config.lib.js"
  },
  "peerDependencies": {
    "vue": "^3.3.0",
    "element-plus": "^2.9.0",
    "pinia": "^3.0.0",
    "@logicflow/core": "^2.0.0",
    "@logicflow/extension": "^2.0.0",
    "@logicflow/vue-node-registry": "^1.0.0"
  }
}
```

---

## 使用示例

### 在 onmyoji-wiki 中使用

```vue
<template>
  <div class="yys-editor-block">
    <!-- 预览模式 -->
    <div v-if="!isEditing" @click="startEdit">
      <YysEditorEmbed
        mode="preview"
        :data="flowData"
        :height="400"
      />
      <button class="edit-btn">✏️ 编辑流程图</button>
    </div>

    <!-- 编辑模式（弹窗） -->
    <el-dialog v-model="isEditing" fullscreen>
      <YysEditorEmbed
        mode="edit"
        :data="flowData"
        :height="'100%'"
        @save="handleSave"
        @cancel="handleCancel"
        @error="handleError"
      />
    </el-dialog>
  </div>
</template>

<script setup>
import { ref } from 'vue'
import { YysEditorEmbed } from '@rookie4show/onmyoji-flow'
import '@rookie4show/onmyoji-flow/style.css'

const isEditing = ref(false)
const flowData = ref({
  nodes: [],
  edges: []
})

const startEdit = () => {
  isEditing.value = true
}

const handleSave = (data) => {
  flowData.value = data
  isEditing.value = false
  // 保存到文档
  saveToDocument(data)
}

const handleCancel = () => {
  isEditing.value = false
}

const handleError = (error) => {
  console.error('编辑器错误:', error)
}
</script>
```

### 作为 npm 包安装

```bash
# 在 onmyoji-wiki 项目中
npm install file:../onmyoji-flow

# 或发布到 npm 后
npm install @rookie4show/onmyoji-flow
```

---

## 测试计划

### 功能测试

#### 预览模式
- [ ] 正确渲染流程图
- [ ] 只读，无法编辑
- [ ] 不显示工具栏、组件库、属性面板
- [ ] 响应式尺寸

#### 编辑模式
- [ ] 完整编辑功能
- [ ] 工具栏正常工作
- [ ] 组件库可拖拽
- [ ] 属性面板可编辑
- [ ] 保存/取消按钮触发正确事件

#### 数据接口
- [ ] Props 传入数据正确渲染
- [ ] 数据变更触发 update:data 事件
- [ ] 保存触发 save 事件
- [ ] 取消触发 cancel 事件
- [ ] 错误触发 error 事件

#### 状态隔离
- [ ] 多个实例互不影响
- [ ] 不污染全局状态
- [ ] 样式不冲突

### 集成测试

#### 在 wiki 中集成
- [ ] 可以正常引入
- [ ] 预览模式正常显示
- [ ] 编辑模式正常工作
- [ ] 数据保存正确
- [ ] 样式不冲突

### 性能测试

- [ ] 打包体积合理（< 500KB gzipped）
- [ ] 加载速度快
- [ ] 运行流畅，无卡顿

---

## 验收标准

### 功能完整性
- ✅ 支持预览和编辑模式
- ✅ 数据接口清晰（Props + Emits）
- ✅ 可以作为 npm 包引用
- ✅ 状态和样式隔离

### 兼容性
- ✅ 不影响独立应用功能
- ✅ 支持 Vue 3.3+
- ✅ 支持现代浏览器

### 文档完善
- ✅ API 文档
- ✅ 使用示例
- ✅ 集成指南

---

## 实现记录

### 2026-02-20
- 📝 创建组件化改造设计文档
- 📝 定义 Props 和 Emits 接口
- 📝 设计双模式架构
- 📝 规划状态隔离策略

---

**最后更新：** 2026-03-04
**文档版本：** v1.0.1

### 图片导出与预览

独立版「文件 → 导出图片」由 `useSnapshotPreview` 维护本次弹窗内的选择和预览缓存。默认选中当前非空画布，多选后自动打包。当前画布使用编辑器中的实际图层，其他画布在首次预览或导出时经 `withSnapshotGraph` 独立渲染，等待图片解码后截图，最后销毁临时实例。整个过程不切换工作区的活动画布。

仅道馆分页按可见底纸裁切，其他画布保留完整快照。每张图独立应用水印。预览、单张下载和 ZIP 共用同一批 PNG。关闭预览释放对象 URL 和缓存。`SnapshotViewport` 的缩放只改变显示尺寸，不修改导出位图或编辑器变换。

### 编辑器界面与偏好设置

`tools-theme.css` 将配色和字号限定在工具栏、侧栏、标签栏、画布工具和弹窗。常规文字 13px，分区标题 14px，辅助信息 12px。编辑控件沿用 Element Plus 颜色变量和紧凑尺寸。画布节点、模板和导出文字使用各自的样式。

独立应用通过 `rememberCanvasSettings` 将框选、网格吸附和对齐线写入 `onmyoji-flow.canvas-settings.v1`。嵌入实例沿用各自作用域的配置。独立版只在顶部和设置窗口提供开关，嵌入版还可通过画布工具切换。手机首次打开超出屏宽的道馆画布时，调整视图以显示题图和正文开头，保留原始节点和尺寸。

`EditorSettings` 在本地维护画布操作、水印和组件默认值草稿。`NodeDefaults` 使用素材目录里的示例绘制预览。关闭设置放弃未保存草稿。显式应用到当前画布仍走原来的素材主题操作，素材管理和规则编辑也使用原有独立命令。新规则在编辑器确认后才进入规则列表，列表点击应用后生效。
