<script setup lang="ts">
import { computed, inject, onBeforeUnmount, ref } from "vue";
import { getAssetDataSource } from "@/configs/assetCatalog";
import iconDynamicGroup from "@/assets/component-icons/dynamic-group.svg";
import iconEllipse from "@/assets/component-icons/ellipse.svg";
import iconImage from "@/assets/component-icons/image.svg";
import iconRect from "@/assets/component-icons/rect.svg";
import iconText from "@/assets/component-icons/text.svg";
import iconVector from "@/assets/component-icons/vector.svg";
import type { AssetLibraryId } from "@/types/assets";
import { getLogicFlowInstance, useLogicFlowScope } from "@/ts/useLogicFlow";
import { useSafeI18n } from "@/ts/useSafeI18n";
import { resolveAssetUrl } from "@/utils/assetUrl";
import {
  readNodeCreateSizeConfig,
  resolveCreateNodeSize,
} from "@/utils/nodeCreateSizeConfig";
import { buildAssetNodeCreateProperties } from "@/utils/assetTheme";
import { templateAuthoringEnabled as defaultAuthoring } from "@/utils/templateAuthoring";
import TemplateFieldShelf from "./TemplateFieldShelf.vue";

defineProps<{ previewTeamTemplate?: () => void; managedWidth?: boolean }>();
const designTab = inject("flow-design-tab", ref(false));
const templateAuthoringEnabled = computed(
  () => defaultAuthoring || designTab.value,
);
const emit = defineEmits<{ located: [nodeId: string] }>();
const logicFlowScope = useLogicFlowScope();
const { t } = useSafeI18n();
const MIN_PANEL_WIDTH = 220;
const MAX_PANEL_WIDTH = 420;
const DEFAULT_PANEL_WIDTH = 260;
const panelWidth = ref(DEFAULT_PANEL_WIDTH);
const isResizing = ref(false);
const activeShelf = ref<"components" | "templateFields">("components");
const panelStyle = computed(() => ({
  width: `${panelWidth.value}px`,
}));
let resizeStartX = 0;
let resizeStartWidth = DEFAULT_PANEL_WIDTH;
let prevBodyCursor = "";
let prevBodyUserSelect = "";
const assetLibraries: AssetLibraryId[] = [
  "shikigami",
  "yuhun",
  "onmyoji",
  "onmyojiSkill",
  "hunling",
];
const assetPreviewByLibrary = computed(() => {
  const output: Partial<Record<AssetLibraryId, string>> = {};
  assetLibraries.forEach((library) => {
    const firstAsset = getAssetDataSource(library)?.[0] as
      | { avatar?: string }
      | undefined;
    output[library] =
      typeof firstAsset?.avatar === "string"
        ? (resolveAssetUrl(firstAsset.avatar) as string)
        : "";
  });
  return output;
});

// 使用嵌套结构定义组件分组
const componentGroups = computed(() => [
  {
    id: "basic",
    title: t("flow.components.group.basic"),
    components: [
      {
        id: "rect",
        name: t("flow.components.rect.name"),
        type: "rect",
        description: t("flow.components.rect.desc"),
        data: {
          width: 150,
          height: 150,
          style: { background: "#fff", border: "2px solid black" },
        },
        icon: iconRect,
      },
      {
        id: "ellipse",
        name: t("flow.components.ellipse.name"),
        type: "ellipse",
        description: t("flow.components.ellipse.desc"),
        data: {
          width: 150,
          height: 150,
          style: {
            background: "#fff",
            border: "2px solid black",
            borderRadius: "50%",
          },
        },
        icon: iconEllipse,
      },
      {
        id: "dynamic-group",
        name: t("flow.components.dynamicGroup.name"),
        type: "dynamic-group",
        description: t("flow.components.dynamicGroup.desc"),
        data: {
          children: [],
          groupMeta: {
            version: 1,
            groupKind: "team",
            ruleEnabled: true,
          },
          collapsible: true,
          isCollapsed: false,
          width: 420,
          height: 250,
          collapsedWidth: 100,
          collapsedHeight: 60,
          radius: 6,
          isRestrict: false,
          autoResize: false,
          transformWithContainer: false,
          autoToFront: true,
        },
        icon: iconDynamicGroup,
      },
      {
        id: "image",
        name: t("flow.components.image.name"),
        type: "imageNode",
        description: t("flow.components.image.desc"),
        data: {
          url: "",
          width: 180,
          height: 120,
        },
        icon: iconImage,
      },
      {
        id: "text",
        name: t("flow.components.text.name"),
        type: "textNode",
        description: t("flow.components.text.desc"),
        data: {
          text: {
            content: t("flow.components.text.defaultHtml"),
            rich: true,
          },
          width: 200,
          height: 120,
        },
        icon: iconText,
      },
      {
        id: "vector",
        name: t("flow.components.vector.name"),
        type: "vectorNode",
        description: t("flow.components.vector.desc"),
        data: {
          vector: {
            kind: "rect",
            tileWidth: 50,
            tileHeight: 50,
            fill: "#409EFF",
            stroke: "#303133",
            strokeWidth: 1,
          },
          width: 200,
          height: 200,
        },
        icon: iconVector,
      },
    ],
  },
  {
    id: "yys",
    title: t("flow.components.group.yys"),
    components: [
      {
        id: "asset-selector",
        name: t("flow.components.assetSelector.name"),
        type: "assetSelector",
        description: t("flow.components.assetSelector.desc"),
        data: {
          assetLibrary: "shikigami",
          selectedAsset: null,
        },
        icon: assetPreviewByLibrary.value.shikigami || "",
      },
      {
        id: "shikigami-select",
        name: t("flow.components.shikigami.name"),
        type: "assetSelector",
        description: t("flow.components.shikigami.desc"),
        data: {
          assetLibrary: "shikigami",
          selectedAsset: null,
        },
        icon: assetPreviewByLibrary.value.shikigami || "",
      },
      {
        id: "yuhun-select",
        name: t("flow.components.yuhun.name"),
        type: "assetSelector",
        description: t("flow.components.yuhun.desc"),
        data: {
          assetLibrary: "yuhun",
          selectedAsset: null,
        },
        icon: assetPreviewByLibrary.value.yuhun || "",
      },
      {
        id: "onmyoji-select",
        name: t("flow.components.onmyoji.name"),
        type: "assetSelector",
        description: t("flow.components.onmyoji.desc"),
        data: {
          assetLibrary: "onmyoji",
          selectedAsset: null,
        },
        icon: assetPreviewByLibrary.value.onmyoji || "",
      },
      {
        id: "onmyoji-skill-select",
        name: t("flow.components.onmyojiSkill.name"),
        type: "assetSelector",
        description: t("flow.components.onmyojiSkill.desc"),
        data: {
          assetLibrary: "onmyojiSkill",
          selectedAsset: null,
        },
        icon: assetPreviewByLibrary.value.onmyojiSkill || "",
      },
      {
        id: "hunling-select",
        name: t("flow.components.hunling.name"),
        type: "assetSelector",
        description: t("flow.components.hunling.desc"),
        data: {
          assetLibrary: "hunling",
          selectedAsset: null,
        },
        icon: assetPreviewByLibrary.value.hunling || "",
      },
    ],
  },
  {
    id: "other-game",
    title: t("flow.components.group.other"),
    components: [],
  },
]);

// 处理组件点击 - 可选：可直接创建节点
const handleComponentClick = (component) => {
  // 可选：实现点击直接添加节点到画布
};

const handleMouseDown = (e, component) => {
  e.preventDefault(); // 阻止文字选中
  const lf = getLogicFlowInstance(logicFlowScope);
  if (!lf) return;
  const nextProperties = {
    ...(component.data || {}),
  } as Record<string, unknown>;
  const sizeConfig = readNodeCreateSizeConfig();
  const resolvedSize = resolveCreateNodeSize(component.type, {
    assetLibrary: nextProperties.assetLibrary,
    config: sizeConfig,
  });
  if (component.type === "assetSelector") {
    Object.assign(
      nextProperties,
      buildAssetNodeCreateProperties(nextProperties, { config: sizeConfig }),
    );
  }
  if (resolvedSize) {
    nextProperties.width = resolvedSize.width;
    nextProperties.height = resolvedSize.height;
    const style =
      nextProperties.style &&
      typeof nextProperties.style === "object" &&
      !Array.isArray(nextProperties.style)
        ? (nextProperties.style as Record<string, unknown>)
        : {};
    nextProperties.style = {
      ...style,
      width: resolvedSize.width,
      height: resolvedSize.height,
    };
  }
  lf.dnd.startDrag({
    type: component.type,
    properties: nextProperties,
  });
};

const clampPanelWidth = (nextWidth: number) =>
  Math.max(MIN_PANEL_WIDTH, Math.min(MAX_PANEL_WIDTH, nextWidth));

const stopResize = () => {
  if (!isResizing.value) return;
  isResizing.value = false;
  window.removeEventListener("mousemove", handleResizeMouseMove);
  window.removeEventListener("mouseup", stopResize);
  document.body.style.cursor = prevBodyCursor;
  document.body.style.userSelect = prevBodyUserSelect;
};

const handleResizeMouseMove = (event: MouseEvent) => {
  if (!isResizing.value) return;
  const deltaX = event.clientX - resizeStartX;
  panelWidth.value = clampPanelWidth(resizeStartWidth + deltaX);
};

const handleResizeMouseDown = (event: MouseEvent) => {
  if (event.button !== 0) return;
  event.preventDefault();
  isResizing.value = true;
  resizeStartX = event.clientX;
  resizeStartWidth = panelWidth.value;
  prevBodyCursor = document.body.style.cursor;
  prevBodyUserSelect = document.body.style.userSelect;
  document.body.style.cursor = "col-resize";
  document.body.style.userSelect = "none";
  window.addEventListener("mousemove", handleResizeMouseMove);
  window.addEventListener("mouseup", stopResize);
};

onBeforeUnmount(() => {
  stopResize();
});
</script>

<template>
  <div
    class="components-panel onmyoji-flow-components"
    :class="{ 'is-resizing': isResizing }"
    :style="managedWidth ? { width: '100%' } : panelStyle"
  >
    <h2 class="components-heading">{{ t("flow.components.title") }}</h2>
    <div class="components-content">
      <div
        v-if="templateAuthoringEnabled"
        class="shelf-switch"
        role="group"
        :aria-label="t('flow.components.title')"
      >
        <button
          type="button"
          :aria-pressed="activeShelf === 'components'"
          @click="activeShelf = 'components'"
        >
          常规组件
        </button>
        <button
          type="button"
          :aria-pressed="activeShelf === 'templateFields'"
          @click="activeShelf = 'templateFields'"
        >
          阵容字段
        </button>
      </div>
      <template
        v-if="templateAuthoringEnabled && activeShelf === 'templateFields'"
      >
        <button
          v-if="previewTeamTemplate"
          class="flow-action preview-design"
          type="button"
          @click="previewTeamTemplate()"
        >
          试套当前画布
        </button>
        <TemplateFieldShelf @located="emit('located', $event)" />
      </template>
      <template v-else>
        <section
          v-for="group in componentGroups"
          v-show="group.components.length"
          :key="group.id"
          class="components-group"
        >
          <h3 class="group-title">{{ group.title }}</h3>
          <div class="components-list">
            <div
              v-for="component in group.components"
              :key="component.id"
              class="component-item"
              :title="component.description"
              :aria-label="component.description"
              @click="handleComponentClick(component)"
              @mousedown="(e) => handleMouseDown(e, component)"
            >
              <span class="component-icon" aria-hidden="true">
                <img
                  v-if="component.icon"
                  class="component-icon-image"
                  crossorigin="anonymous"
                  :src="component.icon"
                  alt=""
                  draggable="false"
                  loading="lazy"
                />
                <span v-else>+</span>
              </span>
              <span class="component-name">{{ component.name }}</span>
            </div>
          </div>
        </section>
      </template>
    </div>
    <div
      v-if="!managedWidth"
      class="resize-handle"
      role="separator"
      aria-orientation="vertical"
      :aria-valuemin="MIN_PANEL_WIDTH"
      :aria-valuemax="MAX_PANEL_WIDTH"
      :aria-valuenow="panelWidth"
      @mousedown="handleResizeMouseDown"
    ></div>
  </div>
</template>

<style scoped>
.components-panel {
  box-sizing: border-box;
  min-width: 220px;
  max-width: 420px;
  min-height: 0;
  position: relative;
  display: flex;
  flex: 0 0 auto;
  flex-direction: column;
  background: var(--el-bg-color);
  color: var(--el-text-color-primary);
  font-size: var(--flow-text, 13px);
}

.components-heading {
  box-sizing: border-box;
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  min-height: var(--flow-panel-head, 40px);
  margin: 0;
  padding: 0 12px;
  border-bottom: 1px solid var(--el-border-color-lighter);
  font-size: var(--flow-heading, 14px);
  font-weight: 600;
}

.components-content {
  min-height: 0;
  flex: 1 1 auto;
  overflow: auto;
  padding: 8px 12px 12px;
}

.shelf-switch {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 4px;
  margin-bottom: 12px;
}

.shelf-switch button,
.preview-design {
  min-height: var(--flow-control, 28px);
  padding: 4px 8px;
  border: 1px solid var(--el-border-color);
  border-radius: var(--flow-radius, 5px);
  background: var(--el-bg-color);
  color: var(--el-text-color-regular);
  font: inherit;
  cursor: pointer;
}

.shelf-switch button:hover {
  background: var(--el-fill-color-light);
}

.shelf-switch button[aria-pressed="true"] {
  border-color: var(--el-color-primary-light-5);
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
  font-weight: 600;
}

.preview-design {
  width: 100%;
  margin-bottom: 8px;
}

.components-panel button:focus-visible {
  outline: 2px solid var(--el-color-primary);
  outline-offset: -2px;
}

.components-group + .components-group {
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid var(--el-border-color-lighter);
}

.group-title {
  margin: 0 0 8px;
  font-size: inherit;
  font-weight: 600;
}

.components-list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 88px), 1fr));
  gap: 4px;
}

.component-item {
  box-sizing: border-box;
  display: flex;
  align-items: center;
  min-height: var(--flow-control, 28px);
  gap: 4px;
  padding: 4px;
  border: 1px solid var(--el-border-color);
  border-radius: var(--flow-radius, 5px);
  background: var(--el-bg-color);
  cursor: grab;
  user-select: none;
}

.component-item:hover {
  background: var(--el-color-primary-light-9);
  border-color: var(--el-color-primary-light-5);
}

.component-item:active {
  cursor: grabbing;
}

.component-icon {
  flex: 0 0 auto;
  width: 18px;
  height: 18px;
  display: grid;
  place-items: center;
  color: var(--el-text-color-secondary);
  border-radius: var(--flow-radius, 5px);
  overflow: hidden;
}

.component-icon-image {
  width: 100%;
  height: 100%;
  object-fit: contain;
}

.component-name {
  min-width: 0;
  line-height: 1.3;
  overflow-wrap: anywhere;
}

.resize-handle {
  position: absolute;
  inset: 0 -4px 0 auto;
  width: 8px;
  cursor: col-resize;
  z-index: 20;
}

.resize-handle::before {
  content: "";
  position: absolute;
  top: 0;
  bottom: 0;
  left: 50%;
  width: 2px;
  transform: translateX(-50%);
  background: var(--el-border-color-lighter);
}

.resize-handle:hover::before,
.components-panel.is-resizing .resize-handle::before {
  background: var(--el-color-primary);
}

@media (pointer: coarse) {
  .shelf-switch button,
  .preview-design,
  .component-item {
    min-height: 36px;
  }
}
</style>
