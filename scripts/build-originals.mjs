// Standalone JSON distribution. This build has no catalog or decoder dependency.
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const root = fileURLToPath(new URL("../", import.meta.url));
const dest = resolve(root, process.argv[2] || "dist-originals");
const server = await createServer({
  root,
  configFile: false,
  resolve: { alias: { "@": resolve(root, "src") } },
  server: { middlewareMode: true, watch: null, hmr: false, ws: false },
  optimizeDeps: { noDiscovery: true },
});
try {
  const { createOriginalBundle } = await server.ssrLoadModule(
    "/src/utils/teamTemplateStorage.ts",
  );
  const pack = createOriginalBundle();
  await mkdir(dest, { recursive: true });
  const save = (name, content) =>
    writeFile(resolve(dest, name), JSON.stringify(content, null, 2) + "\n");
  await save("flow-originals.templates.json", pack);
  for (const design of pack.templates)
    await save(design.name + ".template.json", design);
  console.log(`已导出 ${pack.templates.length} 款原创设计至 ${dest}`);
} finally {
  await server.close();
}
