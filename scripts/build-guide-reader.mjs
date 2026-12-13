import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, extname, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import vue from "@vitejs/plugin-vue";
import { build } from "vite";

const root = fileURLToPath(new URL("../", import.meta.url));
const dataRoot = resolve(root, "../onmyoji-data");
const dist = resolve(dataRoot, "dist");
const assets = resolve(dataRoot, "assets");
const entry = resolve(root, "examples/guide-reader/main.js");
const legacyFilename = process.argv.includes("--originals");
const dest = process.argv.slice(2).find((a) => a !== "--originals");
const outputPath = dest
  ? resolve(dest)
  : resolve(
      root,
      legacyFilename ? "dist-reader/originals.html" : "dist-reader/index.html",
    );
const virtualId = "virtual:guide-samples";
const resolvedId = "\0" + virtualId;

function inside(directory, name) {
  const path = resolve(directory, name);
  if (!path.startsWith(directory + sep)) {
    throw new Error(`路径超出数据目录：${name}`);
  }
  return path;
}

const readJson = async (path) => JSON.parse(await readFile(path, "utf8"));
const dataUrl = (file, type) =>
  `data:${type};base64,${file.toString("base64")}`;

async function loadSamples() {
  const version = await readJson(resolve(dist, "v1/version.json"));
  const { targets } = await readJson(inside(dist, version.objects.scenes));
  const rawCatalog = await readFile(inside(dist, version.objects.assetCatalog));
  const { libraries } = JSON.parse(rawCatalog.toString("utf8"));
  const { inspectTeamCode } = await import(
    new URL("../../onmyoji-api/src/team-inspection.js", import.meta.url)
  );
  // This offline showcase uses a small set of public PvE examples.
  const showcase = new Set([
    118, 121, 122, 125, 156, 157, 158, 159, 160, 167, 170, 171, 172, 173, 174,
    175, 176, 177, 178,
  ]);
  const samples = targets
    .filter(({ enabled, source }) => enabled && source === "team-code")
    .filter(({ id }) => showcase.has(Number(id.replace(/^team-target-/, ""))))
    .map(({ id, label: name, sceneLabel: scene, code }) => {
      const suffix = /^team-target-(\d+)$/.exec(id)?.[1];
      if (!suffix) throw new Error(`场景快照的阵容编号无效：${id}`);
      return {
        id: Number(suffix),
        name,
        scene,
        code,
        payload: inspectTeamCode(code),
      };
    });
  if (!samples.length) throw new Error("场景快照没有启用的阵容码样例");

  const wanted = {
    onmyoji: new Set(),
    shikigami: new Set(),
    yuhun: new Set(["300000"]),
  };
  for (const { payload } of samples) {
    for (const { occupied, kind, id, yuhunSetGroups } of payload.formation
      .members) {
      if (!occupied) continue;
      wanted[kind].add(String(id));
      for (const group of yuhunSetGroups) {
        for (const set of group) {
          // Match the short IDs handled by the view's team-code projection.
          wanted.yuhun.add(String(set < 1000 ? set + 300000 : set));
        }
      }
    }
  }
  const avatarPaths = new Set();
  for (const [library, ids] of Object.entries(wanted)) {
    for (const { id, avatar } of libraries[library]) {
      if (ids.has(String(id)) && avatar) avatarPaths.add(avatar);
    }
  }
  const imageTypes = new Map([
    [".avif", "image/avif"],
    [".jpeg", "image/jpeg"],
    [".jpg", "image/jpeg"],
    [".png", "image/png"],
    [".webp", "image/webp"],
  ]);
  const pictures = Object.fromEntries(
    await Promise.all(
      [...avatarPaths].map(async (avatar) => {
        const type = imageTypes.get(extname(avatar).toLowerCase());
        if (!avatar.startsWith("/assets/") || !type) {
          throw new Error(`无法打包素材路径：${avatar}`);
        }
        const file = await readFile(
          inside(assets, avatar.slice("/assets/".length)),
        );
        return [avatar, dataUrl(file, type)];
      }),
    ),
  );
  return {
    samples,
    pictures,
    catalog: dataUrl(rawCatalog, "application/json"),
  };
}

const { samples, pictures, catalog } = await loadSamples();
const result = await build({
  root,
  configFile: false,
  envFile: false,
  envPrefix: [],
  publicDir: false,
  resolve: { alias: { "@": resolve(root, "src") } },
  plugins: [
    vue(),
    {
      name: "guide-reader-samples",
      resolveId: (id) => (id === virtualId ? resolvedId : undefined),
      load: (id) =>
        id === resolvedId
          ? `export const samples = ${JSON.stringify(samples)};\nexport const pictures = ${JSON.stringify(pictures)};\nexport const catalog = ${JSON.stringify(catalog)};`
          : undefined,
    },
  ],
  build: {
    write: false,
    modulePreload: false,
    assetsInlineLimit: Infinity,
    cssCodeSplit: false,
    rolldownOptions: { input: entry, output: { codeSplitting: false } },
  },
});

const files = [result].flat().flatMap(({ output }) => output);
const chunks = files.filter((file) => file.type === "chunk");
const styles = files.filter(
  (file) => file.type === "asset" && file.fileName.endsWith(".css"),
);
if (
  chunks.length !== 1 ||
  chunks[0].imports.length ||
  chunks[0].dynamicImports.length ||
  files.length !== chunks.length + styles.length
) {
  throw new Error("离线阅读器构建产生了无法内嵌的依赖");
}

const script = chunks[0].code.replace(/<\/(script)/gi, "<\\/$1");
const style = styles
  .map(({ source }) => source)
  .join("\n")
  .replace(/<\/(style)/gi, "<\\/$1");
const html = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Flow · 原创阵容六式</title>
  <style>${style}</style>
</head>
<body>
  <div id="app">正在加载离线阵容样例…</div>
  <script type="module">${script}</script>
</body>
</html>
`;

await mkdir(dirname(outputPath), { recursive: true });
await writeFile(outputPath, html);
console.log(
  `已生成 ${relative(process.cwd(), outputPath)}（${samples.length} 支阵容，${Object.keys(pictures).length} 张素材）`,
);
