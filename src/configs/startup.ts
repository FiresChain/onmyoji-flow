import {
  enableBasicEditor,
  loadAssetCatalog,
  restoreCatalog,
  type AssetCatalog,
} from "./assetCatalog";
import { loadThemePack } from "./themePack";
import { needsThemeRestore } from "@/ts/workspaceStorage";

const cacheName = "flow-asset-catalog-v1";

async function remember(url: string, catalog: AssetCatalog) {
  try {
    const cache = await caches.open(cacheName);
    await cache.put(url, new Response(JSON.stringify(catalog)));
  } catch {
    /* Browser storage is optional. */
  }
}

async function restore(url: string) {
  try {
    const cached = await (await caches.open(cacheName)).match(url);
    if (cached) {
      restoreCatalog(await cached.json());
      return true;
    }
  } catch {
    /* Ignore inaccessible or incompatible cache entries. */
  }
  return false;
}

async function request(url: string) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const splash = document.getElementById("flow-start") as
      | (HTMLElement & { catalog?: (loaded: number, rate: number) => void })
      | null;
    const catalog = await loadAssetCatalog(
      url,
      controller.signal,
      splash?.catalog,
    );
    if (!import.meta.env.DEV) void remember(url, catalog);
  } finally {
    clearTimeout(timer);
  }
}

async function prepareCatalog(url: string) {
  try {
    await request(url);
  } catch (error) {
    console.warn("素材目录加载失败", error);
    if (!import.meta.env.DEV && (await restore(url))) {
      notice("暂时无法更新素材，已使用上次的目录。");
      return;
    }
    enableBasicEditor();
    notice("素材目录暂不可用，可继续编辑画布。", () => request(url));
  }
}

function notice(text: string, retry?: () => Promise<void>) {
  const panel = document.createElement("div");
  panel.setAttribute("role", "status");
  panel.className = "flow-startup-notice";
  panel.textContent = text;
  const button = document.createElement("button");
  button.textContent = retry ? "重新加载素材" : "知道了";
  button.onclick = async () => {
    if (retry) {
      button.disabled = true;
      button.textContent = "正在加载…";
      try {
        await retry();
      } catch {
        button.disabled = false;
        button.textContent = "加载失败，重试";
        return;
      }
    }
    panel.remove();
  };
  panel.append(button);
  document.body.append(panel);
}

export async function prepareEditor(base: string, url: string) {
  const themes = loadThemePack(base);
  const catalog = prepareCatalog(url);
  // Theme IDs must be registered before validating an existing extended design.
  if (needsThemeRestore()) await themes;
  await catalog;
}
