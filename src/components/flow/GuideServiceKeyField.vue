<script setup lang="ts">
import { computed, nextTick, ref } from "vue";
import { Check } from "@element-plus/icons-vue";
import { useSafeI18n } from "@/ts/useSafeI18n";

const props = defineProps<{
  id: string;
  label: string;
  saved: boolean;
  draft?: string;
  clearing?: boolean;
  disabled?: boolean;
}>();
defineEmits<{ change: [value: string]; toggleClear: [] }>();
const { t } = useSafeI18n();
const editing = ref(false);
const input = ref<{ focus: () => void }>();
const showSaved = computed(() => props.saved && !editing.value && !props.draft);
const status = computed(() => {
  if (props.clearing) return "settings.aiPendingClear";
  if (props.draft?.trim()) return "settings.aiPendingSave";
  return props.saved ? "settings.aiConfigured" : "settings.aiNotConfigured";
});
async function replaceKey() {
  editing.value = true;
  await nextTick();
  input.value?.focus();
}
</script>

<template>
  <div class="key-field">
    <div class="credential-fields">
      <template v-if="showSaved">
        <div class="saved-key" aria-live="polite">
          <Check v-if="!clearing" />
          {{ t(clearing ? "settings.aiPendingClear" : "settings.aiKeySaved") }}
          <span v-if="!clearing" aria-hidden="true">••••••••</span>
        </div>
        <el-button
          v-if="!clearing"
          :id="id"
          :aria-label="label + ' · ' + t('settings.aiReplaceKey')"
          :disabled="disabled"
          @click="replaceKey"
          >{{ t("settings.aiReplaceKey") }}</el-button
        >
      </template>
      <el-input
        v-else
        :id="id"
        ref="input"
        :model-value="draft || ''"
        type="password"
        autocomplete="new-password"
        :aria-label="label"
        :aria-describedby="id + '-status'"
        :placeholder="t('settings.aiKeyPlaceholder')"
        :disabled="disabled || clearing"
        @update:model-value="$emit('change', $event)"
      />
      <el-button
        v-if="saved || clearing || draft"
        class="clear-key"
        :disabled="disabled"
        @click="$emit('toggleClear')"
        >{{
          t(clearing ? "settings.aiUndoClear" : "settings.aiClearKey")
        }}</el-button
      >
    </div>
    <small v-if="!showSaved" :id="id + '-status'" aria-live="polite">{{
      t(status)
    }}</small>
  </div>
</template>

<style scoped>
.key-field {
  grid-column: 1 / -1;
  min-width: 0;
}
.credential-fields,
.saved-key {
  display: flex;
  align-items: center;
  gap: 8px;
}
.saved-key {
  flex: 1;
  min-width: 0;
  font-weight: 500;
}
.saved-key svg {
  width: 16px;
  flex: none;
  color: var(--el-color-success);
}
.saved-key span {
  overflow: hidden;
  color: var(--el-text-color-secondary);
  letter-spacing: 2px;
}
.clear-key {
  margin-left: 0;
}
small {
  display: block;
  margin-top: 4px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
  font-size: var(--flow-small);
}
</style>
