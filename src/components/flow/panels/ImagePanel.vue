<script setup lang="ts">
import { computed, reactive, watch } from "vue";
import { getLogicFlowInstance, useLogicFlowScope } from "@/ts/useLogicFlow";
import { normalizeNodeStyle } from "@/ts/nodeStyle";
import { IMAGE_EFFECTS, type ImageEffect } from "@/ts/schema";
import { useSafeI18n } from "@/ts/useSafeI18n";

type FitMode = "contain" | "cover" | "fill";
type ImageDisplayEffect = "plain" | ImageEffect;

const props = defineProps<{
  node: any;
}>();
const logicFlowScope = useLogicFlowScope();
const { t } = useSafeI18n();
const isTeamQr = computed(
  () => props.node?.properties?.templateBinding?.kind === "teamQr",
);

type ImageForm = {
  url: string;
  fit: FitMode;
  effect: ImageDisplayEffect;
  width: number;
  height: number;
};

const imageForm = reactive<ImageForm>({
  url: "",
  fit: "contain",
  effect: "plain",
  width: 180,
  height: 120,
});

const parseNumber = (value: any, fallback: number) => {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
};

const getImageProps = (node?: any): ImageForm => {
  const props = node?.properties ?? {};
  const style = normalizeNodeStyle(props.style, {
    width: props.width ?? node?.width,
    height: props.height ?? node?.height,
  });
  return {
    url: props.image?.url ?? props.url ?? "",
    fit: (props.image?.fit ?? props.fit ?? "contain") as FitMode,
    effect:
      IMAGE_EFFECTS.find((value) => value === props.image?.effect) ?? "plain",
    width: parseNumber(style.width, 180),
    height: parseNumber(style.height, 120),
  };
};

watch(
  () => props.node,
  (node) => {
    if (!node) {
      imageForm.url = "";
      imageForm.fit = "contain";
      imageForm.effect = "plain";
      imageForm.width = 180;
      imageForm.height = 120;
      return;
    }
    const next = getImageProps(node);
    imageForm.url = next.url || "";
    imageForm.fit = next.fit;
    imageForm.effect = next.effect;
    imageForm.width = next.width;
    imageForm.height = next.height;
  },
  { immediate: true, deep: true },
);

const applyImageChanges = (partial: Partial<ImageForm>) => {
  const lf = getLogicFlowInstance(logicFlowScope);
  const node = props.node;
  if (!lf || !node) return;

  const baseProps = node.properties || {};
  const merged = { ...getImageProps(node), ...partial };
  const { effect, ...settings } = merged;
  const currentStyle = normalizeNodeStyle(baseProps.style, {
    width: baseProps.width ?? node.width,
    height: baseProps.height ?? node.height,
  });
  const nextStyle = normalizeNodeStyle(
    { ...currentStyle, width: merged.width, height: merged.height },
    { width: merged.width, height: merged.height },
  );

  const image = { ...baseProps.image, url: settings.url, fit: settings.fit };
  if (partial.effect !== undefined) {
    if (effect === "plain") delete image.effect;
    else image.effect = effect;
  }

  const nextProps = {
    ...baseProps,
    ...settings,
    style: nextStyle,
    width: nextStyle.width,
    height: nextStyle.height,
    image,
  };

  Object.assign(imageForm, merged);
  lf.setProperties(node.id, nextProps);
};

const handleImageUpload = (e: Event) => {
  const input = e.target as HTMLInputElement;
  const file = input?.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (evt) => {
    const result = evt.target?.result as string;
    if (result) {
      applyImageChanges({ url: result });
    }
    if (input) input.value = "";
  };
  reader.readAsDataURL(file);
};

const handleImageUrlChange = () => {
  applyImageChanges({ url: imageForm.url });
};

const handleSizeChange = () => {
  applyImageChanges({ width: imageForm.width, height: imageForm.height });
};

const handleFitChange = (val: FitMode) => {
  applyImageChanges({ fit: val });
};

const handleEffectChange = (effect: ImageDisplayEffect) => {
  applyImageChanges({ effect });
};
</script>

<template>
  <section class="property-section">
    <h4 class="section-header">{{ t("flow.image.title") }}</h4>

    <div class="property-item">
      <div class="property-label">{{ t("flow.image.url") }}</div>
      <el-input
        v-model="imageForm.url"
        size="small"
        :aria-label="t('flow.image.url')"
        :placeholder="t('flow.image.urlPlaceholder')"
        @change="handleImageUrlChange"
      />
    </div>

    <div class="property-item">
      <div class="property-label">{{ t("flow.image.upload") }}</div>
      <input
        class="upload-input"
        type="file"
        accept="image/*"
        :aria-label="t('flow.image.upload')"
        @change="handleImageUpload"
      />
    </div>

    <label class="property-item property-item--inline">
      <span class="property-label">{{ t("flow.image.fit") }}</span>
      <el-select
        popper-class="onmyoji-flow-popper"
        v-model="imageForm.fit"
        size="small"
        @change="handleFitChange"
      >
        <el-option :label="t('flow.image.fit.contain')" value="contain" />
        <el-option :label="t('flow.image.fit.cover')" value="cover" />
        <el-option :label="t('flow.image.fit.fill')" value="fill" />
      </el-select>
    </label>

    <div v-if="!isTeamQr" class="property-item property-item--inline">
      <div class="property-label">{{ t("flow.image.effect") }}</div>
      <el-select
        :model-value="imageForm.effect"
        :aria-label="t('flow.image.effect')"
        popper-class="onmyoji-flow-popper"
        size="small"
        @change="handleEffectChange"
      >
        <el-option :label="t('flow.image.effect.plain')" value="plain" />
        <el-option
          v-for="effect in IMAGE_EFFECTS"
          :key="effect"
          :label="t(`flow.image.effect.${effect}`)"
          :value="effect"
        />
      </el-select>
    </div>

    <div class="property-item">
      <div class="property-label">{{ t("flow.image.size") }}</div>
      <div class="property-pair">
        <el-input-number
          v-model="imageForm.width"
          :aria-label="t('nodeSize.width')"
          :min="40"
          :max="4096"
          size="small"
          controls-position="right"
          @change="handleSizeChange"
        />
        <span aria-hidden="true">×</span>
        <el-input-number
          v-model="imageForm.height"
          :aria-label="t('nodeSize.height')"
          :min="40"
          :max="4096"
          size="small"
          controls-position="right"
          @change="handleSizeChange"
        />
      </div>
    </div>

    <div v-if="imageForm.url" class="property-item">
      <div class="property-label">{{ t("flow.image.preview") }}</div>
      <div class="image-preview">
        <img :src="imageForm.url" :alt="t('flow.image.previewAlt')" />
      </div>
    </div>
  </section>
</template>

<style scoped>
.upload-input {
  width: 100%;
  min-width: 0;
  color: var(--el-text-color-regular, #606266);
  font: inherit;
}

.upload-input::file-selector-button {
  height: var(--flow-control, 28px);
  margin-inline-end: 8px;
  padding-inline: 8px;
  border: 1px solid var(--el-border-color, #dcdfe6);
  border-radius: var(--flow-radius, 5px);
  background: var(--el-fill-color-blank, #fff);
  color: var(--el-text-color-primary, #303133);
  font: inherit;
  cursor: pointer;
}

.image-preview {
  border: 1px solid var(--el-border-color-light, #ebeef5);
  border-radius: var(--flow-radius, 5px);
  padding: 4px;
  background: var(--el-fill-color-light, #f5f7fa);
}

.image-preview img {
  max-width: 100%;
  max-height: 140px;
  display: block;
  margin: 0 auto;
}
</style>
