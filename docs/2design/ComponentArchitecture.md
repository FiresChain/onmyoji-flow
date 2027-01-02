# 组件化改造设计文档

## 阵容模板（2026-09）

常规出图的快捷区和斗技快捷区各显示前六套。更多主题与个人模板在主题设置中选择。常规「倚梦飞行」由 `dreamFlightLayout.ts` 根据当前工作区生成，竖版按顺序合成连续攻略，横版按队生成独立的 16∶9 画纸。标题和作者信息来自项目，每队的配装、说明及可用原码按队伍 ID 归属。该主题属于工作区版式，不计入六套独立单队卡片的导出包。

`src/configs/originals` 生成六套常规 Flow 图。六款题图各用一个固定图片节点保存 WebP，边线、题签等装饰由独立的矢量节点绘制。文字、头像、御魂和阵容码分别绑定到标准节点。月下神社与星轨阵列预留第六位式神，空位随作用域隐藏。四款横排设计按槽数生成列，导出副本沿用既有横排扩展。模板管理器与 `build:originals` 共用 `createOriginalBundle`，只从原创设计清单构建副本，不读取当前用户模板库。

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
独立版把单个图层的内容、样式、位置和尺寸放在属性栏。点选元素会展开属性栏，点右上角的关闭按钮可收起。收起保留选区。左侧工具区与桌面属性栏的开合偏好保存在本机，不写入画布。嵌入版仍可使用 `property-toggle` 插槽。

| 窗口和工作区 | 属性面板 | 收起后重新展开 |
| --- | --- | --- |
| 窗口宽度小于 720 px | 从底部展开，按可视区域调整位置 | 收起左侧抽屉后，点底栏右端的「属性」 |
| 窗口宽度至少 720 px，扣除左栏后不足 640 px | 右侧浮层 | 点右上角箭头 |
| 窗口宽度至少 720 px，扣除左栏后至少 640 px | 右侧停靠，默认宽 360 px，至少为画布留出 360 px | 点右上角箭头 |

手机开合面板不改变桌面偏好。选中图层被底部面板遮挡时，编辑器移动视口。攻略字段过宽时缩小预览，保留作品的字号和尺寸。

独立画布按文件 ID 和文件列表整体替换恢复图，分别应用缩放和位移。画布支持点选、拖动和框选，双击不会进入行内文字编辑。`TeamCardActions` 只在点选带实例标记的节点后出现。移动时只将最外层节点交给 LogicFlow，避免嵌套成员重复平移。删除前检查锁定、跨卡分组和跨卡连线，并请求用户确认。

确认时，`useToolbarImportExportCommands` 从当前作用域读取实时画布，`stackTeamCards` 一次合成排好位置的图并保留原节点与图层。选择新标签时只合成此次输入的各队。JSON 工作区导入仍沿用原有逻辑。
`useFilesStore.addGraphTab` 用于在独立文件打开模板设计副本，遵守当前 LogicFlowScope 和文件切换边界。

独立应用与嵌入 edit 模式共用模板界面；preview 模式仅渲染生成后的 GraphData。
`EditorConfig.theme` 保持原含义，不作为阵容模板选择接口；本次不增加组件公开 props 或 expose 方法。

### 嵌入版阵容码出图的三种排版

`TeamOutputTabs` 控制弹窗顶部的横版、竖版和攻略。 `useTeamOutput` 在当前实例中区分默认竖版与用户手选。 `hasLinkedPair` 只在整队开启配装和整队明确关闭配装的两类输入之间找到可关联的式神 ID 时才触发自动建议。手选优先。 `DojoInputs` 的两块输入按用途接收选择、拖放、粘贴和追加。按行保存用途，已处理的粘贴不再重复触发弹窗的导入逻辑。

竖版继续走原有单队模板。横版共用解码及预览缓存，`createTeamVideoCover` 使用六款原创题图和颜色生成 1280 × 720 的普通编辑节点。预览和导入使用相同的标题处理。横版与攻略不会添加新的单队模板或修改已保存的默认值。

`TeamBatchPreview` 切到攻略时，`useLinkedBatch` 将当前顺序、逐项用途和展示文案交给 `linkTeams`。调整用途、顺序、风格和文案不需要重新读取服务。缓存以码和校验状态为键。生产端点的批量请求由当前实例串行处理，间隔至少 2.6 秒，给 10 秒 5 次的入口限制留一次预检。收到可读的 429 后按 Retry-After 冷却，未给时间时等待 10.4 秒，最多补试一次。关闭弹窗、切换校验或卸载会中止待处理请求。

`createLinkedPages` 使用六款内置设计的题图、配色和普通节点。预览和画布共用分页算法，关联出图不改变单队模板协议。截图以一次 LogicFlow 快照为准，按页底纸相对整图的位置裁切，保留用户在画布上的修改。分图通过 fflate 打包，按图上位置排序。

### 编辑器左右分工

左侧工作区负责浏览、选择、定位和触发操作，出图预设提供可点选的主题、版式和显示选项。右键重命名画布或阵容时，可在树内就地输入。右侧属性栏负责文字、几何参数和样式等精细调整。AI 助手可接收原文和指令。草稿、攻略的阵容编辑窗口保留适用条件、阵容名称、文字说明等必要输入。配置页只使用目录选择、开关和数值输入，搜索词仅用于筛选。

### 独立版阵容工作区

`App.vue` 用 `useDojoWorkspace` 连接文件仓库、阵容树、图层和当前编辑器。每个根绑定一个可见标签。切换标签页或点击带来源的节点会同步高亮树上的条目，可用 Link with Editor 关闭跟随。独立版文件菜单和树标题栏都通过 `openWorkspaceFile` 直接打开 JSON 文件选择器。模板管理器将选中的设计发送到工作区。首次打开编辑器不自动弹更新日志。

独立版在挂载后解绑当前 LogicFlow 实例自带的复制和粘贴快捷键，交由浏览器分发原生事件。画布选区只在当前实例中保存，系统剪贴板只记录随机引用。该引用匹配才粘贴节点，复制外部图片后旧选区不会抢占粘贴。输入框、富文本和弹窗保留原生行为。

阵容树的分组优先指定用途。选择文件时粘贴投向当前画布，点击树留白取消高亮后，下一次粘贴会先验证、再新建常规画布。取消和失败不创建标签页。内部选区粘贴到新文件时会同时复制组内成员和内部连线，解除原队的来源关联。独立版的图片粘贴先在本地读码，检查 `#TA#`、Base64 和 zlib 头，只有通过初筛的码才进入解码队列。普通图片和其他二维码用 `insertPastedImage` 插入当前视口中心，切走画布时废弃迟到的结果。文件选择器与拖到树上的图片仍按显式阵容导入处理。常规与 PVP 只允许空画布互转，打开菜单及执行前均检查活动画布的实时节点和边，非活动画布读取已保存图。图层已空但仍有阵容或草稿时，须确认删除这些内容后再切换。确认期间若活动页、来源或目标画布发生变化，取消切换。工具栏的清空操作也会核对发起确认时的标签页 ID 和文件对象，以免误清其他页。

独立版的 `TeamImportMask` 使用原生模态对话框。识别、解码和排版共用工作区的 `busy` 状态，期间编辑器容器为 `inert`。遇到粘贴选择或重复码确认时，只显示可交互的 `TeamPasteDialog`。取消按钮和 Esc 都通过当前批次的 AbortController 停止处理，旧批次结束时不会移除新批次的遮罩。

`useTeamPasteChoices` 按当前画布的原码摘要及本批已识别的码查重。重复导入只提供「取消」「新增」，旧的重复处理偏好不再生效。批量导入一次询问，取消整批或按顺序追加全部有效阵容。原队伍不回填、不覆盖。解码时只复用未修改的来源或本批同码的解码结果。首次图片识别偏好仍保存在浏览器，切换画布会取消未完成的选择。

左下角齿轮控制下区出图预设，和上区阵容、组件、图层独立显隐。上下区同开时分隔条可以在 20% 到 80% 之间调整。电脑保留组合和比例，手机抽屉单独维护临时状态。关闭侧栏不影响粘贴。常规方向、风格和开关沿用已有解码数据。

`useWorkspaceSidebar` 统一管理独立版的阵容、组件和图层宽度。默认 280 px，桌面下限 248 px，上限按可用画布空间动态限定，最多 440 px。小于 720 px 时改用浮层抽屉，不改变桌面宽度偏好。组件库仅在独立版交给外层调整宽度，嵌入版保留原有拖动手柄。侧栏偏好写入浏览器的 `onmyoji-flow.workspace-sidebar.v1`，与工作区 JSON 分开。

阵容条目只显示名称。配置组的成员范围可通过悬停名称或辅助说明查看。画布类型和分组数量仍显示在各自的父节点。点按空画布的「粘贴阵容码」即可选取含阵容码的截图或 TXT 文件，也可直接粘贴阵容码。双击常规画布名或翻牌与配置分组仍可导入。双击 PVP 画布名或条目打开编辑器，也可按 F2 编辑。右键、Shift + F10 或触屏长按原地松开打开操作菜单。`useTeamWorkspaceDrag` 按住 400 毫秒才开始拖动，按住前移动超过 7 像素则保留滚动。树内拖动和菜单共用 `TeamTransfer`。鼠标和触屏位置由当前实例跟踪，外部文件仍走原生拖放。同一攻略内，阵容码与文字来源的对局、配置组可分别在同类中混排。`reorderGuideBlock` 按实际成员移动整组，菜单仍能单独移动文字配装成员。`reorderGuideEntry` 同步调整草稿与来源标识，避免同名配装错位。

`planTeamTransfer` 校验用途与锚点并生成新顺序。跨页时先读取来源图中的二维码，分别基于两边的预设生成、合并和校验布局。活动页取实时图，非活动页取已保存的图。只有目标页渲染成功才更新两边的来源，随后定位目标条目并保存。移动不调用解码接口，页面模式和独立手工图层保持不变。

`buildRegularGraph` 生成常规竖版或横版，`buildDojoGraph` 生成关联排版。`mergeDojoGraph` 对比上次生成布局、实时画布和新布局，逐字段保留改动和位移，手动元素只在图层列出。若重排会破坏手工修改、分组或连线则中止。校验通过后渲染并同步工作区。LogicFlow 复用同 ID 视图时，`useNodeAppearance` 在重绘后读取新模型。仅在宿主订阅时序列化完整图变更事件。

### 阵容和攻略条目编辑

`TeamWorkspaceTree` 按「翻牌」「配置」组织攻略条目。单击在画布定位。双击或菜单经 `useWorkspaceEditors` 打开该标签页的完整攻略。码内条目用 `focusEntryId` 定位对局和具体阵容，或预选配置码及其首个成员；文字条目按 `focusItem` 定位到对应的对局、配装或技能。所有条目共用同一份编辑副本和保存动作。原文按文件对象在当前页面临时保留。

翻牌时 `FormationAssetPicker` 在共用选择器内优先展示已有配装，仅展示式神和配装摘要，支持按名称、速度和套装筛选。所有翻牌都读取当前编辑窗口内的配置副本。码内队伍用来源 ID 和槽位匹配，文字草稿按候选绑定配装 ID。两种方式都保留全部式神入口。文字草稿有多套同名配装时，成图在翻牌中标明速度和套装，不展示配装来源。

文字草稿对局以适用条件、并列阵容和文字说明编辑。`toLineupMatchup` 将旧的、有明确手位的条件换人展开为独立阵容，未改手位只从可确认的队伍继承。没有明确手位的原话留在说明里。导入时仅跳过与同一对局已有阵容完全相同的完整展开行，保留原文明列的队伍及其条件说明。候选缩小、顺序变化和不同配装均保留。多套阵容先展示各手和阴阳师，点行展开，复制时独立复制候选和配装引用。旧画布按稳定 ID 合并。历史变阵注释在第一次重排时用原注释比较，保护手工修改。

攻略在文件仓库中以 `GuideDocument` 的有序对局与配置组为准。`guideDocument.ts` 在加载和提交时校验、转换来源，保留一份 v3 数据。`guideGameAdapter` 和 `guideTextAdapter` 为原码工具和草稿编辑器提供临时视图，视图的顺序来自文档，缓存不参与序列化。常规画布、独立草稿、游戏接口继续沿用各自的交换格式。

`FormationBuild` 由两种输入适配器共同写入。游戏配装通过 `guideGameAdapter` 在槽位目标与配装之间转换。文字配装通过 `formationText` 和 `guideTextAdapter` 转换，草稿格式只用于交换和编辑。手动编辑器、文字解析和阵容码展示共用 `formationDictionary` 中的指标、主属性和两件套效果。`formationBuildRef` 负责从素材目录识别名称，并把旧引用转换为稳定的配装 ID。独立草稿的引用与游戏槽位引用在适配器边界还原。

阵容树的画布根节点与条目通过 `useWorkspaceEditors` 打开 `DojoGuideEditor`。出图预设不提供重复的攻略编辑入口。`GuideDraftEditor` 是同一个窗口的 AI 预导入适配层。`useGuideDraftContent` 保存文字副本、来源和条目标识，`dojoMatchup` 将码内位置投影到同样的对局、阵容、候选视图。`GuideDraftMatchup` 和 `GuideDraftChoices` 在翻牌时选择两种来源的配装，`GuideConfigBrowser` 同时展示两种配装。保存前检查所有修改的条目，`saveDojo` 核对原项目身份，整份攻略只生成和合并一次。取消或提交失败都不发布部分结果。

`TeamEntryFields` 供攻略中的码内配装和常规阵容编辑共用。它和文字草稿的配装表单共用 `FormationYuhunFields`。阵容码保存套装 ID、主属性标识和数值指标，文字草稿保留原文、简称和未识别属性。套装、主属性和计算指标共用展示和选取逻辑。`FormationPanelConditions` 统一编辑指标下限与属性范围，`buildFields.ts` 仅投影能准确还原的文字草稿文本。额外约束由各自的表单插槽编辑。

`GuideEditorShell` 按配置项的 `group.id` 生成左侧筛选列表。`DojoGuideEditor` 只投影角色为 `config` 的配置队，按原队分组，不拆分六人配置。`useGuideDraftContent` 将文字配装按顺序每五位分组，独立阴阳师技能另列。阵容树与配置筛选栏共用 `configGroupRows`，每组只生成一行，独立技能归入 `skillGroup`。计数以组为单位。组内成员的 ID 用于高亮所属组，树上双击该组以首个成员为入口，不展示成员子层。导入组保留槽位顺序，文字组按每五位切分。式神在筛选前跨组连续编号，阴阳师技能不占号。分组边界和顺序随攻略保存，移动时不改动成员标识或翻牌引用。`GuideConfigBrowser` 负责组内稀有度、名称、速度、套装筛选，复用 `BuildChoiceGrid`。卡片单击选中，双击、键盘激活或触屏轻点打开 `GuideConfigDialog`。弹窗提供自己的 `formationDialog` 挂载点，使用独立副本编辑配装或技能，完成后回写外层草稿。新增时取消不会留下占位卡片。配置只允许目录选取、数值和开关，旧套装可通过目录替换。技能选择排除其他已配置的阴阳师，更换人选清除原技能。翻牌队的御魂、技能和候选阴阳师保留在 `GuideDraftMatchup` 的 `LineupEquipment` 折叠区，展开后才挂载 `TeamEntryFields`。

常规阵容通过 `TeamEntryEditor` 编辑单个阵容，PVP 画布的条目与根节点都打开 `DojoGuideEditor`。成员、技能和御魂按槽位读写，换人清空原成员的专属约束，保留该槽的配装开关。仅修改展示文案会复用原来源。改动码内信息后保留原二维码并提示差异，重新导入时不复用改稿的解码结果。保存时由 `useDojoWorkspace` 以新旧排版和实时图做三方合并，保留手动图层与样式，校验成功且已绘制后才发布新来源。失败时对话框保留草稿，切换画布时关闭。已确认的修改不会再调用 AI 或编解码服务。

### 攻略长图与文案

#### 哪些操作可能触发重排保护

`useDojoWorkspace.prepareLayout` 对照原始生成图、当前画布和目标排版。只有原来由模板生成、仍留在画布上、在新排版中失去对应位置且有修改的图层才会触发「移除手动修改过的图层」提示。仅看图层名称无法判断用户改动了哪张图片。一次列出至多三个冲突名称和图层总数，未通过检查时不写入新排版。

| 入口 | 可能失去对应位置的内容 |
| --- | --- |
| 长图与分页互换、恢复默认 | 其他分页单独改过的封面、页面专属说明、与分组或连线关联的元素 |
| 增删、排序、拖动、改为翻牌或配置、跨画布移动 | 改过的阵容或成员图层，重新分组后消失的页头、题注 |
| 编辑攻略或单队、导入阵容码、切换章节与显示规则 | 不再生成的手写说明、候选、技能、二维码题注 |
| 主题、常规画布横竖方向或个人模板切换 | 新模板中不再提供的手改字段 |

长图和分页之间优先传递首图、标题和长图专属字段。若只有手动调整的装饰无法沿用，版式切换会先征求确认。普通重排仍保护手改内容。重复 ID、图层类型冲突、分组和标签引用、连线端点或路径冲突分别检查。打开工作区、切标签或仅选中图层不会主动触发重排。

#### 主题和版式

独立版生产构建把内置高清图和装饰单独输出到 `theme-art/v1/<内容摘要>/`，由 sharp 在构建时从题图生成预览，原图和预览分别按文件内容计算地址。Cloudflare 响应头规则 `flow_builtin_art_year_v1` 仅为该目录的 WebP 和 PNG 成功响应设置 `public, max-age=31536000, immutable`，主题列表优先使用扩展包缩略图或 240 像素宽的内置预览。点击后加载所选封面，画布按节点加载装饰。组件库与独立模板包仍内嵌原图。

独立版启动页按主程序解压后已读字节与构建时的文件字节数计算进度和读取速度（1 KB = 1000 字节），不把响应头中的压缩长度作为分母。入口模块从同一份下载内容启动，动态模块通过导入映射复用入口。上次成功加载的同一地址仍在缓存有效期内时使用浏览器原生模块加载，是否命中由浏览器决定。不支持导入映射时也使用原生加载。下载后单独显示初始化阶段，素材目录只统计已读取量，工作区就绪后显示 100%。等待超过 8 秒可重新加载。主题预览和封面分别显示图片下载进度，未知总量只显示已加载大小。画布复用正在传输的封面，文档仍保存原始地址。画布按不同图片地址统计进度，允许重试失败的图片，进度组件位于导出区域之外。

独立版构建在 HTML 中预加载素材和主题目录。普通启动不等待扩展主题，恢复含扩展主题的工作区、压缩恢复记录或 IndexedDB 存档时先等待主题注册。素材请求超时（4 秒）或失败后尝试读取浏览器中同 URL 的最近有效目录，无缓存时进入基础编辑模式，用户可原地重试。

原有内置主题仍随 Flow 构建。独立版和带工具栏的嵌入编辑器启动时并行读取可选的 `flow/themes/catalog.json`。主题索引的可选字段 `gallery` 分别控制常规与斗技列表。`events` 按序置顶并显示活动角标。常规可选配置 `regular.weekly`，按北京时间周一至周日（1–7）把当天主题排在活动之后并标记「今日」。`afterEvents` 紧随其后，重复项只显示一次。其余主题先内置后扩展，快捷区跳过未轮到的周历主题再取前六项。更多主题保留全量选项。跨日及标签页恢复时更新排序，不改变当前选择。未提供名单时保持原顺序且不显示角标。常规主题可沿用单队卡片或选择 `regular-guide` 通用版式。后者复用倚梦飞行的多队连续排版和逐队横版，使用独立题图、标题衬色和色板，不继承活动装饰。可选的 `flame` 装饰使用流火题签、头像金环和配装指标色带，横版保留等宽式神列和原码整数模组。常规 `overlay` 版式将可编辑标题放在题图右侧，使用 Data 的底纹、细光、头像框、分隔纹和页尾纹样。头像框按实际人数定位，点击头像中心可编辑式神，点击外圈可编辑头像框。竖版作者头像直径 132，署名和简介分两行置于题图下沿。横版在题头右侧单独排署名，按每队配装区缩放后的式神直径放大约 6% 绘制作者头像。关闭题图仍保留作者显隐设置。旧画布重新排版时按原署名位置与尺寸识别手动调整。题图关闭时不画题字下饰。横版保持 16∶9，标题和队名在左，题图靠右。题图取景独立于正文缩放。短御魂名与图标同行，配速与阴阳师放在下方左侧，短打法说明并排显示，长说明恢复通栏。阵容码保留整数模组和静区。斗技主题沿用已有斗技版式。加载失败或超时（3 秒）继续使用内置主题。纯预览不请求扩展包。

PVP 主题沿用工作室意象编排。思祸使用雪笺映朱，神龙平、禅吞凤、骷吸、平岳和座凤阎分别使用沧海月明、镜火禅心、骨月夜行、山河落日、金羽迎福。倚梦飞行使用第 40 期《樱缘际会》题图、梦钥覆羽·华彩的局部装饰及当期特效底纹。长图翻牌编号统一用浅底主题色数字和金色分隔纹。禅吞凤沿用镜火禅心的三人站位，改用梅紫与暖金月轮。题图和色板在 `pvpArt.ts` 中配置。题签、作者、翻牌、打法、御魂、技能和页尾的纹样跟随各段的实际位置生成。原稿的示例阵容和作者信息仅用于本地对照页。

PVP 的出图预设和设置页共用 `ThemeGallery`，每行三张。出图预设只显示前六张，点「更多」可在设置中选择其他主题。批量导入的组合预览也读取完整主题清单。长图和分页通过 `linkedTeamTheme` 读取内置题图、式神纹样和色板，在原生文字、头像及配装图层之间绘制装饰，无需工作室或本地素材目录。

PVP 出图预设与设置页共用 `useDojoWorkspace.configure`。选择其他主题时先在内存里排版一次，`mergeDojoGraph` 对照原主题生成的图层和当前画布，记录本次会重置的装饰调整和自定义配色。没有此类修改时直接切换，只有实际损失才要求确认。取消或等待期间切换画布时，放弃本次主题调整。空白画布和重选当前主题不触发装饰重置。手写内容、手调字号与字重、独立添加的图层和固定题图继续保留，切换可以整次撤销。普通重排和版式切换仍检查将被移除的手改图层、分组及连线。

开启「显示阵容码」后，常规倚梦飞行和攻略继续使用已有原码。改过阵容或添加候选时，左下角「问题」提示扫码仍指向原阵容，可定位到二维码。没有原码的手动阵容不警告。只有带原码摘要或二维码尺寸记录且没有原图的条目提示缺码。两者都不生成占位码，不影响其他队伍出图。常规画布开关反映模板的隐藏规则，明确开启时只解除二维码的隐藏。独立版的原码缓存按文件仓库实例隔离，隐藏只控制出图，原码随本地存档和工作区 JSON 一并保存。

独立版的 `DojoPresetPanel` 在攻略下提供长图与分页切换。预设仅管理出图选项，不维护另一份文案草稿。选中画布标题后在右侧属性栏编辑。选中适用条件或操作说明后，可在右栏「关联编辑」修改，也可进入「完整攻略」的翻牌页。「显示码内说明」复用 `presentation.rules.hidden` 中的 `note`，只控制未手填时是否引用原码说明。配速链与二维码由各自开关控制。切换预设不改写已有的手写配速。

`buildDojoGraph` 复用匹配结果和原生排版节点。分页版使用 `createLinkedPages`，长图版使用 `createDojoLongPage` 生成一张连续底纸。新图默认关闭前言。若现有画布含旧版前言，`hasLegacyGuidePreface` 仅在重建旧图合并基准时启用历史布局，继续保护手工修改。长图和分页共用翻牌摘要。头像下不重复主属性、计算指标和长备注，配装明细在全部翻牌后展示。分页配装表中超过四行的说明转入本行下方的通栏。文字配装按 `BUILD_GROUP_SIZE` 分页，导入队伍独占一页。旧版长图的配装表共用一个表头，按统一的配置顺序逐行排版，跳过空组。翻牌保持原始站位，按阴阳师及技能组合汇总适用的阵容编号，附录按翻牌与配置分排二维码。定位时以正文范围为准，避开整张底纸和附录。普通模板和嵌入版仍使用原有排版路径。

出图预设仅提供「长图」和「分页」。新建和恢复默认时采用基础长图，旧版长图保留存档兼容逻辑。基础长图以 16∶9 题图和底部渐变衔接主题标题。标题、左对齐作者栏、前言、对局、配装、技能、可用阵容码和页尾依次排版。选中标题或页尾后，在右侧属性栏修改文字。章节开关独立于所属内容，隐藏章节标题后仍可定位到首项。翻牌区默认直接从首场对局开始。

`createGuideStrip` 按整篇各手位的最大单行候选数分配列宽。头像等大，阴阳师单列，每行最多三位，多排垂直居中。同一式神有多套配置时，优先显示能唯一标识配置的御魂图标，必要时用顺序编号区分。`guideAppendixRows` 按配置原顺序排出无表头列表，主行按序号、式神、御魂、计算指标、二四六号位、属性约束的顺序垂直居中。最右列的约束分行右对齐，关闭后全表收回该列宽度。纯图标模式放大式神与御魂。仅作者备注另起通栏，长内容按实测高度撑开。阴阳师和技能沿用同一套图文选项，原码技能和文字技能按人物与技能组合汇总。

旧版 PVP 长图的「版面分区」分为篇首、正文和附录。篇首包括题图、标题与概览、作者信息和前言，正文包括翻牌阵容、御魂配置和阴阳师技能，附录包含阵容码。勾选控制画布显隐。已启用且有子项的区块以整行名称作为折叠开关，展开时同步定位，保持预设抽屉和属性栏的开关状态。无子项时点名称直接定位并打开属性栏。一次最多展开一组。隐藏时收起，恢复时保留出图选项。标题、数量说明、前言正文和章节标题在右侧编辑后按渲染高度重排。卷首插画跟随可见文字增高，收短时恢复主题的最小高度。后续区块、章节花线和底纸同步移动。打开旧画布时不主动改图，在选中或定位已有溢出文本时再测量。定位优先使用已有的稳定节点 ID，兼容旧画布。

基础长图的御魂图标和多号机御魂角标使用内置 `yuhun` 素材节点。配置卡片和长图都用 / 分开备选御魂，保留 > 的优先级语义。确定同时穿戴的一组四件套与一组两件套使用等大图标，四件套在前，两件套在右侧后层，二者同高并轻微重叠。纯图标模式按两枚图标和一个分隔符限制御魂列宽，图文模式保留名称空间。包含多选项的复合搭配按组用 + 区分，纯文字模式保留配装关系。四件套留空时展示散件，未匹配的名称保留文字。阵容码和文字草稿的两件套属性选择共用 `FormationEffectSelect`，素材库通过「两件套效果」分组展示同一组图标。右侧「选择素材」更换当前画布图层，配装行中与原素材对应的普通文字同步更名，保留手写富文本。攻略配装数据由攻略编辑器管理，单独改图层不修改原码或草稿。

勾选作者信息后默认定位到名字。头像、名字和简介可分别显隐和定位，沿用右侧图片和富文本编辑器。作者区取头像和两行文字总高度的较大值，隐藏头像后文字占用整行，全部关闭时不留空位。

`LongContentPicker` 由题图与作者信息共用，分区行右端的齿轮直达顶部设置的对应页面，不改变分区折叠状态。打开设置时读取当前长图和常用库快照，切换设置页保留草稿。勾选应用到当前长图后保存，作者和题图合并为一次画布修改，复用工作区的合并、撤销与测高流程，保留其他图层的手动调整。新建 PVP、从空画布切到 PVP 或从草稿新建长图时，`useLongContent` 复制默认内容。重开、切换已有标签页或追加阵容不重新套用默认项。

长图布局通过 `linkedPage.fitText` 查询当前条目和手位的实测文字高度，测量和节点绘制共用 ID 生成规则。对局、方案、打法、配装表格、技能、待核实信息与二维码题注在同一纵向流程中更新。表格按同排最高的内容决定行高，底色、分隔线和居中头像跟随该行。

`TextNode` 在文字、字号或宽度改变后测量真实渲染高度。`useDojoWorkspace` 用旧布局、当前画布和新布局合并，只在原模型上更新所需的高度、显隐和位置，避免重建编辑框。文字变动而行高不变时单独安排保存。可选正文清空后在编辑焦点离开时收起，前言正文删除后连同题签和底框一起收起。预设开关隐藏的前言保留原文，删除后再次勾选则新建空白正文。

主动切换预设或同步攻略时，`useLongSheetEdits` 在新图层完成渲染后集中读取可见文字的尺寸。已有测量值的字段随新宽度伸缩，未测量的旧字段只处理实际溢出。一次更新最多补做一轮排版。异步回调校验当前文件、输出对象和编辑器实例，防止把旧页面的尺寸带到新页面。头图、标题和数量说明的删除与对应装饰合并处理。向已清空的正文补写内容时仍遵守上层的显隐设置。

`useLongSheetEdits` 负责长图正文测量、最小高度、删除与异步回调的生命周期。拖动缩放时保留即时预览，结束后才更新相邻区域并记为一次历史。自动增高时，`nodeGeometry` 按最新锚点修正与文字框相连的线段。独立绘制的原生图形可以不含样式记录，不参与长图行高更新。

「问题」面板列出可见的长图文字和常规阵容卡标题、说明的裁切风险。画布打开、编辑或字体加载后读取文字边界。常规卡按实际字形与文字框、画布节点的交集检查，忽略空段落及隐藏图层，定位时仅居中并短暂标出目标，不改变选中项或打开属性栏。检查不改写图层或排版。长图沿用选中后测量与自适应的行为。切页、撤销和重新渲染会清理旧任务。单页超过生成限制时仍按原工作区保存流程同步已输入文字，保持上次有效的版面，等待作者缩短内容。

在旧图上原位编辑时，排版前后沿用同一代图层结构。只有显式重排才切换布局。图层集合不同时，原位更新不会把新旧坐标混用。隐藏二维码时按原条目标识保留题注，隐藏区不传原图地址。

`ImagePanel` 的头图替换只读取图片格式，不触发整图粘贴和阵容码解码。异步处理结束后，对照当前编辑器、节点模型和操作顺序，切换标签或撤销重建模型后丢弃旧结果。头图替换完成后同步工作区。首屏导出等不到浏览器下一帧的情况下，`VectorNode` 也会在首次挂载和重建模型时立即应用装饰样式。

独立版的 `useWorkspaceHistory` 以文件对象区分画布，保留最近 50 个状态，未变化的图层复用已有快照。工具栏和画布快捷键使用同一份历史，普通图层编辑沿用 LogicFlow 的变更通知。回放用 `renderWithLayers` 还原层级、显隐和对应的攻略数据，保持当前视口，随后同步图层列表与存档。跨页移动成功后同时重置两页记录。嵌入组件沿用原生撤销与宿主事件。

打开工作区直接渲染已保存的图层和变换。首次编辑攻略或切换预设时，`projectGraph` 根据旧图的标签和分页重建合并基准，`mergeDojoGraph` 保留手改内容。若不能安全合并图层或连线，保留旧图并提示。

`renderSavedGraph` 在恢复已排好的图层时暂时关闭网格吸附，完成或失败后恢复原配置。网格间距和键盘状态不变。切页、预设、历史回放和工具栏刷新使用同一路径，避免吸附取整产生额外的历史记录。

独立版启用自动保存后，在页面隐藏或触发 `pagehide` 时读取已完成渲染的活动画布，并立即提交等待中的保存。此路径仍检查工作区有效性、当前文件归属和其他页面的修改。若 IndexedDB 尚未完成，额外在本标签页的会话存储中尝试保留压缩恢复副本。只有正式事务提交后才发布新指针。

独立版的 `useWorkspaceStorage` 隔离旧存档与新版写入。渲染时传入图数据副本，渲染完成后记录对应的文件 ID、图快照和视口。定时保存与切换标签共用回写检查，只向已完成渲染的标签同步实际变化。快速跨过尚未渲染的中间标签时保留其原图，只改变视口也不会重写图层。写入前再次校验数据并比较浏览器中上次读取或写入的版本，发现其他标签页已保存时暂停当前页写入。读取或渲染失败时取消待写入任务，保留原文下载入口。本地空间不足时由 workspaceOverflow 提交独立的 IndexedDB 快照，更新指针前再次检查其他页面是否写入，以及本次保存是否已被重置或后续编辑取消。重开时先等待快照读取完成，再启用编辑器。嵌入编辑器未初始化独立工作区时不写这些存档。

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

「导出图片」由 `useSnapshotPreview` 维护本次弹窗内的选择和预览缓存。默认选中当前非空画布，当前画布为空时明确提示改用其他画布。预览标注画布名称、可识别的阵容数量与 PNG 张数，同名画布附标签序号。当前画布使用编辑器中的实际图层，其他画布在首次预览或导出时经 `withSnapshotGraph` 独立渲染，最后销毁临时实例。预览和下载不切换编辑器的活动画布，作者点击「定位」才会返回相应画布并高亮图层。

嵌入编辑器收到宿主传入的单张图时，在实例自己的 Pinia 中分配一个画布标签。工作区 JSON 从该实例读取当前图层，不加载或写入独立版浏览器存档。两种编辑器通过 `useCanvasTextAudit` 更新文字问题，预览定位使用各自的 LogicFlow 实例。

每张画布截图前等待字体，检查可见图片的读取与解码结果。相同地址在同一次截图中只验证一次，最长等待 15 秒。截图使用已验证的图片数据，结束后恢复未被编辑的图像地址。缺图时显示名称和原因，允许重试或从多选中移除有问题的画布。文字裁切在底部「问题」中列为警告，可定位修改或直接导出。缺图会中止当前导出，打包时停在对应画布，不下载残缺 ZIP。

仅攻略分页按可见底纸裁切，其他画布保留完整快照。每张图独立应用水印。独立版跟随作者时，实时画布与离屏快照各自读取当前图的作者名字，忽略占位文字，缺失时回退到默认作者。两者都为空时不绘制。嵌入版沿用自定义文字。预览、单张下载和 ZIP 共用同一批 PNG。关闭预览释放对象 URL 和缓存。`SnapshotViewport` 的缩放只改变显示尺寸，不修改导出位图或编辑器变换。

### 编辑器界面与偏好设置

属性面板和阵容编辑共用 `GenericImageSelector` 的搜索、分组和图标网格。常规和 PVP 画布通过 `FormationAssetPicker` 传入可选的目录记录，按业务规则限制御魂和技能。个人上传入口仅用于画布素材。文字草稿在原生对话框内挂载选择器，允许手输名称并保留同手多候选。

`tools-theme.css` 将配色和字号限定在工具栏、侧栏、标签栏、画布工具和弹窗。常规文字 13px，分区标题 14px，辅助信息 12px。编辑控件沿用 Element Plus 颜色变量和紧凑尺寸。画布节点、模板和导出文字使用各自的样式。

独立应用通过 `rememberCanvasSettings` 将框选、网格吸附和对齐线写入 `onmyoji-flow.canvas-settings.v1`。嵌入实例沿用各自作用域的配置。独立版只在顶部和设置窗口提供开关，嵌入版还可通过画布工具切换。手机首次打开超出屏宽的 PVP 画布时，调整视图以显示题图和正文开头，保留原始节点和尺寸。

工具区的选择素材、导入文件、打开编辑器和新增配置等操作统一使用 `flow-action`，浅色主题用深底白字，深色主题反转对比度。确定、保存、导出等提交操作使用主色，取消、返回和重置保持次要样式。图标工具栏与重复的行内操作保持轻量。

工作区、规则、阵容和卡片的二次确认统一由 `confirmFlowAction` 打开。弹窗挂载到编辑器外时仍使用 Flow 的字号、主题和按钮样式。删除、清空和覆盖操作使用危险按钮，打开时焦点落在对话框上。继续移动等普通确认使用主题主色。宿主页面的其他确认框不受影响。

`EditorSettings` 在本地维护画布操作、作者、题图、水印和组件默认值草稿。`NodeDefaults` 使用素材目录里的示例绘制预览。关闭设置放弃未保存草稿。显式应用到当前画布仍走原来的素材主题操作，素材管理和规则编辑也使用原有独立命令。新规则在编辑器确认后才进入规则列表，列表点击应用后生效。

### AI 侧栏

独立应用沿用 `useWorkspaceSidebar` 的互斥工具区，`ai` 首次打开时异步加载 `GuideAssistant`。本地提取器与模型权重来自用户提供的「阴阳师一图流」复现实验包，适配为 ES 模块。分类器处理单个片段，手位模型对候选与第四、第五手逐对打分，两者都不接管规则结果。开发模式下使用 `?guideLab=1` 可查看模型实测和逐句对照，手动采纳只向选定对局添加变阵。手位建议只运行扩充版，配装和技能段落的编号不参与推荐。基准用原题提供的候选现场推理，期望值仅参与评分。初版仅由开发测试引用。

独立应用提供 `guideCredentialsKey` 给设置和 AI 侧栏。预置服务使用固定的官方 Chat Completions 地址。模型 ID 可从目录选择或直接填写，预置型号用于初始显示和默认值。服务商列表由设置控制，自建服务使用保存的地址，不自动附加推理参数。通过设置创建、修改、隐藏服务，保存后生效。清空密钥和隐藏服务是两个独立操作。嵌入组件未注入此服务时隐藏该分区。

`GuideServiceModelField` 为所有服务提供默认模型输入、目录读取和结果反馈。设置页使用可手输的自动完成框，聚焦时展示全部文本模型候选，键入才筛选。与助手共用 `guideModelOptions`，仅在展示层过滤专用模型、合并日期快照，保留可手填的精确 ID 和已选文本快照。预置和自建服务共用 `GuideServiceKeyField`，已保存时显示状态和更换操作，点击更换才显示空输入框，不回填密钥。模型目录请求按服务独立取消，配置修改保存在设置副本中。AI 设置写入成功后显示本地保存提示，助手清除上次请求的错误提示并保留输入，不自动重发。`useGuideModels` 更新默认值，清除发生默认模型或地址变化的服务的会话选择。

`GuideModelPicker` 显示服务商、思考滑杆和模型列表。`useGuideModels` 在首次打开模型列表及点击刷新时调用 `listGuideModelCatalog`。OpenAI 读取 `/v1/models`，DeepSeek 读取 `/models`，自建服务沿用当前地址替换 Chat Completions 路径。列表请求不带攻略或提示词。按服务缓存目录，配置变更时失效，切换服务或关闭弹窗取消未完成请求。按服务和模型分别保存当前会话的选择。DeepSeek 优先采用模型目录返回的思考档位，其余按已知能力识别，未知型号不附加推理或 JSON 模式参数。

`GuideAssistant` 底部选择器从设置中读取可见服务。选择「管理…」或点击齿轮通过 `Toolbar.openAISettings` 定位配置项。未配置预置密钥时，引导进入设置并保留未发送的原文。每次发送生成独立记录，`GuideResponse` 只展示摘要与「查看草稿」。`GuideDraftEditor` 以副本编辑翻牌和配置。`sourceExcerpt.ts` 按对局及配装、技能的段落边界定位连续原文，按式神、速度和御魂等线索区分同名条目。`GuideSourceReview` 默认显示当前条目的节选，全文视图标亮能唯一定位的原文，无法可靠匹配时直接展示全文。原文只在当前页面可用，不写入画布和导出的草稿。取消丢弃此次编辑。会话仅存于当前页面，各条结果的原文和草稿互不覆盖。历史内容不随新请求发送。外部 Skill 放在输入框「＋」菜单中。

API 与外部 Skill 使用相同提示词。三种输入均经 `parseGuideDraft` 校验。新建和追加分别用 `projectFromGuide`、`appendGuideDraft` 写入统一攻略。追加时重映射重复的配装 ID 及其引用，不修改既有条目的标识。原文与模型配置不写入工作区。

独立版「出图预设」和「设置 → 主题风格」共用 `ThemeGallery`。预设标题控制折叠，齿轮直达设置。选中的主题在设置保存后才应用，模板库内的保存、导入和删除独立生效。常规竖版同时显示 `useTeamTemplates` 的用户模板，PVP 和横版只应用内置主题。独立版模板库可试套、保存和编辑副本。工作区通过当前编辑副本的标签页状态显示组件库和属性面板里的字段工具。`VITE_TEMPLATE_AUTHORING` 控制普通画布与嵌入版的高级制作入口。模板 JSON、导入校验和渲染仍共用原逻辑。属性面板用 `NodeGeometryPanel` 对当前选中模型微调中心和宽高；动态分组使用原面板，素材名称文本位置仍由所属素材维护。

`projectLinkedResult` 将 `dojoTextProjection` 的文字对局、配装、技能与待核实项和码内队伍统一投影，`buildDojoGraph` 生成长图或分页。手填和 AI 条目的稳定标识来自 `guide.keys`。旧 `guideGraph` 仅用于还原历史画布的三方合并基准，首次重排保留可对应的手改标题及独立图层，若将删除已修改图层或破坏连线则中止。
