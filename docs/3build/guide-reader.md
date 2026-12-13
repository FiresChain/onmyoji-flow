# 原创阵容六式离线试排

在 `onmyoji-flow/` 中运行 `npm run build:reader`，用浏览器打开 `dist-reader/index.html`。生成的 HTML 已内嵌界面、公开阵容以及需要的头像和御魂图标。文件预览器若禁用 JavaScript，请下载后用浏览器打开。

可用 `npm run build:reader -- /private/tmp/flow-reader.html` 指定输出文件。`npm run build:reader -- --originals` 兼容原来的命令，默认输出 `dist-reader/originals.html`，页面内容相同。

离线页使用当前场景快照中的一组公开 PvE 阵容，默认选中契灵探查。可在月下神社、花见春笺、云岫墨卷、朱阙华灯、疾风速查、星轨阵列之间切换，每款在当前页面内独立保留调整。

- 点「调整字段」或点成图中的式神与文字，查看和调整有绑定的字段。点「还原本款」恢复这一款设计及其显示偏好。
- 点「原码对照」核对成员配置和成图文案，默认折叠未变化项。
- 「下载模板」保存设计和显示偏好。通过 Flow 的「阵容模板 → 导入模板」读入。
- 「下载画布」保存当前单队。在 Flow 的「文件 → 导入 → JSON 文件」中打开，导入前先备份现有工作区。
- 输入新码、移动画布元素、设置新绑定和导出 PNG 均在 Flow 编辑器中完成。

构建使用同级 `onmyoji-data` 的 `dist/v1/version.json`、对应的本地场景快照、素材目录和 `assets/`，以及同级 `onmyoji-api` 的本地解码实现。浏览器内使用已解码的公开样例。独立应用和组件库的常规构建无须运行试排页构建。

仅分发设计时运行 `npm run build:originals`。默认输出至 `dist-originals/`，也可在 `--` 后传入目标目录。打包设计只使用本仓库的模板与题图。独立文件与合并包任选一种导入。
