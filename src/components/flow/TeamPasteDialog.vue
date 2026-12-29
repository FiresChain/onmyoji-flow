<script setup lang="ts">
import { computed, ref, watch } from "vue";
import type {
  TeamPasteChoices,
  TeamPasteAction,
} from "@/components/composables/useTeamPasteChoices";
const props = defineProps<{ choices: TeamPasteChoices }>();
const info = computed(() => props.choices.prompt.value);
const remember = ref(false);
watch(info, () => {
  remember.value = false;
});
function answer(action: TeamPasteAction) {
  props.choices.answer(action, remember.value);
}
</script>
<template>
  <el-dialog
    v-if="info"
    :model-value="true"
    class="onmyoji-flow-dialog team-paste-dialog"
    :title="info.duplicates ? '检测到重复阵容码' : '识别到阵容码'"
    width="min(450px, 94vw)"
    align-center
    :close-on-click-modal="false"
    @close="answer('cancel')"
  >
    <div class="paste-body">
      <p v-if="info.batch && info.duplicates">
        共 {{ info.count }} 个阵容码，含
        {{ info.duplicates }} 个重复项。全部新增？
      </p>
      <p v-else-if="info.duplicates">
        「{{ info.title || "未命名阵容" }}」已存在，是否新增一队？
      </p>
      <p v-else>
        将{{
          info.count > 1 ? "这 " + info.count + " 个" : "这个"
        }}阵容码转换为可编辑的阵容图？
      </p>
      <el-checkbox v-if="!info.batch && !info.duplicates" v-model="remember"
        >记住我的选择</el-checkbox
      >
    </div>
    <template #footer>
      <div class="paste-buttons">
        <el-button @click="answer('cancel')">取消</el-button>
        <el-button
          v-if="!info.duplicates && info.hasImage"
          @click="answer('image')"
          >仅粘贴图片</el-button
        >
        <el-button type="primary" @click="answer('convert')">{{
          info.duplicates ? "新增" : "生成阵容"
        }}</el-button>
      </div>
    </template>
  </el-dialog>
</template>
<style scoped>
.paste-body p {
  margin: 0;
  line-height: 1.7;
  overflow-wrap: anywhere;
}
.paste-body .el-checkbox {
  margin-top: 10px;
}
.paste-buttons {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  justify-content: flex-end;
}
.paste-buttons :deep(.el-button) {
  margin: 0;
}
@media (max-width: 480px) {
  .paste-buttons :deep(.el-button) {
    padding-inline: 10px;
    min-height: 36px;
  }
}
</style>
