<script setup lang="ts">
import { computed, ref, reactive, type Ref } from "vue";
import { EditPen, SetUp, Picture } from "@element-plus/icons-vue";
import { useSafeI18n } from "@/ts/useSafeI18n";
import {
  readNodeCreateSizeConfig,
  cloneNodeCreateSizeConfig,
  DEFAULT_NODE_CREATE_SIZE_CONFIG,
  type NodeCreateSizeConfig,
} from "@/utils/nodeCreateSizeConfig";
import previewArt from "@/configs/originals/art/moon.webp?inline";
import NodeDefaults from "./NodeDefaults.vue";
type Locale = "zh" | "ja" | "en";
type Watermark = {
  text: string;
  fontSize: number;
  color: string;
  rows: number;
  cols: number;
  angle: number;
};
const props = defineProps<{
  language: Locale;
  languages: { value: Locale; label: string }[];
  controls: readonly { key: string; value: Ref<boolean> }[];
  watermark: Watermark;
}>();
const emit = defineEmits<{
  close: [];
  save: [
    value: {
      controls: boolean[];
      language: Locale;
      watermark: Watermark;
      sizes?: NodeCreateSizeConfig;
    },
  ];
  apply: [config: NodeCreateSizeConfig];
}>();
const { t } = useSafeI18n();
const sections = [
  { id: "canvas", icon: SetUp },
  { id: "defaults", icon: Picture },
  { id: "watermark", icon: EditPen },
] as const;
const section = ref<(typeof sections)[number]["id"]>("canvas");
const controls = ref(props.controls.map((c) => c.value.value));
const language = ref(props.language);
const mark = reactive({ ...props.watermark });
const original = readNodeCreateSizeConfig();
const sizes = ref(cloneNodeCreateSizeConfig(original));
const numbers = [
  { key: "fontSize", min: 10, max: 100 },
  { key: "angle", min: -90, max: 90 },
  { key: "rows", min: 1, max: 10 },
  { key: "cols", min: 1, max: 10 },
] as const;
const sample = computed(() => {
  const rows = mark.rows || 1,
    cols = mark.cols || 1;
  return Array.from({ length: rows * cols }, (_, i) => ({
    x: (1080 * ((i % cols) + 0.5)) / cols,
    y: (440 * (Math.floor(i / cols) + 0.5)) / rows,
  }));
});
function save() {
  const watermark = { ...mark, color: mark.color || props.watermark.color };
  for (const { key } of numbers)
    if (!Number.isFinite(mark[key])) watermark[key] = props.watermark[key];
  emit("save", {
    controls: controls.value,
    language: language.value,
    watermark,
    sizes:
      JSON.stringify(sizes.value) === JSON.stringify(original)
        ? undefined
        : sizes.value,
  });
}
</script>
<template>
  <el-dialog
    :model-value="true"
    class="onmyoji-flow-dialog flow-preferences"
    width="820px"
    :title="t('toolbar.menu.settings')"
    align-center
    :close-on-click-modal="false"
    @close="emit('close')"
  >
    <div class="settings-layout">
      <nav :aria-label="t('toolbar.menu.settings')">
        <button
          type="button"
          v-for="s in sections"
          :key="s.id"
          :aria-pressed="section === s.id"
          @click="section = s.id"
        >
          <component :is="s.icon" />{{ t("settings." + s.id) }}
        </button>
        <span class="nav-divider"></span>
        <slot name="managers" />
      </nav>
      <section class="settings-page" :key="section">
        <h3>{{ t("settings." + section) }}</h3>
        <template v-if="section === 'canvas'">
          <div class="setting-row">
            <label for="settings-language">{{ t("settings.language") }}</label>
            <el-select
              id="settings-language"
              v-model="language"
              popper-class="onmyoji-flow-popper"
              style="width: 148px"
            >
              <el-option
                v-for="item in languages"
                :key="item.value"
                v-bind="item"
              />
            </el-select>
          </div>
          <div
            v-for="(control, i) in props.controls"
            :key="control.key"
            class="setting-row"
          >
            <label :for="'pref-' + control.key"
              >{{ t("flowEditor.controls." + control.key)
              }}<small>{{
                t("settings." + control.key + "Help")
              }}</small></label
            >
            <el-switch
              v-model="controls[i]"
              :id="'pref-' + control.key"
              :aria-label="t('flowEditor.controls.' + control.key)"
            />
          </div>
        </template>
        <template v-else-if="section === 'defaults'">
          <NodeDefaults v-model="sizes" :locale="language" />
        </template>
        <template v-else>
          <div
            class="mark-preview"
            :style="{ backgroundImage: 'url(' + previewArt + ')' }"
            :aria-label="t('settings.watermark')"
          >
            <svg viewBox="0 0 1080 440" aria-hidden="true">
              <text
                v-for="({ x, y }, i) in sample"
                :key="i"
                :transform="
                  'translate(' +
                  x +
                  ' ' +
                  y +
                  ') rotate(' +
                  (mark.angle || 0) +
                  ')'
                "
                text-anchor="middle"
                dominant-baseline="middle"
                :font-size="mark.fontSize"
                font-family="sans-serif"
                :fill="mark.color"
              >
                {{ mark.text }}
              </text>
            </svg>
            <span v-if="!mark.text">{{ t("settings.noWatermark") }}</span>
          </div>
          <div class="mark-grid">
            <label class="mark-word"
              >{{ t("watermark.text")
              }}<el-input
                clearable
                v-model="mark.text"
                :placeholder="t('settings.markHint')"
            /></label>
            <label class="mark-color"
              >{{ t("watermark.color")
              }}<el-color-picker
                v-model="mark.color"
                show-alpha
                popper-class="onmyoji-flow-popper"
            /></label>
            <label v-for="item in numbers" :key="item.key"
              >{{ t("watermark." + item.key) }}
              <el-input-number
                v-model="mark[item.key]"
                :min="item.min"
                :max="item.max"
                :precision="0"
                controls-position="right"
                :aria-label="t('watermark.' + item.key)"
              />
            </label>
          </div>
        </template>
      </section>
    </div>
    <template #footer>
      <div class="settings-footer">
        <template v-if="section === 'defaults'">
          <el-button
            text
            @click="
              sizes = cloneNodeCreateSizeConfig(DEFAULT_NODE_CREATE_SIZE_CONFIG)
            "
            >{{ t("nodeSize.reset") }}</el-button
          >
          <el-button
            :disabled="!sizes.assetThemeEnabled"
            @click="emit('apply', sizes)"
            >{{ t("nodeSize.applyCurrent") }}</el-button
          >
        </template>
        <span class="filler"></span>
        <el-button @click="emit('close')">{{ t("common.cancel") }}</el-button>
        <el-button type="primary" @click="save">{{
          t("common.save")
        }}</el-button>
      </div>
    </template>
  </el-dialog>
</template>
<style scoped>
:global(.flow-preferences.el-dialog) {
  padding: 0;
  overflow: hidden;
  max-width: calc(100vw - 24px);
}
:global(.flow-preferences .el-dialog__header) {
  margin: 0;
  padding: 16px 20px;
  border-bottom: 1px solid var(--el-border-color);
}
:global(.flow-preferences .el-dialog__footer) {
  padding: 12px 18px;
  border-top: 1px solid var(--el-border-color);
}
.settings-layout {
  display: grid;
  grid-template-columns: 182px minmax(0, 1fr);
  height: min(492px, calc(90dvh - 128px));
  color: var(--el-text-color-primary);
  font-size: var(--flow-text);
}
nav {
  display: flex;
  flex-direction: column;
  gap: 4px;
  overflow: auto;
  padding: 12px 10px;
  border-right: 1px solid var(--el-border-color);
  background: var(--el-bg-color-page);
}
nav :deep(button) {
  border: 0;
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 0 12px;
  border-radius: var(--flow-radius);
  height: 36px;
  flex: none;
  cursor: pointer;
  background: transparent;
  color: var(--el-text-color-regular);
  font: inherit;
  white-space: nowrap;
}
nav :deep(svg) {
  width: 16px;
  height: 16px;
  flex: none;
}
nav :deep(button svg + svg) {
  width: 12px;
  height: 12px;
  margin-left: auto;
  color: var(--el-text-color-secondary);
}
nav :deep(button:hover) {
  background: var(--el-fill-color);
}
nav button[aria-pressed="true"] {
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
  font-weight: 600;
}
.nav-divider {
  border-top: 1px solid var(--el-border-color);
  margin: 8px;
}
.settings-page {
  padding: 20px 24px;
  min-height: 0;
  overflow: auto;
  overscroll-behavior: contain;
}
h3 {
  font-size: var(--flow-heading);
  line-height: 22px;
  margin: 0 0 12px;
  font-weight: 600;
}
.setting-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 18px 0;
  border-bottom: 1px solid var(--el-border-color-lighter);
}
.setting-row label {
  font-weight: 500;
  cursor: pointer;
}
.setting-row small {
  display: block;
  color: var(--el-text-color-secondary);
  font-size: var(--flow-small);
  font-weight: 400;
  margin-top: 4px;
  line-height: 1.6;
}
.settings-footer {
  display: flex;
  gap: 8px;
  align-items: center;
  flex-wrap: wrap;
  justify-content: flex-end;
}
.filler {
  flex: 1;
}
.settings-footer .el-button {
  margin: 0;
}
.mark-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 14px 12px;
  align-items: end;
}
.mark-grid label {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.mark-grid :deep(.el-input-number) {
  width: 100%;
}
.mark-word {
  grid-column: span 3;
}
.mark-color {
  align-items: flex-start;
}
.mark-preview {
  position: relative;
  display: grid;
  place-items: center;
  margin-bottom: 14px;
  background: #172c44 center/cover no-repeat;
  height: 236px;
  overflow: hidden;
  border-radius: 6px;
  border: 1px solid var(--el-border-color);
}
.mark-preview svg {
  width: 100%;
  height: 100%;
  position: absolute;
}
.mark-preview span {
  color: white;
  background: #101d31bf;
  padding: 4px 10px;
  border-radius: 5px;
  font-size: 13px;
}
@media (max-width: 720px) {
  .settings-layout {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto minmax(0, 1fr);
    height: calc(90dvh - 148px);
  }
  nav {
    flex-direction: row;
    gap: 2px;
    padding: 6px;
    border-right: none;
    border-bottom: 1px solid var(--el-border-color);
  }
  nav :deep(button) {
    padding: 0 9px;
    gap: 5px;
  }
  .nav-divider {
    margin: 4px;
    border-left: 1px solid var(--el-border-color);
  }
  .settings-page {
    padding: 14px;
  }
  .settings-footer {
    gap: 5px;
  }
  .settings-footer .el-button {
    padding-inline: 8px;
  }
  .mark-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .mark-word {
    grid-column: span 2;
  }
  .mark-color {
    grid-column: span 2;
    flex-direction: row !important;
    align-items: center;
  }
  .mark-preview {
    height: 155px;
  }
}
</style>
