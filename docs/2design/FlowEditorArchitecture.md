# FlowEditor Architecture（Phase 2 - Step 4）

## 底部问题控制台

独立版和嵌入版各自创建 `useEditorProblems`。独立版左下角统计当前画布未忽略的检查错误、警告和仍有效的存档问题。操作结果统一进入「记录」，即使操作失败也不增加当前问题数，记录保留各自的严重程度。每张画布保留最近 100 条去重记录。清空记录不影响当前检查。忽略按画布区分，限本次会话。定位只移动视口并标出目标，不改变当前选区，不展开属性栏。

`useProblemPanelSize` 按画布工作区可用高度约束面板。拖动上沿时只预览，松开后保存。丢失指针捕获、中断或切换画布会取消未完成的拖动。分隔条支持上下键、Home、End，双击恢复自动高度。独立版记住浏览器偏好，嵌入版仅保存在当前组件实例内。

## 1. 目标

在不改变 UI 与业务语义的前提下，逐步把 `FlowEditor.vue` 过重职责拆出到 composable，降低单文件复杂度。当前已完成：

1. Step 1：LogicFlow 运行时接线抽离。
2. Step 2：图层命令抽离（`bringToFront/sendToBack/bringForward/sendBackward`）。
3. Step 3：group rule 校验编排抽离（刷新/调度/共享配置订阅/告警定位）。
4. Step 4：画布交互运行时杂项抽离（右键拖拽、contextmenu 抑制、resize 接线与清理）。
5. Step 5：对齐/分布命令抽离（`alignSelected/distributeSelected` 与按钮配置）。

## 2. 模块边界

### `src/components/flow/FlowEditor.vue`

- 保留渲染层和业务命令编排层（模板、选择/对齐/分布、分组规则校验触发、对外 expose）。
- 保留与宿主兼容的 props/events：
  - `configSnapGridEnabled`
  - `configSnaplineEnabled`
  - `configKeyboardEnabled`
  - `graph-data-change`
- 通过 `mountFlowEditorRuntime(...)` 完成运行时初始化，不再内联大段 `onMounted` 接线实现。
- 通过 `useFlowLayerCommands(...)` 复用图层命令实现，避免图层逻辑散落在组件主体内。
- 通过 `useFlowGroupRuleOrchestrator(...)` 统一管理告警刷新调度与定位编排。
- 通过 `useFlowCanvasInteraction(...)` 统一管理画布交互与 resize 接线清理。
- 通过 `useFlowArrangeCommands(...)` 统一管理节点对齐/分布命令与按钮配置。

### 单个图层的绑定

独立版通过 `describeLayerBinding` 读取已选图层的来源。右栏显示队伍和式神，同一阵容内的同名成员才编号。绑定行位于内容和样式页签上方，绑定文字只读，位置与样式仍可调整。确认解绑前再次核对文件、阵容、当前图层及其内容。解绑保留该层原值，仅增加独立内容标记，可撤销。自由组件与嵌入版沿用原控件。

### 从绑定头像更换成员

选中绑定头像时，属性栏通过 `GameMemberPicker` 复用原有素材选择器。选择落在所属阵容的具体手位和候选上。更换式神或阴阳师直接生效，撤销时一并恢复原配装或技能。工作区、选择或来源已经变化时取消写入。头像、默认名称和阵容数据一起保存、撤销。手调位移、样式、自定义名称和已解绑内容保留。无法安全合并时保留原图并在问题面板报告。

### 从绑定图标更换御魂

`boundSuitPicker` 根据模板生成的原始图层和 `getGameEquipment` 解析码内手位、引用配装或文字攻略。确认选择前检查工作区、项目、选择器会话和图层对象。修改经过原有的 `updateCodeEquipment` 或 `updateSharedBuild`，并与图层重排一起计入一次撤销。主动切换御魂允许替换所选图标的手工图片，保留本层位置与样式。图标和文字的选中状态、绑定行及只读标记不进入存档或导出作品。 无法唯一匹配时打开原有阵容或攻略编辑器。两件套效果单独选择，不当作御魂套装保存。

### 关联编辑

选中有阵容来源的图层时，右侧「内容」中的「关联编辑」默认展开，切换选中图层保留折叠状态，不写入作品。独立图层和嵌入版不显示这个区域。常规阵容使用 `GuideConfigDialog` 编辑当前成员的御魂或阴阳师技能，使用 `TeamEntryEditor` 编辑整队。队伍配置默认打开阵容名称和说明，优先显示作者填写的说明，缺省时沿用阵容码说明。斗技沿用完整攻略编辑器。

### 说明和富文本

「关联编辑」按选中的来源提交文案。常规阵容已有作者说明时保留其优先级，显式留空不会回填原码。攻略标题和原稿字段使用 `saveContentText` 原位更新；同源分页中另有手写内容的副本不被覆盖。阵容说明与适用条件通过 `applyGameEdit` 提交。修改已有富文本沿用文字样式，按实际高度变化决定是否重排。展开、编辑与选择不改变独立文字图层的来源。

### 共用配装与浏览

独立版左侧移除阵容和画布删除整卡均直接生效。移除阵容会重排画布，删除整卡按卡片 ID 删除画布节点。整卡删除前后同步记录历史，未接入工作区历史的嵌入版仍需确认。

右栏更换式神时，常规队伍独立保存配装，换人直接生效，一次撤销恢复原式神和该位置的配装。斗技翻牌队伍更换首选时，如果原配装直接存于该手，先将它移入配置表，并用 `game.explicitOnly` 标明仅供主动选择，避免改变其他队伍的自动匹配。已引用配置的候选换人只切换引用。直接编辑配置表中的式神与更换翻牌候选是两种操作。

选中具体的斗技式神图层后，「关联编辑」读取该候选引用的配装。共用修改沿用原配置 ID。要切换配装，从「更换式神」的「已有配置」选择。「全部式神」同时列出已有配置和普通式神，从「已有配置」输入搜索词时自动切到「全部式神」。同名配置按顺序编号，标明当前配置和本手其他候选已用的配置。切换只改当前候选的引用，不复制配装。无法唯一确定候选的合并名称不显示单人配装操作。配置区使用原有配置列表搜索和定位，按来源与手位区分同名项。阵容和候选结构仍在「完整攻略」中管理。

### 选区与问题定位

- 从图层树点选元素时，`focusLayer` 将同一图层 ID 交给画布和属性栏。配装列表按来源和手位定位，单击定位，双击编辑。
- 从问题面板或缺图提示定位时，`focusProblem` 只移动视口并短暂高亮。缺图来自其他画布时先切换画布。定位本身不会打开编辑弹窗。
- 斗技阵容的增删、复制和候选管理留在「完整攻略」。选中具体式神后，右侧关联编辑只提供相应配装操作和完整攻略入口。

### 独立版图层树

`WorkspaceLayerTree` 使用 `gameLayerTree` 将实际图层按队伍、手位、候选、御魂和技能组织。分组依据是 `createGameTargets` 解析的来源和图层 ID。同名元素不按文字合并。分组与平铺共用原图层，展开和收起仅改变浏览状态，不写入画布分组或层级顺序。画布与图层树通过同一个图层 ID 同步选中，切换画布时按文件对象区分。历史快照更新后，图层树从当前快照读取内容。

### `src/components/flow/composables/useFlowEditorRuntime.ts`

- 承担 LogicFlow 实例初始化：
  - `new LogicFlow(...)`
  - 插件配置与节点注册
  - `setLogicFlowInstance(...)`
- 承担关键事件绑定：
  - 节点/边变更事件
  - 历史变更事件
  - 选择事件
  - 图渲染事件
- 返回 disposer，统一清理：
  - LogicFlow runtime 相关资源（不再承担画布交互 wiring）

### `src/components/flow/composables/useFlowLayerCommands.ts`

- 承担图层命令实现（保持行为不变）：
  - `bringToFront`
  - `sendToBack`
  - `bringForward`
  - `sendBackward`
- 依赖注入仅限 `lf` 与 `selectedNode`，不引入额外全局状态。

### `src/components/flow/composables/useFlowGroupRuleOrchestrator.ts`

- 承担 group rule 校验编排（保持行为不变）：
  - `refreshGroupRuleWarnings`
  - `scheduleGroupRuleValidation`
  - 共享配置订阅触发（`subscribeSharedGroupRulesConfig`）
  - 告警定位（`locateProblemNode`）
- 提供独立的 mount/dispose，统一清理 timer 与订阅。

### `src/components/flow/composables/useFlowCanvasInteraction.ts`

- 承担画布交互运行时杂项（保持行为不变）：
  - 右键拖动画布平移
  - 拖拽后短时 `contextmenu` 抑制
  - `ResizeObserver` + `window resize` 接线
  - 统一清理（事件监听、observer、拖拽态）
- 对外只暴露 `resizeCanvas` 与 mount/dispose，供 `FlowEditor` 生命周期调用。

### `src/components/flow/composables/useFlowArrangeCommands.ts`

- 承担对齐/分布命令实现（保持行为不变）：
  - `alignSelected`
  - `distributeSelected`
- 内聚节点矩形计算与提示文案，避免 `FlowEditor.vue` 内联大段排布算法。

## 3. 兼容性说明

本次仅做实现位置迁移，不改变以下行为：

1. `YysEditorEmbed` 与 `Toolbar` 调用方式不变。
2. `FlowEditor` 对外 props/events 语义不变。
3. 关键 `graph-data-change` 触发路径不变（仅从组件内联迁移到 composable）。
4. 图层命令执行语义不变（仅迁移实现位置）。
5. group rule 告警刷新与定位语义不变（仅迁移实现位置）。
6. 画布交互事件语义与清理行为不变（仅迁移实现位置）。

## 4. 后续建议（不在本次范围）

1. 对 `FlowEditor` 新增 composables 的接口边界补充结构守卫测试，防止后续回归把职责重新耦合回组件主体。
