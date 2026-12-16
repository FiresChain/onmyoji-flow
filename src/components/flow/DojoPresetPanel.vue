<script setup lang="ts">
import { computed, ref, watch } from "vue";
import type { TeamPasteChoices } from "@/components/composables/useTeamPasteChoices";
import type { DojoEntry, DojoProject } from "@/types/dojo";
import type { LinkedResult } from "@/utils/linkedTeams";
import { linkedTeamTheme } from "@/utils/linkedTeamArt";
import { originalIds } from "@/configs/originals";
import { emptyDojo, emptyRegular } from "@/utils/dojoProject";
import { cleanTeamText } from "@/utils/teamCodeProjection";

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
const cover = computed(() => props.project.layout === "cover");
const dojo = computed(() => props.project.layout === "dojo");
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

const copyDraft = ref<{
  title: string;
  note: string;
  battles: Pick<DojoEntry, "id" | "title" | "scene" | "operation" | "speed">[];
}>();
let editingProject: DojoProject | undefined;

function editCopy() {
  if (props.disabled || !dojo.value) return;
  const { title, note, entries } = props.project;
  editingProject = props.project;
  copyDraft.value = {
    title,
    note,
    battles: entries
      .filter((entry) => entry.role === "battle")
      .map(({ id, title, scene, operation, speed }) => ({
        id,
        title,
        scene,
        operation,
        speed,
      })),
  };
}

function closeCopyEditor() {
  copyDraft.value = undefined;
  editingProject = undefined;
}

watch([() => props.project, () => props.disabled], closeCopyEditor);

function saveCopy() {
  const project = props.project;
  const draft = copyDraft.value;
  if (!draft || props.disabled || editingProject !== project) return;

  const patch: Partial<DojoProject> = {};
  if (draft.title !== project.title) patch.title = cleanTeamText(draft.title);
  if (draft.note !== project.note) patch.note = cleanTeamText(draft.note);

  const battles = new Map(draft.battles.map((row) => [row.id, row]));
  const entries = project.entries.map((entry) => {
    const row = battles.get(entry.id);
    if (!row) return entry;

    const edits: Partial<DojoEntry> = {};
    if (row.scene !== entry.scene)
      edits.scene = cleanTeamText(row.scene) || undefined;
    if (row.operation !== entry.operation)
      edits.operation = cleanTeamText(row.operation);
    if (row.speed !== entry.speed)
      edits.speed = cleanTeamText(row.speed) || undefined;
    return Object.keys(edits).length ? { ...entry, ...edits } : entry;
  });
  if (entries.some((entry, i) => entry !== project.entries[i]))
    patch.entries = entries;

  closeCopyEditor();
  if (Object.keys(patch).length) emit("change", patch);
}

function available(key: string) {
  if (basic.value) return false;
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
        <button
          v-if="dojo"
          type="button"
          :disabled="disabled"
          class="edit-copy"
          aria-haspopup="dialog"
          @click="editCopy"
        >
          编辑文案
        </button>
        <button type="button" :disabled="disabled" @click="reset">
          恢复默认
        </button>
      </div>
    </header>
    <div class="prefs-body">
      <section class="preset-group">
        <h3>版式</h3>
        <div v-if="dojo" class="directions" role="group" aria-label="道馆版式">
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
        <div v-if="dojo && !result" class="dojo-summary">
          配置码和翻牌码可分别导入。
        </div>
        <div v-if="result" class="dojo-summary" role="status">
          {{ result.configs.length }} 组配置 ·
          {{ result.battles.length }} 套翻牌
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
        <div
          class="preset-row"
          v-for="[key, label] in switches"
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
      <section class="preset-group" v-if="!simple">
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
    <el-dialog
      v-if="copyDraft"
      :model-value="true"
      class="onmyoji-flow-dialog"
      title="攻略文案"
      width="min(520px, 94vw)"
      align-center
      append-to-body
      :close-on-click-modal="false"
      @update:model-value="closeCopyEditor"
    >
      <div class="copy-fields">
        <label>
          标题
          <input v-model="copyDraft.title" />
        </label>
        <label>
          前言
          <textarea v-model="copyDraft.note" rows="3" />
        </label>
        <fieldset v-for="row in copyDraft.battles" :key="row.id">
          <legend>{{ row.title }}</legend>
          <label>
            场景
            <input v-model="row.scene" />
          </label>
          <label>
            操作
            <textarea
              v-model="row.operation"
              rows="2"
              :placeholder="
                row.operation === undefined ? '使用阵容说明' : undefined
              "
            />
          </label>
          <div class="copy-speed">
            <label>
              配速
              <input v-model="row.speed" placeholder="自动" />
            </label>
            <button
              type="button"
              :disabled="!row.speed"
              @click="row.speed = undefined"
            >
              恢复自动
            </button>
          </div>
        </fieldset>
      </div>
      <template #footer>
        <div class="copy-actions">
          <el-button size="small" @click="closeCopyEditor">取消</el-button>
          <el-button
            size="small"
            type="primary"
            :disabled="disabled"
            @click="saveCopy"
          >
            保存
          </el-button>
        </div>
      </template>
    </el-dialog>
  </section>
</template>
<style scoped>
.dojo-prefs,
.copy-fields {
  color: var(--el-text-color-primary);
  font-size: var(--flow-text, 13px);
}

.dojo-prefs {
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
.prefs-title button,
.copy-speed button {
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
.prefs-title button:disabled,
.copy-speed button:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.prefs-body button:focus-visible,
.prefs-title button:focus-visible,
.copy-speed button:focus-visible,
select:focus-visible,
.copy-fields input:focus-visible,
.copy-fields textarea:focus-visible {
  outline: 2px solid var(--el-color-primary);
  outline-offset: -2px;
}

.prefs-actions button,
.copy-speed button {
  min-height: var(--flow-control, 28px);
  padding-inline: 4px;
  color: var(--el-text-color-regular);
  white-space: nowrap;
}

.prefs-actions button:hover:enabled,
.copy-speed button:hover:enabled {
  background: var(--el-fill-color-light);
}

.prefs-actions .edit-copy {
  color: var(--el-color-primary);
}

.prefs-actions .edit-copy:hover:enabled {
  background: var(--el-color-primary-light-9);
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

.preset-row select,
.copy-fields input,
.copy-fields textarea {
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

.preset-row select {
  width: min(120px, 56%);
}

.preset-row select:disabled {
  background: var(--el-disabled-bg-color);
  color: var(--el-disabled-text-color);
  cursor: not-allowed;
}

.copy-fields,
.copy-fields fieldset,
.copy-fields label {
  display: grid;
  gap: 4px;
}

.copy-fields {
  gap: 12px;
  max-height: min(60dvh, 560px);
  overflow-y: auto;
  padding: 0 4px 4px;
  overscroll-behavior: contain;
}

.copy-fields fieldset {
  min-width: 0;
  gap: 8px;
  margin: 0;
  padding: 8px 0 0;
  border: 0;
  border-top: 1px solid var(--el-border-color-lighter);
}

.copy-fields legend {
  padding: 0 8px 0 0;
  font-weight: 600;
  overflow-wrap: anywhere;
}

.copy-fields textarea {
  resize: vertical;
}

.copy-speed {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: end;
  gap: 8px;
}

.copy-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.copy-actions :deep(.el-button) {
  min-height: var(--flow-control, 28px);
  margin: 0;
  font-size: var(--flow-text, 13px);
}

@media (max-width: 480px) {
  .copy-fields input,
  .copy-fields textarea {
    font-size: 16px;
  }
}
</style>
