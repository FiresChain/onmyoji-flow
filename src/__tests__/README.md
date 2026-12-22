# Flow 测试

[项目测试策略](../../AGENTS.md#6-测试策略与发布检查)规定用例取舍和发布检查。[测试编写说明](TEST-RULES.md)列出选例和替换旧测试的方法。

## 日常验证

从改动可能影响的用户操作出发，选择相关文件。以下示例可按实际调用关系增减。

| 变更 | 建议起点 |
| --- | --- |
| 存档、切换画布、旧数据迁移 | `npm test -- useStore.test.ts schema.test.ts multi-instance-embed-isolation` |
| 图层调序和画布恢复 | `npm test -- layer-management useToolbarCanvasRefresh` |
| 工具栏导入和导出 | `npm test -- toolbar-wiring useToolbarImportExportCommands` |
| 长图排版和分区 | `npm test -- longBodyLayout longSectionsLayout dojoPresetPanel` |
| 组件库事件和多实例隔离 | `npm test -- embed-update-data multi-instance-embed-isolation` |

`npm test -- --changed HEAD` 按本地改动和依赖图筛选。动态加载、跨模块数据流和运行时配置可能需要手动补选。用 `npm run test:watch -- useStore.test.ts` 监听单个模块。

Vitest 使用 jsdom 和 [setup.ts](setup.ts)。涉及字体、实际尺寸、拖放、剪贴板或成图效果时，在已有的 5173 页面检查相关场景。

## 发布前

运行无过滤条件的 `npm test` 和 [发布检查](../../AGENTS.md#6-测试策略与发布检查)。以本次命令结果为准。目录中的旧报告和整理记录仅供追溯。
