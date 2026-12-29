<script setup lang="ts">
import {
  prefaceId,
  footerId,
  finishLongTextEvent,
  emptyLongText,
  longBodyText,
  collapsibleLongText,
} from "@/utils/longSectionCanvas";
import { ref, watch, onBeforeUnmount } from "vue";
import { QuillEditor } from "@vueup/vue-quill";
import "@vueup/vue-quill/dist/vue-quill.snow.css";
import { getLogicFlowInstance, useLogicFlowScope } from "@/ts/useLogicFlow";
import { useSafeI18n } from "@/ts/useSafeI18n";
import { readContentText } from "@/utils/contentText";
import { Lock } from "@element-plus/icons-vue";

const props = defineProps<{ node: any; readOnly?: boolean }>();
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
  if (
    (props.node?.id === prefaceId || props.node?.id === footerId) &&
    !rawText?.content
  )
    return "<p><br></p>";
  if (typeof rawText === "string") {
    const trimmed = rawText.trim();
    if (!trimmed) return DEFAULT_HTML;
    return trimmed.startsWith("<") ? trimmed : `<p>${escapeHtml(rawText)}</p>`;
  }

  if (rawText && typeof rawText === "object") {
    const content = typeof rawText.content === "string" ? rawText.content : "";
    if (rawText.rich === false && content === "") return "<p><br></p>";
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

// Quill can reuse the same editor when switching between two text nodes.
// Track the focused model, not the node prop that may already have changed.
let finishEditing: (() => void) | undefined;
function beginEditing() {
  const lf = getLogicFlowInstance(logicFlowScope);
  const id = props.node?.id;
  if (!id) return;
  const model = lf?.getNodeModelById?.(id);
  if (!lf || !model || !collapsibleLongText(id, model.properties?.meta)) return;
  finishEditing = () => {
    if (
      lf.getNodeModelById(id) === model &&
      emptyLongText(model.properties?.text)
    ) {
      lf.graphModel.eventCenter.emit(finishLongTextEvent, { model });
    }
  };
}
function finishLongText(event?: FocusEvent) {
  const container = event?.currentTarget as HTMLElement | undefined;
  if (container && container.contains(event?.relatedTarget as Node | null))
    return;
  const finish = finishEditing;
  finishEditing = undefined;
  if (finish) queueMicrotask(finish);
}
watch(
  () => props.node?.id,
  () => finishLongText(),
);
onBeforeUnmount(() => finishLongText());

const handleContentChange = (value: string) => {
  if (props.readOnly) return;
  const lf = getLogicFlowInstance(logicFlowScope);
  const node = props.node;
  if (!lf || !node) return;

  const nextHtml = value?.trim()
    ? value
    : collapsibleLongText(node.id, node.properties?.meta)
      ? "<p><br></p>"
      : DEFAULT_HTML;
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
  const model = lf.getNodeModelById?.(node.id);
  if (
    model?.properties?.meta?.visible === false &&
    longBodyText(node.id, model.properties.meta) === "optional" &&
    !emptyLongText(model.properties.text)
  )
    lf.graphModel.eventCenter.emit(finishLongTextEvent, { model });
};
</script>

<template>
  <section class="property-section">
    <h4 class="section-header">
      {{ t("flow.text.content") }}
      <span v-if="readOnly" class="readonly-label"
        ><el-icon><Lock /></el-icon>只读</span
      >
    </h4>
    <div
      v-if="readOnly"
      class="bound-text"
      role="textbox"
      aria-readonly="true"
      aria-multiline="true"
      :aria-label="t('flow.text.content')"
      tabindex="0"
    >
      {{ readContentText(node.properties.text) }}
    </div>
    <div
      v-else
      class="editor-wrapper"
      @focusin.capture="beginEditing"
      @focusout.capture="finishLongText"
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
.readonly-label {
  display: inline-flex;
  gap: 4px;
  align-items: center;
  float: right;
  font-size: var(--flow-small, 12px);
  font-weight: 400;
  color: var(--el-text-color-secondary);
}
.bound-text {
  margin-block-start: 8px;
  min-height: 1.65em;
  padding: 8px 10px;
  border: 1px solid var(--el-border-color-light);
  background: var(--el-fill-color-lighter);
  border-radius: var(--flow-radius, 5px);
  line-height: 1.65;
  white-space: pre-wrap;
  user-select: text;
  overflow-wrap: anywhere;
}
.bound-text:focus-visible {
  outline: 1px solid var(--el-color-primary);
}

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
