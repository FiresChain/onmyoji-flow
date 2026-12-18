<script setup lang="ts">
import { computed, ref } from "vue";
import type { DojoEntry } from "@/types/dojo";
import TeamEntryFields from "./TeamEntryFields.vue";
import {
  applyTeamEntryDraft,
  createTeamEntryDraft,
  teamEntryDraftError,
  teamEntrySourceChanged,
  teamEntryDraftChanged,
} from "@/utils/teamEntryEdit";
const props = defineProps<{
  entry: DojoEntry;
  error?: string;
}>();
const emit = defineEmits<{ apply: [entry: DojoEntry]; close: [] }>();

const draft = ref(createTeamEntryDraft(props.entry));
const sourceChanged = computed(() =>
  teamEntrySourceChanged(props.entry, draft.value),
);
const changed = computed(() => teamEntryDraftChanged(props.entry, draft.value));
const validation = computed(() =>
  teamEntryDraftError(props.entry, draft.value),
);

function apply() {
  if (validation.value || !changed.value) return;
  emit("apply", applyTeamEntryDraft(props.entry, draft.value));
}
</script>

<template>
  <el-dialog
    :model-value="true"
    title="编辑阵容"
    width="min(940px, calc(100vw - 24px))"
    class="onmyoji-flow-dialog team-entry-editor"
    append-to-body
    :close-on-click-modal="false"
    @update:model-value="!$event && emit('close')"
  >
    <TeamEntryFields :draft="draft" :role="entry.role" />
    <template #footer>
      <div class="entry-editor-footer">
        <p v-if="error || validation" class="entry-editor-error" role="alert">
          {{ error || validation }}
        </p>
        <p v-else role="status">
          {{
            entry.edited && !entry.fingerprint && !entry.qrModules
              ? "手动创建的阵容没有游戏二维码。"
              : entry.edited
                ? "此阵容已修改，原码二维码已隐藏。"
                : sourceChanged
                  ? "应用修改后，画布会隐藏原码二维码。"
                  : "修改阵容数据后，画布会隐藏原码二维码。"
          }}
        </p>
        <div>
          <el-button @click="emit('close')">取消</el-button>
          <el-button
            type="primary"
            :disabled="!changed || !!validation"
            @click="apply"
            >应用到画布</el-button
          >
        </div>
      </div>
    </template>
  </el-dialog>
</template>

<style scoped>
:global(.team-entry-editor.el-dialog) {
  display: flex;
  flex-direction: column;
  max-height: 94dvh;
  margin-block: 3dvh !important;
  --el-dialog-padding-primary: clamp(12px, 3vw, 22px);
}
:global(.team-entry-editor .el-dialog__body) {
  overflow: auto;
  overscroll-behavior: contain;
  min-height: min(46dvh, 380px);
}
:global(.team-entry-editor .el-dialog__footer) {
  border-top: 1px solid var(--el-border-color-lighter);
  padding-top: 12px;
}
.entry-editor-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.entry-editor-footer p {
  margin: 0;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  line-height: 1.5;
  text-align: start;
}
.entry-editor-footer .entry-editor-error {
  color: var(--el-color-danger);
}
.entry-editor-footer > div {
  flex: none;
}
@media (max-width: 480px) {
  .entry-editor-footer {
    flex-wrap: wrap;
    justify-content: end;
  }
  .entry-editor-footer p {
    width: 100%;
  }
}
</style>
