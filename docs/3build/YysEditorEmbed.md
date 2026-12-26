# YysEditorEmbed 使用文档

## 阵容模板使用补充

edit 模式且显示工具栏时，可使用“保存为模板”“阵容模板”，并在阵容码导入窗口选择模板。
该能力不需要新增组件 props；`config.theme` 不是阵容模板配置项。模板库按浏览器 origin 本地保存，支持 JSON 分享。
保存/导出的 GraphData 已包含最终布局与资源，preview 模式及其他浏览器不需要安装对应模板。
阵容码服务沿用构建时的 `VITE_TEAM_CODE_SERVICE_URL`（完整 decode 地址）；默认是本地 8787。
联调启动命令及线上配置见仓库 README 的“阵容码 API 地址”。

## 简介

YysEditorEmbed 是 onmyoji-flow 的可嵌入式组件版本，可以作为 Vue 组件集成到其他项目中。

## 安装

### 方式 1：本地引用（开发阶段）

在 `package.json` 中添加：

```json
{
  "dependencies": {
    "@rookie4show/onmyoji-flow": "file:../onmyoji-flow"
  }
}
```

然后运行：

```bash
npm install
```

### 方式 2：npm 包（发布后）

```bash
npm install @rookie4show/onmyoji-flow
```

## 基础使用

### 1. 引入组件

```vue
<script setup>
import { ref } from "vue";
import { YysEditorEmbed } from "@rookie4show/onmyoji-flow";
import "@rookie4show/onmyoji-flow/style.css";

const flowData = ref({
  nodes: [],
  edges: [],
});
</script>

<template>
  <YysEditorEmbed :data="flowData" mode="edit" :height="600" />
</template>
```

### 2. 预览模式

```vue
<template>
  <YysEditorEmbed :data="flowData" mode="preview" :height="400" />
</template>
```

## 独立站与嵌入页

`npm run build:pages` 将独立站入口写入 `dist-app/index.html`，分享图来自
`public/share.png`。入口的规范网址是 `https://fireschain.org/onmyoji-flow/`。
嵌入组件不会修改宿主页面的标题、摘要或规范网址，这些信息由宿主页面自行设置。

## 素材地址

组件启动时从 `https://onmyoji-assets.fireschain.org/assets/catalog.json` 加载式神、御魂等
素材目录，目录中的图片使用 `/assets/...` 路径。目录加载失败时组件不会初始化，并通过
`error` 事件报告错误；没有打包在库内的本地 JSON 回退。

独立 GitHub Pages 构建通过 `VITE_ASSET_BASE_URL` 指向公共 R2 域名。嵌入组件默认使用
上述公共域名；也可以通过 `asset-base-url` 同时指定目录和图片的根地址：

```vue
<YysEditorEmbed
  asset-base-url="https://onmyoji-assets.fireschain.org"
  @error="handleCatalogError"
/>
```

如需在组件挂载前主动加载，库也导出 `loadAssetCatalog()` 和
`resolveAssetCatalogUrl()`；同一页面上的所有组件会共享一次请求。

素材根地址只会替换以 `/assets/` 开头的内置路径，外部 URL、Data URL 和用户上传的
图片不会被改写。若需要截图或导出包含跨域素材，R2 自定义域名必须保留允许宿主站点
读取的 CORS 配置。

正式构建还可以通过 `VITE_ASSET_VERSION` 为公共素材 URL 添加版本查询参数。迁移
素材域名或调整 CORS 后建议递增该值，以绕过浏览器已有的长期缓存。

### 3. 编辑模式

```vue
<template>
  <YysEditorEmbed
    :data="flowData"
    mode="edit"
    :height="600"
    @save="handleSave"
    @cancel="handleCancel"
  />
</template>

<script setup>
const handleSave = (data) => {
  console.log("保存数据:", data);
  // 保存到后端或本地
};

const handleCancel = () => {
  console.log("取消编辑");
};
</script>
```

## API 文档

### Props

| 属性                 | 类型                  | 默认值      | 说明                                                 |
| -------------------- | --------------------- | ----------- | ---------------------------------------------------- |
| `data`               | `GraphData`           | `undefined` | 初始数据（LogicFlow GraphData 格式）                 |
| `mode`               | `'preview' \| 'edit'` | `'edit'`    | 模式：预览或编辑                                     |
| `width`              | `string \| number`    | `'100%'`    | 宽度                                                 |
| `height`             | `string \| number`    | `'600px'`   | 高度                                                 |
| `showToolbar`        | `boolean`             | `true`      | 是否显示工具栏（仅编辑模式）                         |
| `showPropertyPanel`  | `boolean`             | `true`      | 编辑模式下是否显示右侧属性面板                       |
| `showComponentPanel` | `boolean`             | `true`      | 是否显示组件库（仅编辑模式）                         |
| `config`             | `EditorConfig`        | `{}`        | 已生效：`grid/snapline/keyboard/locale/teamCodeCopy` |

### Events

| 事件          | 参数                | 说明                     |
| ------------- | ------------------- | ------------------------ |
| `update:data` | `(data: GraphData)` | 数据变更（实时）         |
| `save`        | `(data: GraphData)` | 保存（用户点击保存按钮） |
| `cancel`      | `()`                | 取消（用户点击取消按钮） |
| `error`       | `(error: Error)`    | 错误                     |

> 契约说明（2026-06）：`showPropertyPanel` 已在 `mode='edit'` 下生效；`config` 当前已生效 `grid/snapline/keyboard/locale/teamCodeCopy`，`theme` 仍为兼容保留。

### 方法（通过 ref 调用）

| 方法                 | 参数                                   | 返回值                           | 说明                   |
| -------------------- | -------------------------------------- | -------------------------------- | ---------------------- |
| `getGraphData()`     | -                                      | `GraphData \| null`              | 获取当前画布数据       |
| `setGraphData(data)` | `GraphData`                            | `void`                           | 设置画布数据           |
| `fitView()`          | `(verticalOffset?, horizontalOffset?)` | `boolean`                        | 适配当前画布内容       |
| `translate(x, y)`    | `number, number`                       | `boolean`                        | 平移当前画布           |
| `getTransform()`     | -                                      | `Record<string, number> \| null` | 获取当前缩放和平移状态 |

### 类型定义

```typescript
interface GraphData {
  nodes: NodeData[];
  edges: EdgeData[];
}

interface NodeData {
  id: string;
  type: string;
  x: number;
  y: number;
  properties?: Record<string, any>;
  text?: { value: string };
}

interface EdgeData {
  id: string;
  type: string;
  sourceNodeId: string;
  targetNodeId: string;
  properties?: Record<string, any>;
}

interface EditorConfig {
  grid?: boolean;
  snapline?: boolean;
  keyboard?: boolean;
  theme?: "light" | "dark";
  locale?: "zh" | "ja" | "en";
  teamCodeCopy?: boolean | TeamCodeCopyConfig;
}

interface TeamCodeCopyConfig {
  enabled?: boolean;
  visibility?: "auto" | "hover" | "always" | "hidden";
  exportHidden?: boolean;
}
```

`teamCodeCopy` 仅影响预览模式；复制按钮是 DOM overlay，不写入 GraphData，也不属于导出图片内容。`visibility='auto'` 时，桌面端 hover/focus 显示，触屏端常驻显示。

## 使用场景

### 场景 1：在 Wiki 中作为块插件

```vue
<template>
  <div class="yys-editor-block">
    <!-- 预览模式 -->
    <div v-if="!isEditing" @click="startEdit">
      <YysEditorEmbed
        mode="preview"
        :data="flowData"
        :height="400"
        :config="{ teamCodeCopy: { enabled: true } }"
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
      />
    </el-dialog>
  </div>
</template>

<script setup>
import { ref } from "vue";
import { YysEditorEmbed } from "@rookie4show/onmyoji-flow";
import "@rookie4show/onmyoji-flow/style.css";

const isEditing = ref(false);
const flowData = ref({
  nodes: [],
  edges: [],
});

const startEdit = () => {
  isEditing.value = true;
};

const handleSave = (data) => {
  flowData.value = data;
  isEditing.value = false;
  // 保存到文档
  saveToDocument(data);
};

const handleCancel = () => {
  isEditing.value = false;
};

const saveToDocument = async (data) => {
  // 调用 API 保存到后端
  await fetch("/api/documents/update", {
    method: "POST",
    body: JSON.stringify({ flowData: data }),
  });
};
</script>

<style scoped>
.yys-editor-block {
  margin: 20px 0;
}

.edit-btn {
  margin-top: 10px;
  padding: 8px 16px;
  background: #409eff;
  color: white;
  border: none;
  border-radius: 4px;
  cursor: pointer;
}
</style>
```

### 场景 2：在管理后台中使用

```vue
<template>
  <div class="admin-editor">
    <YysEditorEmbed
      ref="editorRef"
      mode="edit"
      :data="flowData"
      :height="'calc(100vh - 100px)'"
      @save="handleSave"
    />
  </div>
</template>

<script setup>
import { ref, onMounted } from "vue";
import { YysEditorEmbed } from "@rookie4show/onmyoji-flow";
import "@rookie4show/onmyoji-flow/style.css";

const editorRef = ref();
const flowData = ref(null);

// 从后端加载数据
onMounted(async () => {
  const response = await fetch("/api/flow/123");
  flowData.value = await response.json();
});

const handleSave = async (data) => {
  // 保存到后端
  await fetch("/api/flow/123", {
    method: "PUT",
    body: JSON.stringify(data),
  });
  alert("保存成功");
};

// 手动获取数据
const getData = () => {
  const data = editorRef.value?.getGraphData();
  console.log("当前数据:", data);
};
</script>
```

### 场景 3：只读展示

```vue
<template>
  <div class="flow-display">
    <h2>流程图展示</h2>
    <YysEditorEmbed mode="preview" :data="flowData" :height="500" />
  </div>
</template>

<script setup>
import { ref } from "vue";
import { YysEditorEmbed } from "@rookie4show/onmyoji-flow";
import "@rookie4show/onmyoji-flow/style.css";

const flowData = ref({
  nodes: [
    {
      id: "node1",
      type: "rect",
      x: 100,
      y: 100,
      text: { value: "开始" },
    },
  ],
  edges: [],
});
</script>
```

## 高级用法

### 属性说明（showPropertyPanel 已生效，config 部分生效）

```vue
<template>
  <YysEditorEmbed
    :data="flowData"
    mode="edit"
    :config="{ grid: true, snapline: true }"
    :showPropertyPanel="false"
  />
</template>
```

以上写法中，`showPropertyPanel` 会在编辑模式下控制右侧属性面板显示；`config` 的 `grid/snapline/keyboard` 会在编辑模式生效。

### 阵容码复制

攻略预览页可启用队伍组阵容码复制：

```vue
<YysEditorEmbed
  mode="preview"
  :data="flowData"
  :config="{
    teamCodeCopy: {
      enabled: true,
      visibility: 'auto',
    },
  }"
/>
```

阵容码配置保存在 `dynamic-group` 的 `properties.groupMeta.teamCode`，仅 `groupKind='team'` 生效。默认优先复制长码；短码可作为作者手动配置的短期传播选项。

宿主若需要自行渲染文档层工具栏，可关闭内置 overlay，并复用库导出的能力提取函数：

```ts
import { getTeamCodeCopyItems } from "@rookie4show/onmyoji-flow";

const [primaryTeamCode] = getTeamCodeCopyItems(flowData);
```

`getTeamCodeCopyItems(graphData)` 返回 `{ id, label, code, groupName }[]`，只提取 `groupKind='team'`
且 `teamCode.enabled=true` 的 dynamic-group；默认优先长码，`preferred='short'` 且短码存在时优先短码。
返回值不包含 UI 坐标，适合由 wiki、文档编辑器等宿主自行决定按钮位置和交互。

### 监听数据变化

```vue
<template>
  <YysEditorEmbed
    :data="flowData"
    mode="edit"
    @update:data="handleDataChange"
  />
</template>

<script setup>
const handleDataChange = (data) => {
  console.log("数据变化:", data);
  // 实时保存到本地存储
  localStorage.setItem("flowData", JSON.stringify(data));
};
</script>
```

### 错误处理

```vue
<template>
  <YysEditorEmbed :data="flowData" mode="edit" @error="handleError" />
</template>

<script setup>
const handleError = (error) => {
  console.error("编辑器错误:", error);
  alert(`发生错误: ${error.message}`);
};
</script>
```

## 样式定制

### 覆盖默认样式

```vue
<style>
/* 修改编辑器背景色 */
.yys-editor-embed {
  background: #ffffff !important;
}

/* 修改画布背景 */
.yys-editor-embed .lf-canvas {
  background: #f9f9f9 !important;
}
</style>
```

### 响应式布局

```vue
<template>
  <div class="responsive-editor">
    <YysEditorEmbed
      :data="flowData"
      mode="edit"
      width="100%"
      :height="editorHeight"
    />
  </div>
</template>

<script setup>
import { ref, onMounted, onUnmounted } from "vue";

const editorHeight = ref(600);

const updateHeight = () => {
  editorHeight.value = window.innerHeight - 200;
};

onMounted(() => {
  updateHeight();
  window.addEventListener("resize", updateHeight);
});

onUnmounted(() => {
  window.removeEventListener("resize", updateHeight);
});
</script>
```

## 常见问题

### Q: 如何在 Nuxt 3 中使用？

A: 在 Nuxt 3 中，需要将组件设置为客户端渲染：

```vue
<template>
  <ClientOnly>
    <YysEditorEmbed :data="flowData" mode="edit" />
  </ClientOnly>
</template>
```

### Q: 如何保存和加载数据？

A: 使用 `getGraphData()` 和 `setGraphData()` 方法：

```vue
<script setup>
const editorRef = ref();

// 保存
const save = () => {
  const data = editorRef.value?.getGraphData();
  localStorage.setItem("flowData", JSON.stringify(data));
};

// 加载
const load = () => {
  const data = JSON.parse(localStorage.getItem("flowData"));
  editorRef.value?.setGraphData(data);
};
</script>
```

### Q: 如何禁用某些 UI 元素？

A: 使用 Props 控制：

```vue
<template>
  <YysEditorEmbed
    mode="edit"
    :show-toolbar="false"
    :show-component-panel="false"
  />
</template>
```

### Q: 如何集成到现有项目？

A: 参考上面的"场景 1：在 Wiki 中作为块插件"示例。

## 浏览器兼容性

- Chrome >= 90
- Firefox >= 88
- Safari >= 14
- Edge >= 90

## 许可证

MIT

## 支持

如有问题，请提交 Issue 或联系开发团队。
