<script setup lang="ts">
import { computed } from "vue";
import type { TeamPasteChoices } from "@/components/composables/useTeamPasteChoices";
import type { DojoProject } from "@/types/dojo";
import type { LinkedResult } from "@/utils/linkedTeams";
import { linkedTeamTheme } from "@/utils/linkedTeamArt";
import { originalIds } from "@/configs/originals";
import { configBlocks, withGuideOrder } from "@/utils/guideOrder";
import { emptyDojo, emptyRegular } from "@/utils/dojoProject";
import { normalizeGuideRules } from "@/utils/guideRules";

const props = defineProps<{
  project: DojoProject;
  result?: LinkedResult;
  disabled: boolean;
  hasLegacyCards?: boolean;
  pasteChoices?: TeamPasteChoices;
}>();
const emit = defineEmits<{
  change: [patch: Partial<DojoProject>];
}>();
const labels = {
  "builtin-moon": "月下神社",
  "builtin-sakura": "花见春笺",
  "builtin-ink": "云岫墨卷",
  "builtin-palace": "朱阙华灯",
  "builtin-white": "疾风速查",
  "builtin-pulse": "星轨阵列",
};
const designs = originalIds.map((id) => ({
  id,
  label: labels[id],
  art: linkedTeamTheme(id).art,
}));
const configGroupCount = computed(
  () => configBlocks(withGuideOrder(props.project)).length,
);
const editedCount = computed(
  () => props.project.entries.filter((e) => e.edited).length,
);
const cover = computed(() => props.project.layout === "cover");
const dojo = computed(() => props.project.layout === "dojo");
const importedEntries = computed(() =>
  props.project.entries.filter(
    (e) => !e.edited || e.fingerprint || e.qrModules,
  ),
);
const hasImportedBattle = computed(() =>
  importedEntries.value.some((e) => e.role === "battle"),
);
const hasBattleEntries = computed(() =>
  props.project.entries.some((e) => e.role === "battle"),
);
const custom = computed(
  () => props.project.layout === "portrait" && props.project.customTemplate,
);
const basic = computed(
  () =>
    props.project.layout === "portrait" &&
    !props.project.theme &&
    !custom.value,
);
const simple = computed(() => cover.value || !!custom.value || basic.value);
const directions = [
  ["portrait", "竖版"],
  ["cover", "横版"],
] as const;
const dojoLayouts = [
  ["long", "长图"],
  ["pages", "分页"],
] as const;

function available(key: string) {
  if (
    basic.value ||
    (key === "showQr" &&
      editedCount.value &&
      editedCount.value === props.project.entries.length)
  )
    return false;
  if (custom.value)
    return (
      key === "showQr" &&
      custom.value.graph.nodes.some(
        (n) => n.properties.templateBinding?.kind === "teamQr",
      )
    );
  return key === "showNames" || !cover.value;
}
const switches = [
  ["showNames", "显示式神名称"],
  ["showSpeed", "显示配速链"],
  ["showQr", "显示阵容码"],
] as const;
const visibleSwitches = computed(() =>
  switches.filter(
    ([key]) =>
      !dojo.value ||
      key === "showNames" ||
      (key === "showSpeed" && hasBattleEntries.value) ||
      (key === "showQr" && importedEntries.value.length),
  ),
);
function updateCodeDescription(visible: boolean) {
  const presentation = props.project.presentation;
  const hidden = (presentation.rules?.hidden ?? []).filter(
    (field) => field !== "note",
  );
  emit("change", {
    presentation: {
      ...presentation,
      rules: normalizeGuideRules({
        ...presentation.rules,
        hidden: visible ? hidden : [...hidden, "note"],
      }),
    },
  });
}

function reset() {
  const {
    theme,
    customTemplate,
    presentation,
    showNames,
    showSpeed,
    showQr,
    layout,
    dojoLayout,
  } = dojo.value ? emptyDojo() : emptyRegular();
  emit("change", {
    theme,
    customTemplate,
    presentation,
    showNames,
    showSpeed,
    showQr,
    layout,
    ...(dojoLayout ? { dojoLayout } : {}),
  });
}
function update(
  key: "mode" | "names" | "suits" | "crit" | "bounds",
  event: Event,
) {
  const value = (event.target as HTMLSelectElement).value;
  const presentation = { ...props.project.presentation };
  if (key === "crit" || key === "bounds")
    presentation.rules = { ...presentation.rules, [key]: value };
  else Object.assign(presentation, { [key]: value });
  emit("change", { presentation });
}
</script>
<template>
  <section class="dojo-prefs" aria-label="出图预设">
    <header class="prefs-title">
      <h2>出图预设</h2>
      <div class="prefs-actions">
        <button type="button" :disabled="disabled" @click="reset">
          恢复默认
        </button>
      </div>
    </header>
    <div class="prefs-body">
      <section class="preset-group">
        <h3>版式</h3>
        <div v-if="dojo" class="directions" role="group" aria-label="PVP 版式">
          <button
            v-for="[dojoLayout, label] in dojoLayouts"
            :key="dojoLayout"
            type="button"
            :disabled="disabled"
            :aria-pressed="(project.dojoLayout ?? 'pages') === dojoLayout"
            @click="emit('change', { dojoLayout })"
          >
            {{ label }}
          </button>
        </div>
        <div v-else class="directions" role="group" aria-label="画布方向">
          <button
            type="button"
            v-for="[layout, label] in directions"
            :key="layout"
            :disabled="disabled"
            :aria-pressed="project.layout === layout"
            @click="emit('change', { layout })"
          >
            {{ label }}
          </button>
        </div>
        <div v-if="custom || basic" class="dojo-summary">
          {{ custom ? custom.name : "不使用模板" }}
        </div>
        <div v-if="hasLegacyCards" class="dojo-summary preset-notice">
          旧卡片没有来源数据，预设只调整新导入的阵容。
        </div>
        <div v-if="result" class="dojo-summary" role="status">
          {{ configGroupCount }} 组御魂配置 · {{ result.battles.length }} 套翻牌
          <span v-if="result.skills?.length">
            · {{ result.skills.length }} 项阴阳师技能</span
          >
          <span v-if="result.total">
            · 匹配 {{ result.matched }}/{{ result.total }}</span
          >
          <details v-if="result.warnings.length">
            <summary>{{ result.warnings.length }} 项待核对</summary>
            <p v-for="(message, i) in result.warnings" :key="i">
              {{ message }}
            </p>
          </details>
        </div>
      </section>
      <section class="preset-group">
        <h3>主题风格</h3>
        <div class="themes" role="group" aria-label="主题风格">
          <button
            v-for="d in designs"
            :key="d.id"
            type="button"
            :aria-label="d.label"
            :aria-pressed="!custom && project.theme === d.id"
            :disabled="disabled"
            @click="emit('change', { theme: d.id, customTemplate: undefined })"
          >
            <span
              class="thumb"
              :style="{ backgroundImage: 'url(' + d.art + ')' }"
              aria-hidden="true"
            ></span>
            <span class="theme-label">{{ d.label }}</span>
          </button>
        </div>
      </section>
      <section class="preset-group">
        <h3>显示内容</h3>
        <div v-if="editedCount" class="dojo-summary">
          {{ editedCount }} 份手动创建或已修改的阵容不显示二维码。
        </div>
        <div
          class="preset-row"
          v-for="[key, label] in visibleSwitches"
          :key="key"
          :title="
            key === 'showQr'
              ? '开启时二维码图片会随画布保存。隐藏后重开需重新导入原图才能恢复。'
              : undefined
          "
        >
          <span>{{ label }}</span>
          <el-switch
            :aria-label="label"
            :disabled="disabled || !available(key)"
            :model-value="available(key) && project[key]"
            @change="emit('change', { [key]: $event })"
            size="small"
          />
        </div>
        <div v-if="dojo && hasImportedBattle" class="preset-row">
          <span>显示码内说明</span>
          <el-switch
            aria-label="显示码内说明"
            :disabled="disabled"
            :model-value="!project.presentation.rules?.hidden?.includes('note')"
            @change="updateCodeDescription($event === true)"
            size="small"
          />
        </div>
        <label class="preset-row"
          >名称写法
          <select
            :value="project.presentation.names || 'full'"
            :disabled="
              disabled || !project.showNames || !available('showNames')
            "
            @change="update('names', $event)"
          >
            <option value="full">全名</option>
            <option value="short">简称</option>
          </select>
        </label>
        <label
          class="preset-row"
          v-if="project.layout === 'portrait' && !simple"
          >御魂套装
          <select
            :value="
              project.theme === 'builtin-white'
                ? 'text'
                : (project.presentation.suits ?? 'both')
            "
            :disabled="disabled || project.theme === 'builtin-white'"
            @change="update('suits', $event)"
          >
            <option value="both">图文</option>
            <option value="icons">图标</option>
            <option value="text">文字</option>
          </select>
        </label>
      </section>
      <section
        class="preset-group"
        v-if="!simple && (!dojo || project.entries.length)"
      >
        <h3>攻略表达</h3>
        <label class="preset-row"
          >表达方式
          <select
            :value="project.presentation.mode || 'suggested'"
            :disabled="disabled"
            @change="update('mode', $event)"
          >
            <option value="suggested">攻略建议</option>
            <option value="exact">按码简写</option>
            <option value="original">原始明细</option>
          </select>
        </label>
        <template v-if="project.presentation.mode !== 'original'">
          <label class="preset-row"
            >属性区间
            <select
              :value="project.presentation.rules?.bounds || 'compact'"
              :disabled="disabled"
              @change="update('bounds', $event)"
            >
              <option value="compact">省略默认端点</option>
              <option value="full">完整区间</option>
            </select>
          </label>
          <label
            class="preset-row"
            v-if="
              project.presentation.mode === 'suggested' &&
              project.presentation.rules?.bounds !== 'full'
            "
            >暴击写法
            <select
              :value="project.presentation.rules?.crit || 'short'"
              :disabled="disabled"
              @change="update('crit', $event)"
            >
              <option value="short">满暴 / 80暴</option>
              <option value="numeric">保留数值</option>
            </select>
          </label>
        </template>
      </section>
      <section v-if="pasteChoices" class="preset-group">
        <h3>粘贴偏好</h3>
        <label class="preset-row"
          >识别到阵容码
          <select v-model="pasteChoices.settings.mode" :disabled="disabled">
            <option value="auto">自动转换</option>
            <option value="ask">每次询问</option>
            <option value="image">仅粘贴图片</option>
          </select>
        </label>
        <label class="preset-row"
          >当前画布重复
          <select v-model="pasteChoices.settings.repeat" :disabled="disabled">
            <option value="ask">每次询问</option>
            <option value="convert">再次生成阵容</option>
            <option value="image">仅粘贴图片</option>
          </select>
        </label>
      </section>
    </div>
  </section>
</template>
<style scoped>
.dojo-prefs {
  color: var(--el-text-color-primary);
  font-size: var(--flow-text, 13px);
  background: var(--el-bg-color);
}

.prefs-title {
  box-sizing: border-box;
  position: sticky;
  z-index: 2;
  top: 0;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0 4px;
  min-height: var(--flow-panel-head, 40px);
  padding-inline: 12px;
  border-bottom: 1px solid var(--el-border-color-lighter);
  background: var(--el-bg-color);
}

.prefs-title h2 {
  margin: 0;
  font-size: var(--flow-heading, 14px);
  font-weight: 600;
}

.prefs-actions {
  display: flex;
  gap: 4px;
}

.prefs-body {
  padding: 8px 12px 12px;
}

.preset-group + .preset-group {
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid var(--el-border-color-lighter);
}

.preset-group h3 {
  margin: 0 0 8px;
  font-size: inherit;
  font-weight: 600;
}

.prefs-body button,
.prefs-title button {
  box-sizing: border-box;
  padding: 0;
  border: 1px solid transparent;
  border-radius: var(--flow-radius, 5px);
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;
}

.prefs-body button:disabled,
.prefs-title button:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.prefs-body button:focus-visible,
.prefs-title button:focus-visible,
select:focus-visible {
  outline: 2px solid var(--el-color-primary);
  outline-offset: -2px;
}

.prefs-actions button {
  min-height: var(--flow-control, 28px);
  padding-inline: 4px;
  color: var(--el-text-color-regular);
  white-space: nowrap;
}

.prefs-actions button:hover:enabled {
  background: var(--el-fill-color-light);
}

.directions {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 4px;
}

.directions button {
  min-height: var(--flow-control, 28px);
  padding: 4px 8px;
  border-color: var(--el-border-color);
  color: var(--el-text-color-regular);
}

.directions button:where(:hover:enabled) {
  background: var(--el-fill-color-light);
}

.directions button[aria-pressed="true"] {
  border-color: var(--el-color-primary-light-5);
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
  font-weight: 600;
}

.dojo-summary {
  margin-top: 8px;
  color: var(--el-text-color-secondary);
  font-size: var(--flow-small, 12px);
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.preset-notice {
  padding-inline-start: 8px;
  border-inline-start: 2px solid var(--el-color-warning);
}

summary {
  color: var(--el-color-warning-dark-2);
  cursor: pointer;
}

details p {
  margin: 4px 0 0;
}

.themes {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 4px;
}

.themes button {
  min-width: 0;
  padding: 4px;
  font-size: var(--flow-small, 12px);
}

.themes button:where(:hover:enabled) {
  background: var(--el-fill-color-light);
}

.themes button[aria-pressed="true"] {
  border-color: var(--el-color-primary-light-5);
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
  font-weight: 600;
}

.thumb {
  display: block;
  aspect-ratio: 2;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: var(--flow-radius, 5px);
  background-color: var(--el-fill-color-light);
  background-size: cover;
  background-position: 80% center;
}

.theme-label {
  display: block;
  margin-top: 4px;
  overflow-wrap: anywhere;
}

.preset-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: var(--flow-control, 28px);
}

.preset-row + .preset-row {
  margin-top: 4px;
}

.preset-row select {
  width: min(120px, 56%);
  box-sizing: border-box;
  min-height: var(--flow-control, 28px);
  min-width: 0;
  padding: 4px 8px;
  border: 1px solid var(--el-border-color);
  border-radius: var(--flow-radius, 5px);
  background: var(--el-bg-color);
  color: var(--el-text-color-primary);
  font: inherit;
}

.preset-row select:disabled {
  background: var(--el-disabled-bg-color);
  color: var(--el-disabled-text-color);
  cursor: not-allowed;
}
</style>
