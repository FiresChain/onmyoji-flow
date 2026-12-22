<script setup lang="ts">
import {
  computed,
  inject,
  nextTick,
  ref,
  onMounted,
  onBeforeUnmount,
} from "vue";
import {
  prefaceId,
  footerId,
  sectionResizeEvent,
  longTextKey,
  longBodyText,
  longTextHeight,
  measureSectionEvent,
  type LongTextOverflow,
} from "@/utils/longSectionCanvas";
import { useNodeAppearance } from "@/ts/useNodeAppearance";
import "@vueup/vue-quill/dist/vue-quill.snow.css";

const DEFAULT_HTML = "<p>请输入文本</p>";

const richHtml = ref(DEFAULT_HTML);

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
    return rawText.rich === false
      ? `<p>${escapeHtml(content).replace(/\r?\n/g, "<br>")}</p>`
      : content;
  }

  return DEFAULT_HTML;
};

// Measure real paragraph spacing, font sizes and wrapping at canvas scale.
const textElement = ref<HTMLElement>();
const getGraph = inject("getGraph") as
  | (() => import("@logicflow/core").GraphModel)
  | undefined;
let previousModel:
  | {
      id: string;
      height: number;
      properties?: { meta?: { name?: string; visible?: boolean } };
    }
  | undefined;
let previousSignature = "";
const { containerStyle, textStyle } = useNodeAppearance({
  onPropsChange(props, node) {
    const optionalCopy =
      node?.id === footerId ||
      (node?.id === prefaceId && props?.meta?.longSection === "preface");
    richHtml.value =
      optionalCopy && !props?.text?.content
        ? ""
        : normalizeTextHtml(props?.text);
    if (
      !node?.id ||
      (!longTextKey(node.id) && !longBodyText(node.id, props?.meta))
    )
      return;
    const signature = JSON.stringify([
      richHtml.value,
      props.style?.textStyle,
      node.width,
    ]);
    const resize = previousModel === node && signature !== previousSignature;
    previousModel = node;
    previousSignature = signature;
    if (!resize || props.meta?.visible === false) return;
    void nextTick(() => {
      if (node === previousModel && signature === previousSignature)
        measure(false);
    });
  },
});
function readHeight(onlyOverflow: boolean) {
  const el = textElement.value;
  const node = previousModel;
  if (
    !node ||
    !el?.isConnected ||
    !el.clientWidth ||
    (onlyOverflow &&
      el.scrollHeight <= Math.min(el.clientHeight, node.height) + 1)
  )
    return;
  const prior = el.style.height;
  el.style.height = "auto";
  const height = longTextHeight(node.id, el.scrollHeight);
  el.style.height = prior;
  return height;
}
function measure(onlyOverflow: boolean) {
  const node = previousModel;
  const height = readHeight(onlyOverflow);
  if (!node || height === undefined) return;
  if (!onlyOverflow || height !== node.height)
    getGraph?.()?.eventCenter.emit(sectionResizeEvent, { model: node, height });
}
// Existing drawings are not rewritten on load. Repair an already clipped
// text box only when its owner is explicitly located or selected.
function onSelect({
  id,
  data,
  heights,
  overflows,
}: {
  id?: string;
  data?: { id?: string };
  heights?: Map<string, number>;
  overflows?: LongTextOverflow[];
}) {
  if (overflows) {
    const el = textElement.value;
    const node = previousModel;
    if (
      node &&
      node.properties?.meta?.visible !== false &&
      el?.isConnected &&
      el.clientWidth &&
      el.clientHeight &&
      (el.scrollHeight > Math.min(el.clientHeight, node.height) + 1 ||
        el.scrollWidth > el.clientWidth + 1)
    ) {
      overflows.push({
        id: node.id,
        name: node.properties?.meta?.name ?? "",
        excerpt: (el.textContent ?? "")
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, 48),
      });
    }
    return;
  }
  if (heights && previousModel && heights.has(previousModel.id)) {
    // A zero in the request means this visible box has no measured baseline.
    // Keep its original spacing unless the rendered text actually overflows.
    const height = readHeight(!heights.get(previousModel.id));
    if (height !== undefined) heights.set(previousModel.id, height);
    return;
  }
  const target = id ?? data?.id;
  if (
    previousModel &&
    (target === previousModel.id ||
      (target === "dojo_long_page_heading" &&
        previousModel.id === "dojo_long_page_counts"))
  )
    measure(true);
}
onMounted(() => {
  if (!previousModel) return;
  const events = getGraph?.()?.eventCenter;
  events?.on("node:click", onSelect);
  events?.on(measureSectionEvent, onSelect);
});
onBeforeUnmount(() => {
  if (!previousModel) return;
  const events = getGraph?.()?.eventCenter;
  events?.off("node:click", onSelect);
  events?.off(measureSectionEvent, onSelect);
});

const DEFAULT_BG = "#ffffff";
const DEFAULT_BORDER = "#dcdfe6";
const DEFAULT_SHADOW = "0px 2px 4px rgba(0,0,0,0.1)";

const displayContainerStyle = computed(() => {
  const style: Record<string, any> = { ...(containerStyle.value || {}) };
  const background = String(style.background ?? "").toLowerCase();
  const borderColor = String(style.borderColor ?? "").toLowerCase();
  const boxShadow = String(style.boxShadow ?? "").replaceAll(/\s+/g, "");

  // Keep user-customized style, but make legacy/default text-node chrome transparent.
  if (
    !background ||
    background === DEFAULT_BG ||
    background === "rgb(255,255,255)"
  ) {
    style.background = "transparent";
  }
  if (
    !borderColor ||
    borderColor === DEFAULT_BORDER ||
    borderColor === "rgb(220,223,230)"
  ) {
    style.borderColor = "transparent";
  }
  if (!boxShadow || boxShadow === DEFAULT_SHADOW.replaceAll(/\s+/g, "")) {
    style.boxShadow = "none";
  }

  return style;
});
</script>

<template>
  <div
    class="text-node"
    :class="{ 'align-box': !!textStyle.alignContent }"
    :style="displayContainerStyle"
  >
    <div
      ref="textElement"
      class="text-content ql-editor"
      :style="textStyle"
      v-html="richHtml"
    ></div>
  </div>
</template>

<style scoped>
/* The registry inserts a content-height wrapper between foreignObject and
   our node. Opt in only for fields with an explicit vertical alignment. */
:global(.custom-vue-node-content:has(> .text-node.align-box)) {
  height: 100%;
}
.text-node {
  width: 100%;
  height: 100%;
  overflow: hidden;
}

.text-content {
  width: 100%;
  height: 100%;
  box-sizing: border-box;
  padding: 8px;
  /* This is the non-interactive display layer. SVG exports may otherwise
     draw a scrollbar even when all glyphs fit in the live editor. */
  overflow: hidden;
  word-break: break-word;
  pointer-events: none;
}

.text-content :deep(p) {
  margin: 0 0 0.5em;
}

.text-content :deep(p:last-child) {
  margin-bottom: 0;
}
</style>
