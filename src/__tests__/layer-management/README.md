# 图层管理测试

[real-scenario.spec.ts](real-scenario.spec.ts) 在页面容器中挂载 FlowEditor，使用真实 LogicFlow 节点验证新增层级、选中节点与显式目标的调序，以及工作区记录的层级。画布刷新后的层级和视口恢复见 [useToolbarCanvasRefresh.test.ts](../useToolbarCanvasRefresh.test.ts)。

```bash
npm test -- layer-management useToolbarCanvasRefresh
```

历史问题和当时的测试结果见 [早期报告](../README-测试报告.md)。
