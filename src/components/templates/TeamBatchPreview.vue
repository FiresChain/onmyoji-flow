<template>
  <section
    class="team-batch-preview"
    :aria-label="t('importDialog.batchPreview')"
  >
    <header class="batch-header">
      <h3>
        {{
          linked
            ? "道馆排版预览"
            : cover
              ? "封面标题"
              : t("importDialog.batchPreview")
        }}
      </h3>
      <span aria-live="polite">
        {{ t("importDialog.batchReady") }} {{ readyCount }}/{{ rows.length }}
        <template v-if="failedCount">
          · {{ t("importDialog.batchFailed") }} {{ failedCount }}
        </template>
      </span>
    </header>
    <input
      ref="replacementInput"
      type="file"
      accept="image/*"
      hidden
      @change="replaceFile"
    />
    <div :class="{ 'linked-columns': linked }">
      <div class="batch-list">
        <div v-if="linked" class="linked-controls">
          <el-select v-model="theme" aria-label="组合风格" :disabled="applying">
            <el-option
              v-for="item in themes"
              :key="item.id"
              :label="item.name"
              :value="item.id"
            />
          </el-select>
          <el-input
            v-model="title"
            :disabled="applying"
            aria-label="总标题"
            maxlength="50"
            placeholder="总标题（选填）"
            clearable
          />
          <el-input
            v-model="note"
            type="textarea"
            :autosize="{ minRows: 1, maxRows: 3 }"
            :disabled="applying"
            aria-label="注意事项"
            @focus="page = 0"
            maxlength="500"
            placeholder="首图注意事项（选填）"
          />
          <div class="linked-style">
            <el-radio-group
              v-model="mode"
              size="small"
              aria-label="配装显示"
              :disabled="applying"
            >
              <el-radio-button value="suggested">攻略建议</el-radio-button>
              <el-radio-button value="exact">按码简写</el-radio-button>
              <el-radio-button value="original">原始明细</el-radio-button>
            </el-radio-group>
            <el-checkbox v-model="shortNames" size="small" :disabled="applying"
              >式神简称</el-checkbox
            >
          </div>
        </div>
        <ol class="batch-rows">
          <li
            v-for="(row, index) in rows"
            :key="row.id"
            class="batch-row"
            @focusin="linked && row.status === 'ready' && showRow(row)"
            @click="linked && row.status === 'ready' && showRow(row)"
          >
            <span class="batch-index">{{ index + 1 }}</span>
            <div class="batch-row-content">
              <span
                v-if="!linked || row.status !== 'ready'"
                class="batch-filename"
                :title="row.filename"
                >{{ row.filename }}</span
              >
              <template v-if="row.status === 'ready'">
                <div class="row-heading">
                  <select
                    v-if="linked"
                    class="role-select"
                    :class="{ config: role(row) === 'config' }"
                    :value="role(row)"
                    :disabled="applying"
                    :aria-label="'用途 · ' + row.filename"
                    @change="changeRole(row, $event)"
                  >
                    <option value="config">配置码</option>
                    <option value="battle">翻牌码</option>
                  </select>
                  <el-input
                    size="small"
                    :aria-label="t('importDialog.batchTitle')"
                    :placeholder="defaultTitle(row)"
                    :model-value="row.title ?? defaultTitle(row)"
                    :disabled="applying"
                    @update:model-value="emit('title', row.id, $event)"
                  />
                </div>
                <div v-if="row.preview?.members.length" class="batch-members">
                  <span
                    v-for="(member, memberIndex) in row.preview?.members"
                    :key="memberIndex"
                  >
                    <img
                      v-if="member.avatar"
                      :src="member.avatar"
                      :alt="member.name"
                      :title="member.name"
                    />
                    <span v-else class="batch-member-name">{{
                      member.name
                    }}</span>
                  </span>
                </div>
                <details
                  v-if="linked && role(row) === 'battle'"
                  class="battle-notes"
                  @toggle="onToggle(row, $event)"
                >
                  <summary>配速、场景与操作</summary>
                  <el-input
                    size="small"
                    :disabled="applying"
                    maxlength="220"
                    :model-value="edits.get(row.id)?.speed"
                    placeholder="配速（留空自动整理）"
                    aria-label="配速"
                    @update:model-value="change(row, { speed: $event })"
                  />
                  <el-input
                    size="small"
                    :disabled="applying"
                    maxlength="280"
                    :model-value="edits.get(row.id)?.scene"
                    placeholder="适用场景"
                    aria-label="适用场景"
                    @update:model-value="change(row, { scene: $event })"
                  />
                  <el-input
                    size="small"
                    type="textarea"
                    :autosize="{ minRows: 2, maxRows: 4 }"
                    :disabled="applying"
                    maxlength="500"
                    :model-value="edits.get(row.id)?.operation"
                    placeholder="操作说明（选填）"
                    aria-label="操作说明"
                    @update:model-value="change(row, { operation: $event })"
                  />
                </details>
              </template>
              <span v-else-if="row.status === 'pending'" role="status">{{
                row.retryAt
                  ? "请求较多，稍后自动重试"
                  : t("importDialog.batchReading")
              }}</span>
              <template v-else>
                <span class="batch-error">{{
                  row.error || t("importDialog.batchFailed")
                }}</span>
                <div class="batch-recovery">
                  <el-button
                    size="small"
                    :disabled="applying"
                    @click="emit('retry', row.id)"
                    >{{ t("importDialog.batchRetry") }}</el-button
                  >
                  <el-button
                    size="small"
                    :disabled="applying"
                    @click="chooseReplacement(row.id)"
                    >{{ t("importDialog.batchReplace") }}</el-button
                  >
                </div>
              </template>
            </div>
            <div class="batch-row-actions">
              <el-button
                size="small"
                :disabled="applying || index === 0"
                :aria-label="t('importDialog.batchUp')"
                :title="t('importDialog.batchUp')"
                @click="emit('move', row.id, -1)"
                >↑</el-button
              >
              <el-button
                size="small"
                :disabled="applying || index === rows.length - 1"
                :aria-label="t('importDialog.batchDown')"
                :title="t('importDialog.batchDown')"
                @click="emit('move', row.id, 1)"
                >↓</el-button
              >
              <el-button
                size="small"
                :disabled="applying"
                @click="emit('remove', row.id)"
                >{{ t("importDialog.batchRemove") }}</el-button
              >
            </div>
          </li>
        </ol>
      </div>
      <section v-if="linked" class="linked-preview" aria-label="关联出图预览">
        <p v-if="pending" class="linked-empty" role="status">
          正在识别阵容码，完成后自动匹配配装
        </p>
        <el-alert
          v-else-if="projection?.error"
          type="error"
          :title="projection.error"
          :closable="false"
        />
        <template v-else-if="result">
          <div class="linked-summary">{{ summary }}</div>
          <details v-if="result.warnings.length" class="linked-warnings">
            <summary>
              {{ result.warnings.length }} 项需核对，无法确定的配装会留空
            </summary>
            <p v-for="(warning, i) in result.warnings" :key="i">
              {{ warning }}
            </p>
          </details>
          <template v-if="pages[page]">
            <div class="page-controls">
              <el-button
                size="small"
                :disabled="page === 0"
                aria-label="上一页"
                @click="page--"
                >←</el-button
              >
              <span>{{ page + 1 }} / {{ pages.length }}　{{ pageName }}</span>
              <el-button
                size="small"
                :disabled="page + 1 >= pages.length"
                aria-label="下一页"
                @click="page++"
                >→</el-button
              >
            </div>
            <TeamTemplatePreview :graph="pages[page]" />
            <p class="linked-hint">
              导入后可在画布上编辑。在「文件 → 导出图片」下载长图或分图。
            </p>
          </template>
          <p v-else>没有可用的配装，请核对图片用途。</p>
        </template>
        <p v-else class="linked-empty">请重试或替换未识别的图片</p>
      </section>
    </div>
    <div class="batch-footer">
      <el-checkbox
        v-if="failedCount > 0"
        :model-value="skipFailures"
        :disabled="pending || applying"
        @update:model-value="emit('update:skipFailures', $event === true)"
      >
        {{ countLabel("importDialog.batchSkip", failedCount) }}
      </el-checkbox>
      <el-button
        class="batch-cancel"
        :disabled="applying"
        @click="emit('cancel')"
        >{{ t("common.cancel") }}</el-button
      >
      <el-button
        type="primary"
        :disabled="!canConfirm || (linked && !pages.length)"
        :loading="applying"
        @click="confirm"
        >{{
          linked
            ? linkedAction
            : cover
              ? "生成 " + readyCount + " 张封面"
              : countLabel("importDialog.batchConfirm", readyCount)
        }}</el-button
      >
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import type { LinkedRole } from "@/utils/linkedTeams";
import type { GraphDocument } from "@/ts/schema";
import { useLinkedBatch } from "@/components/composables/useLinkedBatch";
import TeamTemplatePreview from "./TeamTemplatePreview.vue";
import type { TeamBatchRow } from "@/components/composables/useTeamBatchImport";
import { useSafeI18n } from "@/ts/useSafeI18n";

const props = defineProps<{
  linked?: boolean;
  cover?: boolean;
  themes?: { id: string; name: string }[];
  rows: TeamBatchRow[];
  defaultTitle: (row: TeamBatchRow) => string;
  readyCount: number;
  failedCount: number;
  pending: boolean;
  applying: boolean;
  canConfirm: boolean;
  skipFailures: boolean;
}>();
const emit = defineEmits<{
  title: [id: number, value: string];
  role: [id: number, role: LinkedRole];
  retry: [id: number, file?: File];
  remove: [id: number];
  move: [id: number, offset: -1 | 1];
  confirm: [];
  linkedConfirm: [pages: GraphDocument[], title: string];
  cancel: [];
  "update:skipFailures": [value: boolean];
}>();
const { t } = useSafeI18n();
const {
  title,
  note,
  theme,
  mode,
  shortNames,
  edits,
  role,
  change,
  showRow,
  page,
  projection,
  pages,
  result,
  summary,
} = useLinkedBatch(props);
const linkedAction = computed(() => {
  if (!pages.value.length || !result.value) return "导入画布";
  if (!result.value.battles.length)
    return "仅导入配置表 · " + pages.value.length + " 页";
  if (!result.value.configs.some((group) => group.members.length))
    return "仅导入翻牌阵容 · " + pages.value.length + " 页";
  return "导入画布 · " + pages.value.length + " 页";
});
const pageName = computed(() =>
  pages.value[page.value]?.nodes[0]?.properties.meta?.name?.replace(
    /^组合画页 · /,
    "",
  ),
);
function changeRole(row: TeamBatchRow, event: Event) {
  emit(
    "role",
    row.id,
    (event.target as HTMLSelectElement).value === "battle"
      ? "battle"
      : "config",
  );
  showRow(row);
}
function onToggle(row: TeamBatchRow, event: Event) {
  if ((event.target as HTMLDetailsElement).open) showRow(row);
}
function confirm() {
  if (!props.canConfirm) return;
  if (!props.linked) emit("confirm");
  else if (pages.value.length)
    emit("linkedConfirm", pages.value, title.value.trim() || "道馆阵容");
}
const countLabel = (key: string, count: number) =>
  t(key, { count }).replace("{count}", String(count));
const replacementInput = ref<HTMLInputElement | null>(null);
let replacementId: number | undefined;

const chooseReplacement = (id: number) => {
  replacementId = id;
  replacementInput.value?.click();
};

const replaceFile = (event: Event) => {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (file && replacementId !== undefined) emit("retry", replacementId, file);
  replacementId = undefined;
  input.value = "";
};
</script>

<style scoped>
.team-batch-preview {
  display: grid;
  gap: 10px;
  margin-top: 12px;
}
.batch-header,
.batch-footer,
.batch-row-actions,
.batch-recovery {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}
.batch-header,
.batch-footer {
  justify-content: space-between;
}
.batch-header h3 {
  margin: 0;
  color: var(--el-text-color-primary);
  font-size: 14px;
}
.batch-header > span,
.batch-filename {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.batch-footer .batch-cancel {
  margin-inline-start: auto;
}
.batch-rows {
  list-style-position: inside;
  display: grid;
  gap: 6px;
  max-height: min(42vh, 370px);
  overflow: auto;
  padding: 0 2px 0 0;
  margin: 0;
}
.batch-row {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  gap: 8px;
  padding: 8px;
  border: 1px solid var(--el-border-color-light);
  border-radius: var(--el-border-radius-base);
}
.batch-index {
  min-width: 20px;
  text-align: center;
  color: var(--el-text-color-secondary);
  font-variant-numeric: tabular-nums;
}
.batch-row-content {
  min-width: 0;
  display: grid;
  gap: 4px;
}
.batch-filename {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.batch-row-actions {
  align-self: center;
  justify-content: end;
}
.batch-row-actions :deep(.el-button + .el-button),
.batch-recovery :deep(.el-button + .el-button) {
  margin-left: 0;
}
.batch-members {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
}
.batch-members img {
  display: block;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  object-fit: cover;
  background: var(--el-fill-color-light);
}
.batch-member-name,
.batch-error {
  font-size: 12px;
}
.batch-error {
  color: var(--el-color-danger);
  overflow-wrap: anywhere;
}
@media (max-width: 480px) {
  .batch-row {
    grid-template-columns: minmax(0, 1fr);
  }
}

.batch-list,
.linked-preview {
  min-width: 0;
}
.linked-columns {
  display: grid;
  gap: 18px;
  grid-template-columns: minmax(365px, 0.87fr) minmax(0, 1.13fr);
}
.linked-controls {
  display: grid;
  grid-template-columns: 38% minmax(0, 1fr);
  gap: 8px;
  margin-bottom: 10px;
}
.linked-controls > :nth-child(n + 3) {
  grid-column: 1/-1;
}
.linked-columns .batch-rows {
  max-height: clamp(220px, calc(88dvh - 464px), 505px);
}
.linked-columns .batch-row {
  align-items: start;
  gap: 6px;
}
.linked-columns .batch-index {
  min-width: 14px;
  line-height: 24px;
  font-size: 12px;
}
.linked-columns .batch-row-actions {
  align-self: start;
  gap: 4px;
}
.linked-columns .batch-row-actions .el-button {
  min-width: 24px;
  padding: 0 4px;
}
.linked-columns .batch-row:focus-within {
  border-color: var(--el-color-primary-light-5);
}
.row-heading,
.linked-style,
.page-controls {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 7px;
}
.row-heading,
.row-heading > * {
  min-width: 0;
}
.role-select {
  flex: none;
  cursor: pointer;
  font: inherit;
  font-size: 12px;
  border-radius: 4px;
  height: 24px;
  color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
  border: 1px solid var(--el-color-primary-light-7);
}
.role-select.config {
  color: var(--el-color-success-dark-2);
  background: var(--el-color-success-light-9);
  border-color: var(--el-color-success-light-7);
}
.battle-notes,
.linked-hint,
.linked-warnings {
  font-size: 12px;
  line-height: 1.5;
}
.battle-notes summary,
.linked-warnings summary {
  cursor: pointer;
  color: var(--el-color-primary);
}
.battle-notes[open] > * {
  margin-top: 5px;
}
.linked-summary {
  font-size: 14px;
  color: var(--el-text-color-primary);
  font-weight: 600;
}
.linked-warnings {
  max-height: 105px;
  overflow: auto;
  margin-top: 6px;
}
.linked-warnings summary {
  color: var(--el-color-warning-dark-2);
}
.linked-warnings p,
.linked-hint {
  margin: 4px 0;
  color: var(--el-text-color-regular);
}
.page-controls {
  margin: 10px 0;
  font-size: 13px;
  color: var(--el-text-color-regular);
}
.page-controls span {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.linked-preview :deep(.template-preview-canvas) {
  height: clamp(240px, calc(88dvh - 478px), 536px);
}
.linked-empty {
  display: grid;
  min-height: 160px;
  place-content: center;
  color: var(--el-text-color-secondary);
}
@media (max-width: 800px) {
  .linked-columns {
    grid-template-columns: minmax(0, 1fr);
    gap: 12px;
  }
  .linked-columns .batch-rows {
    max-height: 30dvh;
  }
  .linked-style {
    flex-wrap: wrap;
  }
  .linked-preview :deep(.template-preview-canvas) {
    height: 310px;
  }
}
</style>
