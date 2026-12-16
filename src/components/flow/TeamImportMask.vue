<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from "vue";
import { Loading } from "@element-plus/icons-vue";

defineProps<{ progress: string }>();
const emit = defineEmits<{ cancel: [] }>();
const dialog = ref<HTMLDialogElement>();

// A native modal also blocks the canvas keyboard shortcuts and teleported menus.
onMounted(() => dialog.value?.showModal());
onBeforeUnmount(() => dialog.value?.close());
</script>

<template>
  <dialog
    ref="dialog"
    class="onmyoji-flow-dialog team-import-mask"
    aria-label="导入进度"
    @cancel.prevent="emit('cancel')"
    @dragover.prevent
    @drop.prevent
    @keydown.stop
  >
    <div class="import-status">
      <el-icon class="is-loading" :size="22" aria-hidden="true"
        ><Loading
      /></el-icon>
      <span role="status" aria-atomic="true" tabindex="-1" autofocus>{{
        progress || "正在导入…"
      }}</span>
      <el-button size="small" @click="emit('cancel')">取消导入</el-button>
    </div>
  </dialog>
</template>

<style scoped>
.team-import-mask {
  box-sizing: border-box;
  margin: auto;
  width: min(340px, calc(100vw - 32px));
  padding: 22px 20px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 10px;
  background: var(--el-bg-color);
  color: var(--el-text-color-primary);
  box-shadow: var(--el-box-shadow);
}
.team-import-mask::backdrop {
  background: rgb(15 23 42 / 36%);
  touch-action: none;
}
.import-status {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 14px;
  line-height: 1.5;
  font-variant-numeric: tabular-nums;
}
.import-status .el-icon {
  color: var(--el-color-primary);
  flex: none;
}
.import-status [role="status"] {
  flex: 1;
  outline: none;
}
@media (prefers-reduced-motion: no-preference) {
  .team-import-mask[open],
  .team-import-mask::backdrop {
    animation: reveal 120ms ease-out;
  }
}
@keyframes reveal {
  from {
    opacity: 0;
  }
}
</style>
