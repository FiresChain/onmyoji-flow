<template>
  <section
    class="team-batch-preview"
    :aria-label="t('importDialog.batchPreview')"
  >
    <header class="batch-header">
      <h3>{{ t("importDialog.batchPreview") }}</h3>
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
    <ol class="batch-rows">
      <li v-for="(row, index) in rows" :key="row.id" class="batch-row">
        <span class="batch-index">{{ index + 1 }}</span>
        <div class="batch-row-content">
          <span class="batch-filename" :title="row.filename">{{
            row.filename
          }}</span>
          <template v-if="row.status === 'ready'">
            <el-input
              size="small"
              :aria-label="t('importDialog.batchTitle')"
              :placeholder="defaultTitle(row)"
              :model-value="row.title ?? defaultTitle(row)"
              :disabled="applying"
              @update:model-value="emit('title', row.id, $event)"
            />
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
                <span v-else class="batch-member-name">{{ member.name }}</span>
              </span>
            </div>
          </template>
          <span v-else-if="row.status === 'pending'" role="status">{{
            t("importDialog.batchReading")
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
        :disabled="!canConfirm"
        :loading="applying"
        @click="emit('confirm')"
        >{{ countLabel("importDialog.batchConfirm", readyCount) }}</el-button
      >
    </div>
  </section>
</template>

<script setup lang="ts">
import { ref } from "vue";
import type { TeamBatchRow } from "@/components/composables/useTeamBatchImport";
import { useSafeI18n } from "@/ts/useSafeI18n";

defineProps<{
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
  retry: [id: number, file?: File];
  remove: [id: number];
  move: [id: number, offset: -1 | 1];
  confirm: [];
  cancel: [];
  "update:skipFailures": [value: boolean];
}>();
const { t } = useSafeI18n();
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
</style>
