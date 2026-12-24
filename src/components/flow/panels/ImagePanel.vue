<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, watch } from "vue";
import { getLogicFlowInstance, useLogicFlowScope } from "@/ts/useLogicFlow";
import { IMAGE_EFFECTS, type ImageEffect } from "@/ts/schema";
import { useSafeI18n } from "@/ts/useSafeI18n";
import { useGlobalMessage } from "@/ts/useGlobalMessage";
import {
  authorAvatarId,
  coverChangedEvent,
  coverImageId,
  isDojoCover,
} from "@/utils/longSectionCanvas";
import { preparePastedImage, readImageDataUrl } from "@/utils/pastedImageNode";
import {
  pastedTeamImages,
  readClipboardImages,
} from "@/utils/teamCodeClipboard";

type FitMode = "contain" | "cover" | "fill";
type ImageDisplayEffect = "plain" | ImageEffect;

const props = defineProps<{
  node: any;
}>();
const logicFlowScope = useLogicFlowScope();
const { t } = useSafeI18n();
const { showMessage } = useGlobalMessage();
const isTeamQr = computed(
  () => props.node?.properties?.templateBinding?.kind === "teamQr",
);
const isAvatar = computed(
  () => props.node?.id === authorAvatarId && !isTeamQr.value,
);
const isLongImage = computed(
  () => isAvatar.value || (props.node?.id === coverImageId && !isTeamQr.value),
);
const urlLabel = computed(() =>
  t(isAvatar.value ? "flow.image.authorAvatarUrl" : "flow.image.url"),
);
const upload = ref<HTMLInputElement>();
const processing = ref(false);
let request = 0;
function cancelUpload() {
  request++;
  processing.value = false;
}
watch(() => props.node?.id, cancelUpload, { flush: "sync" });
onBeforeUnmount(cancelUpload);

type ImageForm = {
  url: string;
  fit: FitMode;
  effect: ImageDisplayEffect;
};

const imageForm = reactive<ImageForm>({
  url: "",
  fit: "contain",
  effect: "plain",
});
const embeddedImage = computed(
  () => isLongImage.value && imageForm.url.startsWith("data:image/"),
);
const urlPlaceholder = computed(() => {
  if (!embeddedImage.value) return t("flow.image.urlPlaceholder");
  return t(isAvatar.value ? "flow.image.localAvatar" : "flow.image.localCover");
});
const urlInput = computed({
  get: () => (embeddedImage.value ? "" : imageForm.url),
  set: (value: string) => {
    imageForm.url = value;
  },
});

const getImageProps = (props: any = {}): ImageForm => {
  return {
    url: props.image?.url ?? props.url ?? "",
    fit: (props.image?.fit ?? props.fit ?? "contain") as FitMode,
    effect:
      IMAGE_EFFECTS.find((value) => value === props.image?.effect) ?? "plain",
  };
};

watch(
  () => props.node,
  (node) => {
    Object.assign(imageForm, getImageProps(node?.properties));
  },
  { immediate: true, deep: true },
);

const applyImageChanges = (partial: Partial<ImageForm>) => {
  const lf = getLogicFlowInstance(logicFlowScope);
  const node = props.node;
  if (!lf || !node) return;

  const model = lf.getNodeModelById?.(node.id);
  const baseProps = model?.getProperties() ?? node.properties ?? {};
  const merged = { ...getImageProps(baseProps), ...partial };
  const { effect, ...settings } = merged;

  const image = { ...baseProps.image, url: settings.url, fit: settings.fit };
  if (partial.effect !== undefined) {
    if (effect === "plain") delete image.effect;
    else image.effect = effect;
  }

  const nextProps = {
    ...baseProps,
    ...(isLongImage.value ? {} : settings),
    ...(isDojoCover(node.id, baseProps.meta) &&
      partial.url !== undefined && {
        meta: { ...baseProps.meta, fixedCover: true },
      }),
    image,
  };

  Object.assign(imageForm, merged);
  lf.setProperties(node.id, nextProps);
  if (isLongImage.value && model)
    lf.graphModel.eventCenter.emit(coverChangedEvent, { model });
};

async function replaceImage(input?: File[]) {
  const lf = getLogicFlowInstance(logicFlowScope);
  const id = props.node?.id;
  const model = id && lf?.getNodeModelById(id);
  if (!lf || !model || (!input && !isLongImage.value)) return;
  const usePastedImage = isLongImage.value;
  const token = ++request;
  const valid = () =>
    token === request &&
    props.node?.id === id &&
    getLogicFlowInstance(logicFlowScope) === lf &&
    lf.getNodeModelById(id) === model;
  processing.value = true;
  try {
    const files = input ?? (await readClipboardImages());
    if (!valid()) return;
    if (files.length !== 1) {
      showMessage(
        "warning",
        t(
          isAvatar.value ? "flow.image.singleAvatar" : "flow.image.singleCover",
        ),
      );
      return;
    }
    const url = usePastedImage
      ? (await preparePastedImage(files[0])).url
      : await readImageDataUrl(files[0]);
    if (valid()) applyImageChanges({ url });
  } catch {
    if (valid())
      showMessage(
        "error",
        t(input ? "flow.image.readFailed" : "flow.image.pasteFailed"),
      );
  } finally {
    if (token === request) processing.value = false;
  }
}
function handleImageUpload(e: Event) {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (file) void replaceImage([file]);
}
function pasteImage(e: ClipboardEvent) {
  if (!isLongImage.value || !e.clipboardData || e.defaultPrevented) return;
  const files = pastedTeamImages(e.clipboardData);
  if (!files.length) return;
  e.preventDefault();
  void replaceImage(files);
}

const handleImageUrlChange = () => {
  cancelUpload();
  applyImageChanges({ url: imageForm.url });
};

const handleFitChange = (val: FitMode) => {
  applyImageChanges({ fit: val });
};

const handleEffectChange = (effect: ImageDisplayEffect) => {
  applyImageChanges({ effect });
};
</script>

<template>
  <section class="property-section" @paste="pasteImage">
    <h4 class="section-header">
      {{ t(isAvatar ? "flow.image.authorAvatar" : "flow.image.title") }}
    </h4>

    <div class="property-item">
      <div class="property-label">{{ urlLabel }}</div>
      <el-input
        v-model="urlInput"
        size="small"
        :aria-label="urlLabel"
        :placeholder="urlPlaceholder"
        @change="handleImageUrlChange"
      />
    </div>

    <div class="property-item">
      <div class="property-label">
        {{
          t(
            isAvatar
              ? "flow.image.avatarFile"
              : isLongImage
                ? "flow.image.replaceCover"
                : "flow.image.upload",
          )
        }}
      </div>
      <input
        ref="upload"
        :hidden="isLongImage"
        class="upload-input flow-action-file"
        type="file"
        accept="image/*"
        :aria-label="
          t(isAvatar ? 'flow.image.avatarFile' : 'flow.image.upload')
        "
        @change="handleImageUpload"
      />
      <div v-if="isLongImage" class="image-source-actions">
        <el-button
          size="small"
          class="flow-action"
          :disabled="processing"
          @click="upload?.click()"
          >{{
            t(isAvatar ? "flow.image.chooseAvatar" : "flow.image.chooseCover")
          }}</el-button
        >
        <el-button
          size="small"
          :disabled="processing"
          @click="replaceImage()"
          >{{
            t(isAvatar ? "flow.image.pasteAvatar" : "flow.image.pasteCover")
          }}</el-button
        >
      </div>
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

    <div
      v-if="!isTeamQr && !isAvatar"
      class="property-item property-item--inline"
    >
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

    <div v-if="imageForm.url" class="property-item">
      <div class="property-label">{{ t("flow.image.preview") }}</div>
      <div class="image-preview">
        <img :src="imageForm.url" :alt="t('flow.image.previewAlt')" />
      </div>
    </div>
  </section>
</template>

<style scoped>
.image-source-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.image-source-actions .el-button {
  margin: 0;
}
.upload-input[hidden] {
  display: none;
}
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
  border: 1px solid transparent;
  border-radius: var(--flow-radius, 5px);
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
