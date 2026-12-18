<script setup lang="ts">
import { computed, ref } from "vue";
import { Picture } from "@element-plus/icons-vue";
import { ElIcon } from "element-plus";
import { pastedTeamImages } from "@/utils/teamCodeClipboard";
import type { LinkedRole } from "@/utils/linkedTeams";

const props = defineProps<{
  disabled: boolean;
  configCount: number;
  battleCount: number;
}>();

const emit = defineEmits<{
  (event: "files", role: LinkedRole, files: File[]): void;
  (event: "code", role: LinkedRole, code: string): void;
}>();

const groups = computed(() => [
  {
    role: "config" as const,
    title: "配置码",
    description: "提供式神配装",
    count: props.configCount,
  },
  {
    role: "battle" as const,
    title: "翻牌码",
    description: "确定出战阵容",
    count: props.battleCount,
  },
]);

const picker = ref<HTMLInputElement | null>(null);
const dragging = ref<LinkedRole | null>(null);
let pickerRole: LinkedRole = "config";

function chooseFiles(event: MouseEvent, role: LinkedRole) {
  if (props.disabled) return;
  (event.currentTarget as HTMLButtonElement).focus();
  pickerRole = role;
  picker.value?.click();
}

function addFiles(role: LinkedRole, files: File[]) {
  if (!props.disabled && files.length) emit("files", role, files);
}

function onFileChange(event: Event) {
  const input = event.currentTarget as HTMLInputElement;
  const files = Array.from(input.files ?? []);
  input.value = "";
  addFiles(pickerRole, files);
}

function onDragOver(event: DragEvent, role: LinkedRole) {
  if (!props.disabled && event.dataTransfer?.types.includes("Files")) {
    dragging.value = role;
    event.dataTransfer.dropEffect = "copy";
  }
}

function onDrop(event: DragEvent, role: LinkedRole) {
  dragging.value = null;
  addFiles(role, Array.from(event.dataTransfer?.files ?? []));
}

function onPaste(event: ClipboardEvent, role: LinkedRole) {
  if (props.disabled || !event.clipboardData) return;
  const code = event.clipboardData.getData("text/plain").trim();
  const isTeamCode = code.startsWith("#TA#") && code.length > 4;
  const files = isTeamCode ? [] : pastedTeamImages(event.clipboardData);
  if (!isTeamCode && !files.length) return;
  event.preventDefault();
  event.stopPropagation();
  if (isTeamCode) emit("code", role, code);
  else addFiles(role, files);
}
</script>

<template>
  <div
    class="dojo-inputs"
    :class="{ populated: configCount + battleCount > 0 }"
    role="group"
    aria-label="攻略图片导入"
  >
    <div class="dojo-input-grid">
      <button
        v-for="group in groups"
        :key="group.role"
        type="button"
        class="dojo-input"
        :class="{ 'is-dragging': !disabled && dragging === group.role }"
        :disabled="disabled"
        @click="chooseFiles($event, group.role)"
        @dragover.prevent="onDragOver($event, group.role)"
        @dragleave="dragging = null"
        @drop.stop.prevent="onDrop($event, group.role)"
        @paste="onPaste($event, group.role)"
      >
        <span class="dojo-input-heading">
          <strong>{{ group.title }}</strong>
          <span class="dojo-input-count" :class="{ 'has-files': group.count }">
            已选 {{ group.count }} 张
          </span>
        </span>
        <span class="dojo-input-description">{{ group.description }}</span>
        <span class="dojo-input-action flow-action">
          <ElIcon aria-hidden="true"><Picture /></ElIcon>
          {{ group.count ? "追加图片" : "选择图片" }}
        </span>
      </button>
    </div>
    <input
      ref="picker"
      type="file"
      accept="image/*"
      multiple
      hidden
      :disabled="disabled"
      @change="onFileChange"
    />
    <p class="dojo-input-hint">支持多选、拖入图片，或聚焦后粘贴截图和原码</p>
  </div>
</template>

<style scoped>
.dojo-input-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.dojo-input {
  display: grid;
  align-content: start;
  gap: 5px;
  padding: 12px;
  min-width: 0;
  border: 1px dashed var(--el-border-color-darker);
  border-radius: var(--el-border-radius-base);
  background: var(--el-bg-color);
  color: var(--el-text-color-primary);
  font: inherit;
  line-height: 1.5;
  text-align: start;
  cursor: pointer;
}

.dojo-input > span {
  pointer-events: none;
}

.dojo-input:not(:disabled):is(:hover, :focus-visible, .is-dragging) {
  border-color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
}

.dojo-input:focus-visible {
  outline: 2px solid var(--el-color-primary);
  outline-offset: 2px;
}

.dojo-input:disabled {
  opacity: 0.65;
  cursor: not-allowed;
}

.dojo-input-heading {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 4px 8px;
}

.dojo-input-heading strong {
  font-size: 15px;
  font-weight: 600;
}

.dojo-input-count {
  padding: 1px 6px;
  border-radius: var(--el-border-radius-base);
  background: var(--el-fill-color-light);
  color: var(--el-text-color-regular);
  font-size: 12px;
  white-space: nowrap;
}

.dojo-input-count.has-files {
  background: var(--el-color-primary-light-8);
  color: var(--el-color-primary-dark-2);
}

.dojo-input-description {
  font-size: 13px;
  color: var(--el-text-color-regular);
}

.dojo-input-action {
  display: flex;
  align-items: center;
  gap: 5px;
  margin-top: 3px;
  font-size: 13px;
  justify-self: start;
  min-height: var(--flow-control, 28px);
  padding-inline: 9px;
  border-radius: var(--flow-radius, 5px);
  white-space: nowrap;
}

.dojo-input-hint {
  margin: 6px 0 0;
  color: var(--el-text-color-regular);
  font-size: 12px;
  line-height: 1.5;
}

.populated .dojo-input-hint {
  display: none;
}
.populated .dojo-input-grid {
  margin-bottom: 8px;
}
@media (min-width: 540px) {
  .populated .dojo-input {
    grid-template-columns: 1fr auto;
    align-items: center;
    column-gap: 12px;
    padding: 9px 12px;
  }
  .populated .dojo-input-heading {
    justify-content: flex-start;
  }
  .populated .dojo-input-action {
    margin: 0;
  }
  .populated .dojo-input-description {
    display: none;
  }
}
</style>
