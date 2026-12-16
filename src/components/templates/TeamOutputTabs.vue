<script setup lang="ts">
import { useSafeI18n } from "@/ts/useSafeI18n";

import type { TeamOutputLayout as Layout } from "@/components/composables/useTeamOutput";
defineProps<{ modelValue: Layout; disabled: boolean }>();
const emit = defineEmits<{ "update:modelValue": [value: Layout] }>();
const { t } = useSafeI18n();
const layouts = ["cover", "portrait", "dojo"] as const;
</script>
<template>
  <div class="output-tabs" role="group" :aria-label="t('importDialog.layout')">
    <button
      v-for="item in layouts"
      :key="item"
      type="button"
      :disabled="disabled"
      :aria-pressed="item === modelValue"
      @click="emit('update:modelValue', item)"
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.65"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <template v-if="item === 'cover'">
          <rect x="1.75" y="5.5" width="20.5" height="13" rx="2.2" />
          <path d="m10 9 5 3-5 3Z" fill="currentColor" stroke="none" />
        </template>
        <template v-else-if="item === 'portrait'">
          <rect x="5.4" y="2" width="13.2" height="20" rx="2" />
          <path d="M9 7h6M9 11h6M9 15h3" />
        </template>
        <template v-else>
          <path
            d="M3 8h18M4 3l2 2h12l2-2M4 5v3m16-3v3M12 2v3M6 8l-1 13M18 8l1 13M3.5 13h17M12 8v5"
          />
        </template>
      </svg>
      {{ t("importDialog.layout." + item) }}
    </button>
  </div>
</template>
<style scoped>
.output-tabs {
  display: flex;
  gap: 4px;
  padding: 4px;
  background: var(--el-fill-color-light);
  border-radius: 9px;
  margin-bottom: 16px;
}
.output-tabs button {
  display: flex;
  gap: 7px;
  justify-content: center;
  align-items: center;
  flex: 1;
  min-width: 0;
  min-height: 38px;
  border-radius: 6px;
  border: 1px solid transparent;
  background: none;
  color: var(--el-text-color-regular);
  font: inherit;
  font-size: 14px;
  font-weight: 550;
  cursor: pointer;
}
.output-tabs button:disabled {
  opacity: 0.6;
  cursor: default;
}
.output-tabs button:not(:disabled):hover {
  color: var(--el-color-primary);
}
.output-tabs button[aria-pressed="true"] {
  background: var(--el-bg-color);
  border-color: var(--el-color-primary-light-7);
  color: var(--el-color-primary);
  font-weight: 650;
  box-shadow: 0 1px 3px rgba(27, 47, 81, 0.08);
}
.output-tabs svg {
  width: 19px;
  height: 19px;
  flex-shrink: 0;
}
@media (max-width: 480px) {
  .output-tabs button {
    font-size: 13px;
    gap: 4px;
    padding-inline: 2px;
  }
}
</style>
