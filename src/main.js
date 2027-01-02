import { createApp } from "vue";
import { prepareEditor } from "./configs/startup";
import App from "./App.vue";
import { setAssetBaseUrl } from "./utils/assetUrl";
import {
  DEFAULT_ASSET_BASE_URL,
  resolveAssetCatalogUrl,
} from "./configs/assetCatalog";

import ElementPlus from "element-plus";
import "element-plus/dist/index.css";
import "./assets/tools-theme.css";
import * as ElementPlusIconsVue from "@element-plus/icons-vue";

// default styles
import "vue3-draggable-resizable/dist/Vue3DraggableResizable.css";

import { createI18n } from "vue-i18n";

// 引入语言文件
import zh from "./locales/zh.json";
import ja from "./locales/ja.json";
import en from "./locales/en.json";

import { createPinia } from "pinia"; // 导入 Pinia
import { useFilesStore } from "./ts/useStore";

// Production can override the shared R2 origin.
const assetBaseUrl =
  import.meta.env.VITE_ASSET_BASE_URL || DEFAULT_ASSET_BASE_URL;
setAssetBaseUrl(assetBaseUrl);

// 定义支持的语言列表
const supportedLanguages = ["zh", "ja", "en"];

const normalizeLocale = (input) => {
  if (typeof input !== "string") return "";
  const value = input.trim().toLowerCase();
  if (!value) return "";
  const short = value.split("-")[0];
  return supportedLanguages.includes(short) ? short : "";
};

const resolveLocale = () => {
  const queryLocale =
    typeof window !== "undefined"
      ? normalizeLocale(new URLSearchParams(window.location.search).get("lang"))
      : "";
  const storedLocale =
    typeof localStorage !== "undefined"
      ? normalizeLocale(localStorage.getItem("yys-editor.locale"))
      : "";
  const locale = queryLocale || storedLocale || "zh";

  if (
    typeof localStorage !== "undefined" &&
    queryLocale &&
    queryLocale !== storedLocale
  ) {
    localStorage.setItem("yys-editor.locale", queryLocale);
  }

  return locale;
};

const locale = resolveLocale();

const i18n = createI18n({
  locale: locale, // 设置默认语言
  fallbackLocale: "zh", // 设置备用语言
  messages: {
    zh,
    ja,
    en,
  },
});

const splash = () => document.getElementById("flow-start");
const startApp = async () => {
  splash()?.step(72, "正在准备素材目录");
  const catalogUrl = resolveAssetCatalogUrl(assetBaseUrl);
  // Localhost has its own CDN cache variant because the catalog varies by Origin.
  await prepareEditor(
    assetBaseUrl,
    import.meta.env.DEV ? `${catalogUrl}?dev=${Date.now()}` : catalogUrl,
  );

  splash()?.step(90, "正在打开工作区");
  const app = createApp(App, {
    onWorkspaceReady: () => splash()?.step(100, "工作区已就绪"),
  });
  for (const [key, component] of Object.entries(ElementPlusIconsVue)) {
    app.component(key, component);
  }

  const pinia = createPinia();
  app.use(pinia).use(i18n).use(ElementPlus).mount("#app");

  useFilesStore();
};

void startApp().catch((error) => {
  splash()?.fail();
  console.error("onmyoji-flow failed to start", error);
  throw error;
});
