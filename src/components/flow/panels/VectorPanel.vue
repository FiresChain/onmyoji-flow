<script setup lang="ts">
import { computed, reactive, watch } from "vue";
import { getLogicFlowInstance, useLogicFlowScope } from "@/ts/useLogicFlow";
import { useSafeI18n } from "@/ts/useSafeI18n";

const props = defineProps<{ node: any }>();
const logicFlowScope = useLogicFlowScope();
const { t } = useSafeI18n();

const form = reactive({
  kind: "rect",
  tileWidth: 50,
  tileHeight: 50,
  fill: "#409EFF",
  stroke: "#303133",
  strokeWidth: 1,
  path: "",
  svgContent: "",
});

// 从节点同步数据
watch(
  () => props.node,
  (node) => {
    if (node?.properties?.vector) {
      Object.assign(form, node.properties.vector);
    }
  },
  { immediate: true, deep: true },
);

// 应用更改
const applyChanges = (partial: Record<string, any>) => {
  const lf = getLogicFlowInstance(logicFlowScope);
  if (!lf || !props.node) return;

  const currentVector = props.node.properties?.vector || {};
  lf.setProperties(props.node.id, {
    ...props.node.properties,
    vector: {
      ...currentVector,
      ...partial,
    },
  });
};

const kindOptions = computed(() => [
  { label: t("flow.vector.kind.rect"), value: "rect" },
  { label: t("flow.vector.kind.ellipse"), value: "ellipse" },
  { label: t("flow.vector.kind.polygon"), value: "polygon" },
  { label: t("flow.vector.kind.path"), value: "path" },
  { label: t("flow.vector.kind.svg"), value: "svg" },
  { label: t("flow.vector.kind.fancyFrame"), value: "fancyFrame" },
]);
</script>

<template>
  <section class="property-section">
    <h4 class="section-header">{{ t("flow.vector.title") }}</h4>

    <div class="property-item property-item--inline">
      <div class="property-label">{{ t("flow.vector.kind") }}</div>
      <el-select
        popper-class="onmyoji-flow-popper"
        v-model="form.kind"
        size="small"
        :aria-label="t('flow.vector.kind')"
        @change="() => applyChanges({ kind: form.kind })"
      >
        <el-option
          v-for="opt in kindOptions"
          :key="opt.value"
          :label="opt.label"
          :value="opt.value"
        />
      </el-select>
    </div>

    <div class="property-item">
      <div class="property-label">{{ t("flow.vector.tileSize") }}</div>
      <div class="property-pair">
        <el-input-number
          v-model="form.tileWidth"
          :aria-label="t('nodeSize.width')"
          :min="10"
          :max="500"
          size="small"
          controls-position="right"
          @change="() => applyChanges({ tileWidth: form.tileWidth })"
        />
        <span aria-hidden="true">×</span>
        <el-input-number
          v-model="form.tileHeight"
          :aria-label="t('nodeSize.height')"
          :min="10"
          :max="500"
          size="small"
          controls-position="right"
          @change="() => applyChanges({ tileHeight: form.tileHeight })"
        />
      </div>
    </div>

    <div class="property-item property-item--inline">
      <div class="property-label">{{ t("flow.vector.fill") }}</div>
      <el-color-picker
        popper-class="onmyoji-flow-popper"
        v-model="form.fill"
        size="small"
        :aria-label="t('flow.vector.fill')"
        @change="() => applyChanges({ fill: form.fill })"
      />
    </div>

    <div class="property-item property-item--inline">
      <div class="property-label">{{ t("flow.vector.stroke") }}</div>
      <el-color-picker
        popper-class="onmyoji-flow-popper"
        v-model="form.stroke"
        size="small"
        :aria-label="t('flow.vector.stroke')"
        @change="() => applyChanges({ stroke: form.stroke })"
      />
    </div>

    <div class="property-item property-item--inline">
      <div class="property-label">{{ t("flow.vector.strokeWidth") }}</div>
      <el-input-number
        v-model="form.strokeWidth"
        :aria-label="t('flow.vector.strokeWidth')"
        :min="0"
        :max="20"
        size="small"
        controls-position="right"
        @change="() => applyChanges({ strokeWidth: form.strokeWidth })"
      />
    </div>

    <div v-if="form.kind === 'path'" class="property-item">
      <div class="property-label">{{ t("flow.vector.pathData") }}</div>
      <el-input
        v-model="form.path"
        type="textarea"
        :rows="3"
        size="small"
        :aria-label="t('flow.vector.pathData')"
        :placeholder="t('flow.vector.pathPlaceholder')"
        @change="() => applyChanges({ path: form.path })"
      />
    </div>

    <div v-if="form.kind === 'svg'" class="property-item">
      <div class="property-label">{{ t("flow.vector.svgContent") }}</div>
      <el-input
        v-model="form.svgContent"
        type="textarea"
        :rows="5"
        size="small"
        :aria-label="t('flow.vector.svgContent')"
        :placeholder="t('flow.vector.svgPlaceholder')"
        @change="() => applyChanges({ svgContent: form.svgContent })"
      />
    </div>
  </section>
</template>
