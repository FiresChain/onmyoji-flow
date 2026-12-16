<script setup lang="ts">
import { ref, watch } from "vue";
import { QuillEditor } from "@vueup/vue-quill";
import "@vueup/vue-quill/dist/vue-quill.snow.css";
import { getLogicFlowInstance, useLogicFlowScope } from "@/ts/useLogicFlow";
import { useSafeI18n } from "@/ts/useSafeI18n";

const props = defineProps<{ node: any }>();
const logicFlowScope = useLogicFlowScope();
const { t } = useSafeI18n();

const DEFAULT_HTML = t("flow.text.defaultHtml");

const editorHtml = ref(DEFAULT_HTML);

const toolbarOptions = [
  [{ header: [1, 2, 3, false] }],
  ["bold", "italic", "underline", "strike"],
  [{ color: [] }, { background: [] }],
  [{ list: "ordered" }, { list: "bullet" }],
  [{ align: [] }],
  ["clean"],
] as const;

const escapeHtml = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");

const normalizeTextHtml = (rawText: any): string => {
  if (typeof rawText === "string") {
    const trimmed = rawText.trim();
    if (!trimmed) return DEFAULT_HTML;
    return trimmed.startsWith("<") ? trimmed : `<p>${escapeHtml(rawText)}</p>`;
  }

  if (rawText && typeof rawText === "object") {
    const content = typeof rawText.content === "string" ? rawText.content : "";
    if (!content.trim()) return DEFAULT_HTML;
    return rawText.rich === false ? `<p>${escapeHtml(content)}</p>` : content;
  }

  return DEFAULT_HTML;
};

const syncEditorFromNode = (node?: any) => {
  const next = normalizeTextHtml(node?.properties?.text);
  if (next !== editorHtml.value) {
    editorHtml.value = next;
  }
};

watch(
  () => props.node,
  (node) => {
    syncEditorFromNode(node);
  },
  { immediate: true, deep: true },
);

const handleContentChange = (value: string) => {
  const lf = getLogicFlowInstance(logicFlowScope);
  const node = props.node;
  if (!lf || !node) return;

  const nextHtml = value?.trim() ? value : DEFAULT_HTML;
  editorHtml.value = nextHtml;

  const current = normalizeTextHtml(node?.properties?.text);
  if (current === nextHtml) return;

  lf.setProperties(node.id, {
    ...(node.properties || {}),
    text: {
      content: nextHtml,
      rich: true,
    },
  });
};
</script>

<template>
  <section class="property-section">
    <h4 class="section-header">{{ t("flow.text.content") }}</h4>

    <div
      class="editor-wrapper"
      role="group"
      :aria-label="t('flow.text.content')"
    >
      <QuillEditor
        :content="editorHtml"
        contentType="html"
        theme="snow"
        :toolbar="toolbarOptions"
        @update:content="handleContentChange"
      />
    </div>
  </section>
</template>

<style scoped>
.editor-wrapper {
  margin-block-start: 8px;
  border: 1px solid var(--el-border-color, #dcdfe6);
  border-radius: var(--flow-radius, 5px);
}

.editor-wrapper :deep(.ql-toolbar.ql-snow) {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  padding: 4px;
  border: none;
  border-block-end: 1px solid var(--el-border-color-light, #ebeef5);
}

.editor-wrapper :deep(.ql-toolbar.ql-snow .ql-formats) {
  margin: 0;
}

.editor-wrapper :deep(.ql-snow .ql-picker) {
  color: var(--el-text-color-regular, #606266);
}

.editor-wrapper :deep(.ql-snow .ql-picker-options) {
  background: var(--el-fill-color-blank, #fff);
  border-color: var(--el-border-color, #dcdfe6);
}

.editor-wrapper :deep(.ql-snow .ql-stroke) {
  stroke: var(--el-text-color-regular, #606266);
}

.editor-wrapper :deep(.ql-snow .ql-fill) {
  fill: var(--el-text-color-regular, #606266);
}

.editor-wrapper :deep(.ql-snow button:is(:hover, .ql-active) .ql-stroke) {
  stroke: var(--el-color-primary);
}

.editor-wrapper :deep(.ql-snow button:is(:hover, .ql-active) .ql-fill) {
  fill: var(--el-color-primary);
}

.editor-wrapper :deep(.ql-container.ql-snow) {
  border: 0;
  color: var(--el-text-color-primary, #303133);
  font: inherit;
}

.editor-wrapper :deep(.ql-editor) {
  min-height: 112px;
  padding: 8px;
}
</style>
