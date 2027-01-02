<script setup lang="ts">
import { computed, ref } from "vue";
import { useThemeSource } from "@/utils/themeTransfer";
import { IMAGE_EFFECTS, type ImageEffect } from "@/ts/schema";
import { useNodeAppearance } from "@/ts/useNodeAppearance";
import { useSafeI18n } from "@/ts/useSafeI18n";
import { authorAvatarId, coverImageId } from "@/utils/longSectionCanvas";
import ImageAtmosphere from "./ImageAtmosphere.vue";

type FitMode = "contain" | "cover" | "fill";

const isLongCover = ref(false);
const isAuthorAvatar = ref(false);
const isTeamQr = ref(false);
const isPvpOrnament = ref(false);
const nodeId = ref<string>();
// The stable slot id also identifies frames in existing workspaces.
const isPortraitFrame = computed(
  () => isPvpOrnament.value && /_page_ringArt\d+$/.test(nodeId.value ?? ""),
);
const mirrored = ref(false);
const imageUrl = ref("");
const displayUrl = useThemeSource(imageUrl);
const fit = ref<FitMode>("contain");
const effect = ref<ImageEffect>();
const { t } = useSafeI18n();

const { containerStyle } = useNodeAppearance({
  onPropsChange(props, node) {
    nodeId.value = node?.id;
    isLongCover.value = node?.id === coverImageId;
    isAuthorAvatar.value = node?.id === authorAvatarId;
    isTeamQr.value = props.templateBinding?.kind === "teamQr";
    isPvpOrnament.value = !!props.meta?.pvpOrnament;
    mirrored.value = props.meta?.pvpOrnament === "mirror";
    imageUrl.value = props.image?.url ?? props.url ?? "";
    fit.value = props.image?.fit ?? props.fit ?? "contain";
    effect.value = isTeamQr.value
      ? undefined
      : IMAGE_EFFECTS.find((value) => value === props.image?.effect);
  },
});

const imageStyle = computed(() =>
  effect.value
    ? {
        ...containerStyle.value,
        // LogicFlow already applies the layer opacity on the foreignObject.
        opacity: isPvpOrnament.value ? undefined : containerStyle.value.opacity,
        background: "transparent",
        borderWidth: 0,
        boxShadow: "none",
      }
    : containerStyle.value,
);
</script>

<template>
  <div
    class="image-node"
    :class="{
      'long-cover': isLongCover,
      'author-avatar': isAuthorAvatar,
      'team-qr': isTeamQr,
      'illustrated-image': effect,
      'pvp-ornament': isPvpOrnament,
      'portrait-frame': isPortraitFrame,
    }"
    :style="imageStyle"
  >
    <div class="image-wrapper">
      <img
        v-if="imageUrl"
        :snapshot-owner-id.camel.prop="nodeId"
        :src="displayUrl"
        :data-loading-src="!displayUrl ? imageUrl : undefined"
        :alt="t('flow.imageNode.alt')"
        :style="{
          objectFit: fit,
          transform: mirrored ? 'scaleX(-1)' : undefined,
        }"
        draggable="false"
      />
      <div v-else-if="isTeamQr" class="placeholder">导入后生成阵容二维码</div>
      <div v-else class="placeholder">
        <div class="placeholder-text">
          {{ t("flow.imageNode.placeholder") }}
        </div>
        <div class="placeholder-hint">{{ t("flow.imageNode.hint") }}</div>
      </div>
      <ImageAtmosphere
        v-if="imageUrl && effect && effect !== 'still'"
        :key="effect"
        :effect="effect"
      />
      <svg
        v-if="isPortraitFrame"
        class="frame-hit"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <circle
          cx="50"
          cy="50"
          r="40"
          fill="none"
          stroke="none"
          stroke-width="10"
        />
      </svg>
    </div>
  </div>
</template>

<style scoped>
/* The registry wrapper otherwise follows the image’s intrinsic aspect ratio. */
:global(
  .custom-vue-node-content:has(
    > .image-node:is(.long-cover, .author-avatar, .pvp-ornament)
  )
) {
  height: 100%;
}

.image-node {
  width: 100%;
  height: 100%;
  min-width: 150px;
  min-height: 120px;
  border: 1px solid #dcdfe6;
  border-radius: 6px;
  background: #fff;
  overflow: hidden;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
  display: flex;
}

.team-qr {
  box-sizing: border-box;
  min-width: 0;
  min-height: 0;
}
.team-qr .image-wrapper {
  min-width: 0;
  min-height: 0;
  background: white;
}
.image-wrapper {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #f8fafc;
}

.illustrated-image,
.illustrated-image .image-wrapper {
  min-width: 0;
  min-height: 0;
}
.illustrated-image .image-wrapper {
  position: relative;
  background: transparent;
}

.image-wrapper img {
  width: 100%;
  height: 100%;
}

/* Let the portrait receive native clicks and drags through the hollow center.
   The portrait radius is 1 / (4 × 0.72) of the frame width (about 35%). */
:global(.lf-canvas-overlay foreignObject:has(.image-node.portrait-frame)) {
  pointer-events: none;
}
.portrait-frame .image-wrapper {
  position: relative;
}
.frame-hit {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}
.frame-hit circle {
  pointer-events: stroke;
}

.placeholder {
  color: #909399;
  text-align: center;
  line-height: 1.4;
  padding: 12px;
}

.placeholder-text {
  font-weight: 600;
  margin-bottom: 4px;
}

.placeholder-hint {
  font-size: 12px;
}
</style>
