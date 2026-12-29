<script setup lang="ts">
import type { ElementBinding } from "@/types/gameWorkspace";
import { computed } from "vue";
import { useDialogs } from "@/ts/useDialogs";
import { getLogicFlowInstance, useLogicFlowScope } from "@/ts/useLogicFlow";
import { getSelectorPreset } from "@/configs/selectorPresets";
import type { SelectorConfig } from "@/types/selector";
import {
  resolveAssetUrl,
  resolveAssetUrlsInDataSource,
} from "@/utils/assetUrl";
import { deleteCustomAsset, listCustomAssets } from "@/utils/customAssets";
import { changedSoulCaption } from "@/utils/guideInlineAssets";
import { normalizeSelectedAssetRecord } from "@/utils/graphSchema";
import { useSafeI18n } from "@/ts/useSafeI18n";
import {
  readNodeCreateSizeConfig,
  resolveAssetThemeConfig,
  resolveAssetThemeEnabled,
} from "@/utils/nodeCreateSizeConfig";

const props = defineProps<{
  node: any;
  binding?: ElementBinding;
}>();

const { openGenericSelector } = useDialogs();
const logicFlowScope = useLogicFlowScope();
const { t, getLocale } = useSafeI18n();

const currentLibrary = computed(
  () => props.node.properties?.assetLibrary || "shikigami",
);

const currentAsset = computed(() => {
  return props.node.properties?.selectedAsset || { name: "未选择" };
});

const nameVisible = computed(() => {
  const config = readNodeCreateSizeConfig();
  if (!resolveAssetThemeEnabled({ config })) {
    const rawDisabled = props.node.properties?.assetName?.visible;
    return rawDisabled === true;
  }
  const themeDefault = resolveAssetThemeConfig({
    config,
    assetLibrary: currentLibrary.value,
  }).name.show;
  const raw = props.node.properties?.assetName?.visible;
  return raw == null ? themeDefault : raw !== false;
});

const handleToggleNameVisible = (nextVisible: boolean) => {
  const lf = getLogicFlowInstance(logicFlowScope);
  const node = props.node;
  if (!lf || !node) return;
  const currentAssetName = node.properties?.assetName || {};
  lf.setProperties(node.id, {
    ...node.properties,
    assetName: {
      ...currentAssetName,
      visible: nextVisible,
    },
  });
};

const handleOpenSelector = () => {
  const lf = getLogicFlowInstance(logicFlowScope);
  const node = props.node;
  if (!lf || !node) return;

  const owner = lf.getNodeModelById(node.id);
  const library = currentLibrary.value;
  const preset = getSelectorPreset(library, {
    locale: getLocale(),
    t,
  });

  if (!preset) {
    console.error("未找到资产库配置:", library);
    return;
  }

  const imageField = preset.itemRender.imageField;
  const selectedAsset = node.properties?.selectedAsset || null;
  const normalizedSelectedAssetRecord = normalizeSelectedAssetRecord(
    selectedAsset,
    library,
  );
  const normalizedSelectedAsset = normalizedSelectedAssetRecord
    ? {
        ...normalizedSelectedAssetRecord,
        [imageField]: resolveAssetUrl((selectedAsset as any)?.[imageField]),
      }
    : null;

  const customAssets = listCustomAssets(library);
  const mergedDataSource = [...(preset.dataSource as any[]), ...customAssets];
  const mergedGroups = [
    ...preset.groups,
    {
      label: t("selector.group.custom"),
      name: "__CUSTOM__",
      filter: (item: any) => !!item?.__userAsset,
    },
  ];

  const config: SelectorConfig = {
    ...preset,
    groups: mergedGroups,
    dataSource: resolveAssetUrlsInDataSource(mergedDataSource, imageField),
    currentItem: normalizedSelectedAsset,
    assetLibrary: library,
    allowUserAssetUpload: true,
    onDeleteUserAsset: (item: any) => {
      deleteCustomAsset(library, item);
    },
    onUserAssetUploaded: () => {
      // 上传后的数据刷新由选择器内部完成，这里保留扩展钩子。
    },
  };

  openGenericSelector(config, (selectedItem) => {
    if (lf.getNodeModelById(node.id) !== owner) return;
    const normalizedSelectedRecord = normalizeSelectedAssetRecord(
      selectedItem,
      library,
    );
    const normalizedSelected = normalizedSelectedRecord
      ? {
          ...normalizedSelectedRecord,
          [imageField]: resolveAssetUrl((selectedItem as any)?.[imageField]),
        }
      : null;

    const match =
      node.properties.meta?.independentContent !== true &&
      library === "yuhun" &&
      node.properties.meta?.longSection === "builds"
        ? node.id.match(/^(dojo_.+_(?:sets|twoPiece))_icon_(\d+)$/)
        : null;
    const label = match && lf.getNodeModelById(match[1]);
    const caption =
      label &&
      label.properties.meta?.independentContent !== true &&
      changedSoulCaption(
        label.properties.text,
        Number(match[2]),
        normalizedSelectedAssetRecord,
        String(selectedItem?.name ?? ""),
      );
    lf.setProperties(node.id, {
      ...node.properties,
      selectedAsset: normalizedSelected,
      assetLibrary: library,
    });
    if (caption) lf.setProperties(label.id, { text: caption });
  });
};
</script>

<template>
  <div>
    <div class="property-item">
      <div class="property-label">{{ t("assetPanel.current") }}</div>
      <div class="asset-selection">
        <span class="asset-name" :title="currentAsset.name">
          {{ currentAsset.name }}
        </span>
        <el-button
          v-if="binding?.assetAction"
          class="flow-action asset-pick"
          size="small"
          @click="binding.assetAction.pick()"
          >{{ binding.assetAction.label }}</el-button
        >
        <el-button
          v-else-if="!binding"
          class="flow-action asset-pick"
          size="small"
          @click="handleOpenSelector"
        >
          {{ t("assetPanel.pick") }}
        </el-button>
      </div>
    </div>

    <div v-if="!binding" class="property-item property-item--inline">
      <div class="property-label">{{ t("assetPanel.nameVisible") }}</div>
      <el-switch
        :model-value="nameVisible"
        :aria-label="t('assetPanel.nameVisible')"
        @change="(value: unknown) => handleToggleNameVisible(value !== false)"
      />
    </div>
  </div>
</template>

<style scoped>
.asset-selection {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-width: 0;
}

.asset-pick {
  flex: none;
}

.asset-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
