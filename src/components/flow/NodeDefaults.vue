<script setup lang="ts">
import { computed, ref } from "vue";
import { useSafeI18n } from "@/ts/useSafeI18n";
import {
  getAssetDataSource,
  isAssetCatalogLoaded,
} from "@/configs/assetCatalog";
import { ASSET_LIBRARY_IDS, type AssetLibraryId } from "@/types/assets";
import type { NodeCreateSizeConfig } from "@/utils/nodeCreateSizeConfig";
import { resolveAssetUrl } from "@/utils/assetUrl";
const draft = defineModel<NodeCreateSizeConfig>({ required: true });
const props = defineProps<{ locale: string }>();
const { t } = useSafeI18n();
const types = [...ASSET_LIBRARY_IDS, "image"] as const;
const library = ref<AssetLibraryId | "image">("shikigami");
const size = computed(() =>
  library.value === "image"
    ? draft.value.imageNode
    : draft.value.assetSelectorByLibrary[library.value],
);
const design = computed(() =>
  library.value === "image"
    ? undefined
    : draft.value.assetThemeByLibrary[library.value],
);
const style = computed(() => design.value?.nodeStyle);
const label = computed(() => design.value?.name);
const asset = computed(() => {
  if (!isAssetCatalogLoaded() || library.value === "image") return;
  return getAssetDataSource(library.value, props.locale).find(
    (item) => item.avatar,
  );
});
const appearance = ref<"graphic" | "label">("graphic");
const labelFields = [
  { key: "offsetX", min: -600, max: 600, title: "nameOffsetX" },
  { key: "offsetY", min: -600, max: 600, title: "nameOffsetY" },
  { key: "width", min: 40, max: 1200, title: "nameWidth" },
  { key: "height", min: 20, max: 1200, title: "nameHeight" },
] as const;
const scale = computed(() => {
  const { width: w, height: h } = size.value;
  const l = label.value;
  let width = w,
    height = h;
  if (l?.show) {
    width = Math.max(w, Math.abs(l.offsetX) * 2 + l.width);
    height = Math.max(h, Math.abs(h / 2 + l.offsetY) * 2 + l.height);
  }
  return Math.min(1, 180 / width, 200 / height);
});
function toggleTransparent(value: boolean | string | number) {
  if (style.value)
    style.value.fill = value
      ? "transparent"
      : lastFill.value[library.value] || "#ffffff";
}
const lastFill = ref<Record<string, string>>({});
function rememberFill(value: string | null) {
  if (value && value !== "transparent") lastFill.value[library.value] = value;
}
</script>
<template>
  <div class="type-list">
    <button
      v-for="id in types"
      :key="id"
      type="button"
      :aria-pressed="library === id"
      @click="library = id"
    >
      {{
        t(id === "image" ? "flow.components.image.name" : "assetLibrary." + id)
      }}
    </button>
  </div>
  <div class="defaults-row">
    <span>{{ t("settings.useStyle") }}</span>
    <el-switch
      v-model="draft.assetThemeEnabled"
      :aria-label="t('settings.useStyle')"
    />
  </div>
  <div class="defaults-layout">
    <div class="defaults-form">
      <div class="fields">
        <label v-for="key in ['width', 'height'] as const" :key="key"
          >{{ t("nodeSize." + key) }} (px)
          <el-input-number
            v-model="size[key]"
            :aria-label="t('nodeSize.' + key)"
            :min="40"
            :max="1200"
            controls-position="right"
            size="small"
          />
        </label>
      </div>
      <template v-if="design && label && style">
        <div class="style-tabs">
          <button
            type="button"
            v-for="key in ['graphic', 'label'] as const"
            :key="key"
            :aria-pressed="appearance === key"
            @click="appearance = key"
          >
            {{ t("settings." + key) }}
          </button>
        </div>
        <div class="fields" v-if="appearance === 'graphic'">
          <div class="field">
            {{ t("flow.style.fill") }}
            <div class="colors">
              <el-color-picker
                v-model="style.fill"
                show-alpha
                popper-class="onmyoji-flow-popper"
                @change="rememberFill"
              />
              <el-checkbox
                :model-value="style.fill === 'transparent'"
                @change="
                  (value) => {
                    rememberFill(style?.fill || null);
                    toggleTransparent(value);
                  }
                "
                >{{ t("flow.style.transparent") }}</el-checkbox
              >
            </div>
          </div>
          <div class="field">
            {{ t("flow.style.stroke") }}
            <div>
              <el-color-picker
                v-model="style.stroke"
                popper-class="onmyoji-flow-popper"
              />
            </div>
          </div>
          <label
            >{{ t("settings.strokeWidth")
            }}<el-input-number
              size="small"
              v-model="style.strokeWidth"
              :min="0"
              :max="20"
              controls-position="right"
          /></label>
          <label
            >{{ t("flow.style.radius")
            }}<el-input-number
              size="small"
              v-model="style.radius"
              :min="0"
              :max="200"
              controls-position="right"
          /></label>
          <div class="opacity field">
            {{ t("flow.style.opacity")
            }}<el-slider
              v-model="style.opacity"
              :min="0"
              :max="1"
              :step="0.05"
              show-input
              :show-input-controls="false"
            />
          </div>
        </div>
        <template v-else>
          <div class="defaults-row">
            {{ t("assetPanel.nameVisible")
            }}<el-switch
              v-model="label.show"
              :aria-label="t('assetPanel.nameVisible')"
            />
          </div>
          <div class="fields">
            <label v-for="f in labelFields" :key="f.key"
              >{{ t("nodeSize." + f.title)
              }}<el-input-number
                v-model="label[f.key]"
                size="small"
                :min="f.min"
                :max="f.max"
                controls-position="right"
            /></label>
            <label
              >{{ t("nodeSize.fontSize")
              }}<el-input-number
                size="small"
                v-model="label.textStyle.fontSize"
                :min="8"
                :max="96"
                controls-position="right"
            /></label>
            <label
              >{{ t("nodeSize.lineHeight")
              }}<el-input-number
                size="small"
                v-model="label.textStyle.lineHeight"
                :min="0.8"
                :max="3"
                :step="0.1"
                controls-position="right"
            /></label>
            <label
              >{{ t("nodeSize.fontWeight")
              }}<el-select
                size="small"
                v-model="label.textStyle.fontWeight"
                popper-class="onmyoji-flow-popper"
                ><el-option
                  v-for="weight in [300, 400, 500, 600, 700]"
                  :key="weight"
                  :label="t('flow.style.weight.' + weight)"
                  :value="weight" /></el-select
            ></label>
            <label
              >{{ t("flow.style.textAlign")
              }}<el-select
                size="small"
                v-model="label.textStyle.align"
                popper-class="onmyoji-flow-popper"
                ><el-option
                  v-for="align in ['left', 'center', 'right']"
                  :key="align"
                  :label="t('flow.style.align.' + align)"
                  :value="align" /></el-select
            ></label>
            <div class="field">
              {{ t("nodeSize.textColor") }}
              <div>
                <el-color-picker
                  v-model="label.textStyle.color"
                  popper-class="onmyoji-flow-popper"
                />
              </div>
            </div>
          </div>
        </template>
      </template>
    </div>
    <div class="design-sample">
      <div class="sample-plane" :style="{ transform: 'scale(' + scale + ')' }">
        <div
          class="sample-shape"
          :style="{
            width: size.width + 'px',
            height: size.height + 'px',
            background: style?.fill || 'transparent',
            border: style
              ? style.strokeWidth + 'px solid ' + style.stroke
              : '1px dashed var(--el-text-color-secondary)',
            borderRadius: (style?.radius || 0) + 'px',
            opacity: style?.opacity,
          }"
        >
          <img
            v-if="asset"
            :src="String(resolveAssetUrl(asset.avatar))"
            :alt="asset.name"
          />
          <span v-else>{{ size.width }} × {{ size.height }}</span>
        </div>
        <span
          v-if="label?.show && asset"
          class="sample-caption"
          :style="{
            left: label.offsetX + 'px',
            top: size.height / 2 + label.offsetY + 'px',
            width: label.width + 'px',
            height: label.height + 'px',
            fontSize: label.textStyle.fontSize + 'px',
            fontWeight: label.textStyle.fontWeight,
            color: label.textStyle.color,
            lineHeight: label.textStyle.lineHeight,
            textAlign: label.textStyle.align,
          }"
          >{{ asset.name }}</span
        >
      </div>
    </div>
  </div>
</template>
<style scoped>
.type-list,
.style-tabs,
.colors,
.defaults-row {
  display: flex;
  align-items: center;
  gap: 6px;
}
.type-list {
  flex-wrap: wrap;
  gap: 4px;
}
.type-list button,
.style-tabs button {
  font: inherit;
  font-size: 13px;
  background: transparent;
  color: var(--el-text-color-regular);
  cursor: pointer;
  border-radius: var(--flow-radius);
  border: 0;
  height: 30px;
  padding: 0 10px;
}
.type-list button[aria-pressed="true"],
.type-list button:hover {
  color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
}
.type-list button[aria-pressed="true"] {
  font-weight: 600;
}
.defaults-row {
  justify-content: space-between;
  padding: 6px 0;
}
.defaults-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 214px;
  gap: 20px;
  border-top: 1px solid var(--el-border-color);
  padding-top: 14px;
}
.fields {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px 12px;
}
.fields > label,
.field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}
.fields :deep(.el-input-number) {
  width: 100%;
}
.style-tabs {
  margin: 14px 0 12px;
  border-bottom: 1px solid var(--el-border-color);
}
.style-tabs button {
  padding: 0 6px;
  border-radius: 0;
}
.style-tabs button[aria-pressed="true"] {
  color: var(--el-color-primary);
  box-shadow: inset 0 -2px var(--el-color-primary);
}
.opacity {
  grid-column: 1/-1;
}
.opacity :deep(.el-input-number) {
  width: 78px;
}
.design-sample {
  height: 240px;
  position: sticky;
  top: 0;
  display: grid;
  place-items: center;
  border-radius: var(--flow-radius);
  background: radial-gradient(var(--el-border-color) 1px, transparent 1px) 0
    0/12px 12px var(--el-bg-color-page);
  overflow: hidden;
  border: 1px solid var(--el-border-color);
}
.sample-plane {
  position: relative;
  width: 0;
  height: 0;
}
.sample-shape,
.sample-caption {
  position: absolute;
  transform: translate(-50%, -50%);
  box-sizing: border-box;
  overflow: hidden;
}
.sample-shape {
  display: grid;
  place-items: center;
}
.sample-shape img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  min-height: 0;
}
@media (max-width: 780px) {
  .defaults-layout {
    grid-template-columns: 1fr;
  }
  .design-sample {
    position: relative;
    grid-row: 1;
    height: 136px;
  }
  .sample-plane {
    scale: 0.6;
  }
}
</style>
