import { createApp } from "vue";
import { createI18n } from "vue-i18n";
import { catalog } from "virtual:guide-samples";
import { loadAssetCatalog } from "@/configs/assetCatalog";
import zh from "@/locales/zh.json";
import GuideReader from "./GuideReader.vue";

loadAssetCatalog(catalog)
  .then(() => {
    createApp(GuideReader)
      .use(createI18n({ legacy: false, locale: "zh", messages: { zh } }))
      .mount("#app");
  })
  .catch(() => {
    document.querySelector("#app").textContent =
      "无法加载离线素材，请用浏览器打开完整文件。";
  });
