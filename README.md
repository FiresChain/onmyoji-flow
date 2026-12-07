# onmyoji-flow

`onmyoji-flow` is a standalone flow editor and embeddable Vue component package.

## Package

- npm name: `@rookie4show/onmyoji-flow`
- style entry: `@rookie4show/onmyoji-flow/style.css`

## Local Development

```bash
npm install
npm run dev
```

阵容码由 `team-code/decode` 服务解码为成员、技能和御魂 ID。Flow 使用运行时从 R2 加载的素材目录解析名称与头像，并在客户端生成画布。旧服务返回的 `fileList` 在迁移期间仍可导入。

### 阵容码 API 地址

未设置 `VITE_TEAM_CODE_SERVICE_URL` 时，Flow 使用
`http://127.0.0.1:8787/onmyoji/v1/team-code/decode`。本地联调需在另一个终端启动 API：

```bash
cd ../onmyoji-api
npm install
npm run dev
```

也可在 Flow 的 `.env.local` 中配置已部署的完整接口地址，无需启动本地 API：

```dotenv
VITE_TEAM_CODE_SERVICE_URL=https://api.fireschain.org/onmyoji/v1/team-code/decode
```

修改环境变量后重启 Vite。`VITE_TEAM_CODE_SERVICE_URL` 是完整端点地址，不能只填写域名。

### 阵容模板

1. 在“阵容模板”中选择经典、紧凑横排、纵向卡片或“参考图 · 攻略卡片”，也可以打开模板副本编辑。
2. 在当前画布完成单套阵容，点击“保存为模板”：左侧选择阴阳师、式神、技能或御魂字段，右侧选择相应画布节点；“不绑定”会保存为不生成该字段的模板状态，预览中另可将元素保留为固定内容。
3. 首版支持 1 个阴阳师和 5 个式神。自动识别仅作为绑定建议，用户可以重新绑定、取消绑定或保留固定内容。
4. 标题、说明、资源名称可绑定为动态内容；御魂与技能不足时隐藏，多出时按所选的水平／竖直方向和间距追加。
5. 在“文件 → 导入 → 阵容码”中选择模板并导入。默认选择只影响下一次导入，已有画布不变。

模板库保存在当前浏览器，支持单个模板或整个模板库的 JSON 分享；重复 ID 作为副本导入。
修改自定义模板时，在“编辑副本”打开的新文件中编辑，再点“保存为模板”；内置模板总是另存副本。
式神可选择逐个绑定，或选择一个成员原型并按水平／竖直方向和间距重复生成；技能和御魂按模板中实际存在的资源节点重复，不会预设 1–10 个条目。边框、图片和注释等额外元素是固定内容；模板坐标以画布绝对位置保存。原有“主题设置”控制绘图默认样式，模板保留画布的实际设计。生成的阵容文档不依赖本地模板库即可展示。
选择“不使用模板”时沿用原有阵容码画布布局。当前支持六槽位阵容码。

## Build

```bash
# library build for npm publish
npm run build:lib

# app build (output: dist-app)
npm run build:app

# app build for GitHub Pages (/onmyoji-flow/, output: dist-app)
npm run build:pages
```

## Quality Gates

```bash
npm test
npm run lint
npm run typecheck
npm run format:check
```

## Use as Vue Component

```ts
import { YysEditorEmbed, YysEditorPreview } from '@rookie4show/onmyoji-flow'
import '@rookie4show/onmyoji-flow/style.css'
```

## Publish to npm

```bash
npm login
npm run build:lib
npm publish
```

## Deploy to GitHub Pages

`build-pages.yml` is the only workflow now.
It builds on `master` branch push and deploys `dist-app` to GitHub Pages automatically.
In repository settings, set Pages source to `GitHub Actions`.
