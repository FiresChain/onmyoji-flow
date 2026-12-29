<script setup lang="ts">
import { reactive, computed } from "vue";
import type { useSnapshotPreview } from "@/components/composables/useSnapshotPreview";
import SnapshotViewport from "./SnapshotViewport.vue";

const props = defineProps<{
  session: ReturnType<typeof useSnapshotPreview>;
  src: string;
  alt: string;
  coverLabel: string;
  downloadLabel: string;
}>();
defineEmits<{ download: []; archive: []; locate: [nodeId: string] }>();
const session = reactive(props.session);
const multi = computed(() => session.multiple);
const current = computed(() =>
  session.targets.find((tab) => tab.id === session.shown),
);
const missing = computed(() => session.missingImages.length > 0);
const all = computed(() => session.selected.length === session.targets.length);
const progress = computed(() => session.busy || "");
const canArchive = computed(() => multi.value || session.count > 1);
function toggle(id: string) {
  const next = session.selected.includes(id)
    ? session.selected.filter((key) => key !== id)
    : [...session.selected, id];
  session.check(next);
}
function selectAll() {
  session.check(all.value ? [] : session.targets.map((t) => t.id));
}
</script>
<template>
  <section
    class="snapshot-panel"
    :class="{ blocked: missing }"
    :aria-busy="!!progress"
  >
    <aside
      v-if="session.targets.length > 1"
      class="export-tabs"
      aria-label="导出画布"
    >
      <label class="select-all">
        <input
          type="checkbox"
          :checked="all"
          :indeterminate="!!session.selected.length && !all"
          :disabled="!!progress"
          @change="selectAll"
        />
        全选（{{ session.selected.length }} / {{ session.targets.length }}）
      </label>
      <div class="tab-list">
        <div
          v-for="tab in session.targets"
          :key="tab.id"
          class="export-tab"
          :class="{ shown: session.shown === tab.id }"
        >
          <input
            :checked="session.selected.includes(tab.id)"
            @change="toggle(tab.id)"
            type="checkbox"
            :value="tab.id"
            :aria-label="'导出 ' + tab.label"
            :disabled="!!progress"
          />
          <button
            type="button"
            :title="tab.label"
            :aria-pressed="session.shown === tab.id"
            :disabled="!!progress"
            @click="session.preview(tab.id)"
          >
            {{ tab.label }}
            <small v-if="tab.scope">{{ tab.scope }}</small>
          </button>
        </div>
      </div>
    </aside>
    <div class="snapshot-main">
      <div v-if="session.emptyActive" class="export-notice" role="status">
        当前画布为空，预览和下载将使用其他画布。
      </div>
      <SnapshotViewport
        v-if="!missing"
        :src="src"
        :alt="alt"
        :fit-page="session.paged || session.cover"
      >
        <template #toolbar>
          <div class="snapshot-scope">
            <strong :title="current?.label">{{ current?.label }}</strong>
            <span
              >整张画布 ·
              <template v-if="current?.scope">{{ current.scope }} · </template
              >{{ session.count }} 张 PNG</span
            >
          </div>
        </template>
      </SnapshotViewport>
      <div v-if="missing" class="image-failures" role="alert">
        <strong
          >「{{ current?.label }}」有
          {{ session.missingImages.length }} 张图片未加载，暂不能导出</strong
        >
        <div class="issue-list">
          <div
            v-for="(issue, i) in session.missingImages"
            :key="i"
            class="issue-row"
          >
            <span
              >{{ issue.name }} ·
              {{ issue.reason === "timeout" ? "加载超时" : "加载失败" }}</span
            >
            <button
              v-if="issue.id"
              type="button"
              :disabled="!!progress"
              @click="$emit('locate', issue.id)"
            >
              定位图片
            </button>
          </div>
        </div>
        <div class="retry-images">
          <span v-if="multi">取消勾选此画布后，可先导出其他画布。</span>
          <el-button
            type="primary"
            :loading="!!progress"
            @click="session.retry()"
          >
            重试加载
          </el-button>
        </div>
      </div>
      <div v-if="!missing" class="snapshot-actions">
        <div v-if="session.count > 1" class="snapshot-navigation">
          <el-button
            :disabled="!!progress || session.index === 0"
            @click="session.selectPage(session.index - 1)"
            >上一张</el-button
          >
          <span aria-live="polite"
            >{{ session.index + 1 }} / {{ session.count }}</span
          >
          <el-button
            :disabled="!!progress || session.index + 1 === session.count"
            @click="session.selectPage(session.index + 1)"
            >下一张</el-button
          >
        </div>
        <div v-if="progress" class="export-progress" role="status">
          {{ progress }}…
        </div>
        <template v-else>
          <el-button
            v-if="!multi"
            :disabled="!session.selected.length"
            :type="canArchive ? 'default' : 'primary'"
            @click="$emit('download')"
            >{{
              session.paged
                ? "下载本张"
                : session.cover
                  ? coverLabel
                  : session.continuous
                    ? "下载长图"
                    : downloadLabel
            }}</el-button
          >
          <el-button
            v-if="canArchive"
            type="primary"
            :disabled="!session.selected.length"
            @click="$emit('archive')"
            >{{
              multi
                ? "导出所选（" + session.chosen.length + " 个画布 · ZIP）"
                : "下载全部（" + session.count + " 张 · ZIP）"
            }}</el-button
          >
        </template>
      </div>
    </div>
  </section>
</template>
<style scoped>
.snapshot-panel,
.snapshot-main,
.snapshot-actions,
.snapshot-navigation,
.select-all,
.export-tab {
  display: flex;
  gap: 8px;
  min-width: 0;
}
.snapshot-panel {
  height: calc(92vh - 94px);
  height: calc(92dvh - 94px);
  gap: 16px;
  color: var(--el-text-color-primary);
}
.snapshot-panel.blocked {
  height: auto;
  max-height: 80dvh;
}
.blocked .tab-list {
  max-height: 40dvh;
}
.snapshot-main {
  flex-direction: column;
  flex: 1;
  min-height: 0;
}
.export-tabs {
  width: clamp(174px, 18vw, 268px);
  display: flex;
  flex-direction: column;
  min-height: 0;
  border-right: 1px solid var(--el-border-color-lighter);
  padding-right: 12px;
}
.tab-list {
  overflow: auto;
  min-height: 0;
}
.export-tab,
.select-all {
  align-items: center;
  padding: 0 8px;
  border-radius: 4px;
}
.select-all {
  height: 32px;
  flex-shrink: 0;
  font-weight: 600;
  margin-bottom: 6px;
}
.export-tab button {
  color: inherit;
  border: 0;
  background: transparent;
  font: inherit;
  cursor: pointer;
  white-space: nowrap;
}
.export-tab button {
  flex: 1;
  min-width: 0;
  text-align: left;
  overflow: hidden;
  text-overflow: ellipsis;
  padding: 10px 0;
}
.export-tab:hover {
  background: var(--el-fill-color-light);
}
.export-tab.shown {
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
}
.export-tabs input {
  margin: 0;
  cursor: pointer;
  accent-color: var(--el-color-primary);
  width: 15px;
  height: 15px;
  flex-shrink: 0;
}
.export-tab small {
  display: block;
  margin-top: 2px;
  color: var(--el-text-color-secondary);
}
.snapshot-scope {
  display: flex;
  align-items: baseline;
  gap: 5px 10px;
  flex-wrap: wrap;
  min-width: 0;
  color: var(--el-text-color-regular);
  font-size: var(--flow-small, 12px);
}
.snapshot-scope strong {
  color: var(--el-text-color-primary);
  font-size: 14px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  min-width: 0;
  max-width: min(400px, 100%);
}
.export-notice,
.image-failures {
  padding: 8px 12px;
  background: var(--el-color-warning-light-9);
  border-radius: var(--flow-radius, 5px);
  line-height: 1.5;
  font-size: 13px;
}
.image-failures {
  margin: auto;
  width: 100%;
  box-sizing: border-box;
  overflow: auto;
  overflow-wrap: anywhere;
  padding: 16px;
}
.retry-images {
  display: flex;
  justify-content: flex-end;
  align-items: center;
  gap: 10px;
  margin-top: 10px;
}
.retry-images span {
  margin-right: auto;
}
.issue-list {
  overflow: auto;
  max-height: min(132px, 22dvh);
  min-width: 0;
}
.issue-row {
  display: flex;
  align-items: center;
  gap: 6px;
}
.issue-row span {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.issue-row button {
  color: var(--el-color-primary);
  padding: 4px 0 4px 8px;
  font: inherit;
  border: 0;
  background: transparent;
  cursor: pointer;
  flex-shrink: 0;
}
.snapshot-actions,
.snapshot-navigation {
  align-items: center;
  flex-wrap: wrap;
  justify-content: flex-end;
  min-height: 32px;
}
.snapshot-actions {
  padding-top: 4px;
}
.snapshot-navigation {
  margin-right: auto;
  font-variant-numeric: tabular-nums;
}
.snapshot-actions .el-button {
  margin-left: 0;
}
.export-progress {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  color: var(--el-text-color-secondary);
}
@media (max-width: 780px) {
  .snapshot-panel {
    flex-direction: column;
    gap: 6px;
    height: calc(96dvh - 85px);
  }
  .export-tabs {
    width: 100%;
    flex-direction: row;
    align-items: center;
    border: 0;
    padding: 0;
    flex-shrink: 0;
  }
  .select-all {
    margin: 0;
    font-size: 12px;
  }
  .tab-list {
    display: flex;
  }
  .export-tab {
    flex-shrink: 0;
    max-width: 160px;
  }
  .snapshot-main {
    overflow: auto;
  }
  .snapshot-scope {
    gap: 4px 8px;
  }
  .issue-row button {
    min-height: 36px;
  }
  .issue-row span {
    white-space: normal;
    overflow-wrap: anywhere;
  }
  .snapshot-actions,
  .snapshot-navigation {
    justify-content: center;
  }
  .snapshot-navigation {
    width: 100%;
  }
}
</style>
