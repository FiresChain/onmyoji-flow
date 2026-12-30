<template>
  <el-dialog
    class="onmyoji-flow-dialog asset-selector-dialog"
    width="min(800px, calc(100vw - 32px))"
    v-model="show"
    :title="config.title"
  >
    <span v-if="config.currentItem">
      {{ t("selector.currentSelection") }}：{{
        config.currentItem[config.itemRender.labelField]
      }}
    </span>

    <div v-if="config.allowUserAssetUpload" class="user-asset-actions">
      <input
        ref="uploadInputRef"
        type="file"
        accept="image/*"
        class="hidden-input"
        @change="handleUploadAsset"
      />
      <el-button class="flow-action" size="small" @click="triggerUpload">
        {{ t("selector.uploadMine") }}
      </el-button>
    </div>

    <div v-if="config.searchable !== false" class="selector-search">
      <slot name="search">
        <el-input
          v-model="searchText"
          clearable
          :placeholder="t('selector.searchPlaceholder')"
        />
      </slot>
    </div>

    <el-tabs
      v-model="activeTab"
      type="card"
      :class="{ 'single-group': !featuredLabel && config.groups.length === 1 }"
    >
      <el-tab-pane v-if="featuredLabel" name="featured" :label="featuredLabel">
        <slot
          v-if="activeTab === 'featured'"
          name="featured"
          :show-all="showAll"
        />
      </el-tab-pane>
      <el-tab-pane
        v-for="group in config.groups"
        :key="group.name"
        :label="group.label"
        :name="group.name"
      >
        <div
          v-if="activeTab === group.name"
          class="selector-grid"
          :style="{ '--asset-size': imageSize + 'px' }"
        >
          <slot
            v-if="featuredLabel && group.name === 'ALL'"
            name="featured"
            :inline="true"
            :show-all="showAll"
          />
          <div
            v-for="(item, index) in filteredItems(group)"
            :key="getItemKey(item, index)"
            class="selector-cell"
          >
            <button
              type="button"
              class="selector-button"
              :aria-pressed="!hasCurrentBuild && isCurrent(item)"
              @click="handleSelect(item)"
            >
              <img
                class="selector-image-frame"
                crossorigin="anonymous"
                :src="getItemImageUrl(item)"
                alt=""
                loading="lazy"
                draggable="false"
              />
              <span>{{ item[config.itemRender.labelField] }}</span>
            </button>
            <el-button
              v-if="item.__userAsset"
              type="danger"
              text
              size="small"
              @click.stop="removeUserAsset(item)"
            >
              {{ t("selector.delete") }}
            </el-button>
          </div>
          <span class="selector-empty">{{ t("selector.empty") }}</span>
        </div>
      </el-tab-pane>
    </el-tabs>
  </el-dialog>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted, onBeforeUnmount } from "vue";
import type { SelectorConfig, GroupConfig } from "@/types/selector";
import { resolveAssetUrl } from "@/utils/assetUrl";
import { buildSelectorItemKey } from "@/utils/selectorItemKey";
import { useSafeI18n } from "@/ts/useSafeI18n";
import {
  createCustomAssetFromFile,
  listCustomAssets,
  subscribeCustomAssetStore,
} from "@/utils/customAssets";

const props = defineProps<{
  config: SelectorConfig;
  featuredLabel?: string;
  hasCurrentBuild?: boolean;
  modelValue: boolean;
}>();

const emit = defineEmits<{
  "update:modelValue": [value: boolean];
  select: [item: any];
}>();
const { t } = useSafeI18n();

const show = computed({
  get: () => props.modelValue,
  set: (value) => emit("update:modelValue", value),
});

const searchText = defineModel<string>("search", { default: "" });
const activeTab = ref(props.featuredLabel ? "featured" : "ALL");
function showAll() {
  activeTab.value = "ALL";
}
watch(searchText, (query) => {
  if (activeTab.value === "featured" && query.trim()) showAll();
});
const imageSize = computed(() => props.config.itemRender.imageSize || 100);
const imageField = computed(() => props.config.itemRender.imageField);
const uploadInputRef = ref<HTMLInputElement | null>(null);
const dataSource = ref<any[]>([]);
let unsubscribeCustomAssets: (() => void) | null = null;

const refreshDataSource = () => {
  const source = Array.isArray(props.config.dataSource)
    ? props.config.dataSource
    : [];
  const staticAssets = source.filter((item) => !item?.__userAsset);
  const library = props.config.assetLibrary;
  if (!library) {
    dataSource.value = [...source];
    return;
  }
  const customAssets = listCustomAssets(library);
  dataSource.value = [...staticAssets, ...customAssets];
};

watch(
  () => [props.config.dataSource, props.config.assetLibrary],
  () => {
    refreshDataSource();
  },
  { immediate: true, deep: true },
);

watch(
  () => props.modelValue,
  (visible) => {
    if (visible) {
      refreshDataSource();
    }
  },
);

onMounted(() => {
  unsubscribeCustomAssets = subscribeCustomAssetStore(() => {
    if (props.modelValue) {
      refreshDataSource();
    }
  });
});

onBeforeUnmount(() => {
  unsubscribeCustomAssets?.();
  unsubscribeCustomAssets = null;
});

// 过滤逻辑
const filteredItems = (group: GroupConfig) => {
  let items = dataSource.value;

  // 分组过滤
  if (group.name !== "ALL") {
    if (group.filter) {
      items = items.filter(group.filter);
    } else if (!props.config.groupField) {
      items = [];
    } else {
      items = items.filter(
        (item) =>
          item[props.config.groupField]?.toLowerCase() ===
          group.name.toLowerCase(),
      );
    }
  }

  // 搜索过滤
  if (searchText.value.trim()) {
    const searchFields = props.config.searchFields || [
      props.config.itemRender.labelField,
    ];
    items = items.filter((item) =>
      searchFields.some((field) =>
        item[field]
          ?.toLowerCase()
          .includes(searchText.value.trim().toLowerCase()),
      ),
    );
  }

  return items;
};

const isCurrent = (item: any) => {
  const current = props.config.currentItem;
  if (!current) return false;
  const key = props.config.itemKeyField;
  if (key && current[key] != null)
    return String(current[key]) === String(item[key]);
  const label = props.config.itemRender.labelField;
  return current[label] === item[label];
};

const handleSelect = (item: any) => {
  const field = imageField.value;
  const normalizedItem = {
    ...item,
    [field]: resolveAssetUrl(item?.[field]),
  };
  emit("select", normalizedItem);
  searchText.value = "";
  activeTab.value = "ALL";
};

const getItemImageUrl = (item: any) =>
  resolveAssetUrl(item?.[imageField.value]) as string;

const getItemKey = (item: any, index: number) => {
  return buildSelectorItemKey(item, index, props.config);
};

const triggerUpload = () => {
  uploadInputRef.value?.click();
};

const handleUploadAsset = async (event: Event) => {
  const target = event.target as HTMLInputElement | null;
  const file = target?.files?.[0];
  if (!file || !props.config.assetLibrary) {
    if (target) {
      target.value = "";
    }
    return;
  }

  try {
    const createdAsset = await createCustomAssetFromFile(
      props.config.assetLibrary,
      file,
    );
    props.config.onUserAssetUploaded?.(createdAsset);
    refreshDataSource();
  } finally {
    if (target) {
      target.value = "";
    }
  }
};

const removeUserAsset = (item: any) => {
  props.config.onDeleteUserAsset?.(item);
  refreshDataSource();
};
</script>

<style scoped>
.user-asset-actions {
  display: flex;
  align-items: center;
  margin-bottom: 10px;
}

.hidden-input {
  display: none;
}

.selector-search {
  margin-block: 10px 12px;
}
.single-group :deep(.el-tabs__header) {
  display: none;
}
.selector-grid {
  max-height: min(540px, 56dvh);
  overflow-y: auto;
  overscroll-behavior: contain;
  display: grid;
  grid-template-columns: repeat(
    auto-fill,
    minmax(calc(var(--asset-size) + 18px), 1fr)
  );
  gap: 6px;
  padding: 3px;
}
.selector-cell {
  display: grid;
  justify-items: center;
}
.selector-button {
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 5px;
  border: 1px solid transparent;
  border-radius: 8px;
  background: transparent;
  color: var(--el-text-color-primary);
  padding: 7px 3px;
  font: inherit;
  font-size: 13px;
  cursor: pointer;
  overflow-wrap: anywhere;
}
.selector-button:hover,
.selector-button:focus-visible,
.selector-button[aria-pressed="true"] {
  color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
  border-color: var(--el-color-primary);
}
.selector-image-frame {
  width: var(--asset-size);
  height: var(--asset-size);
  object-fit: contain;
}
.selector-empty {
  display: none;
}
.selector-empty:only-child {
  display: block;
  grid-column: 1 / -1;
  text-align: center;
  padding-block: 28px;
  color: var(--el-text-color-secondary);
}
</style>
