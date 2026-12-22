<script setup lang="ts">
import { computed, ref } from "vue";
import { Close } from "@element-plus/icons-vue";
import { ElButton } from "element-plus";
import FormationAssetPicker from "@/components/common/FormationAssetPicker.vue";
import type { DisplayAssetRecord } from "@/configs/assetCatalog";
import { resolveAssetUrl } from "@/utils/assetUrl";

const props = defineProps<{
  modelValue: number[];
  library: "yuhun" | "onmyojiSkill";
  items: DisplayAssetRecord[];
  label: string;
  action: string;
  placeholder?: string;
  placeholderAvatar?: string;
  getId?: (item: DisplayAssetRecord) => number;
  canAdd?: (item: DisplayAssetRecord) => boolean;
  legacyText?: string;
  textLabel?: string;
}>();
const emit = defineEmits<{
  "update:modelValue": [ids: number[]];
}>();
const open = ref(false);
const idOf = (item: DisplayAssetRecord) =>
  props.getId ? props.getId(item) : Number(item.id);
const assetById = computed(
  () => new Map(props.items.map((item) => [idOf(item), item])),
);
const selected = computed(() =>
  [...new Set(props.modelValue)].map((id) => {
    const item = assetById.value.get(id);
    const fallback = props.library === "yuhun" ? "御魂" : "技能";
    return {
      id,
      name: item?.name ?? `${fallback} #${id}`,
      avatar: item?.avatar ? (resolveAssetUrl(item.avatar) as string) : "",
    };
  }),
);
const choices = computed(() => {
  const selectedIds = new Set(props.modelValue);
  return props.items.filter(
    (item) => !selectedIds.has(idOf(item)) && (props.canAdd?.(item) ?? true),
  );
});

function add(item: DisplayAssetRecord) {
  const choice = choices.value.find(
    (candidate) =>
      candidate.id === item.id && candidate.library === item.library,
  );
  if (!choice) return;
  emit("update:modelValue", [...props.modelValue, idOf(choice)]);
}

function remove(id: number) {
  emit(
    "update:modelValue",
    props.modelValue.filter((value) => value !== id),
  );
}

function hideBrokenImage(event: Event) {
  (event.currentTarget as HTMLImageElement).hidden = true;
}
</script>

<template>
  <div class="entry-assets" role="group" :aria-label="label">
    <div class="entry-assets-heading">
      <strong>{{ label }}</strong>
      <div class="entry-assets-actions">
        <el-button
          v-if="selected.length > 1"
          size="small"
          text
          :aria-label="`清空${label}`"
          @click="emit('update:modelValue', [])"
          >清空</el-button
        >
        <el-button
          class="flow-action"
          size="small"
          aria-haspopup="dialog"
          :disabled="!choices.length"
          @click="open = true"
          >{{ action }}</el-button
        >
      </div>
    </div>
    <div v-if="legacyText" class="entry-asset-chip">
      <img
        v-if="placeholderAvatar && legacyText.trim() === placeholder"
        :src="String(resolveAssetUrl(placeholderAvatar))"
        alt=""
        @error="hideBrokenImage"
      />
      <span>{{ legacyText }}</span>
      <button
        class="entry-asset-remove"
        :aria-label="`清除${textLabel ?? label}原文`"
        type="button"
        @click="emit('update:modelValue', [])"
      >
        <Close aria-hidden="true" />
      </button>
    </div>
    <ul v-else-if="selected.length" class="entry-assets-list">
      <li v-for="item in selected" :key="item.id" class="entry-asset-chip">
        <img
          v-if="item.avatar"
          :key="item.avatar"
          :src="item.avatar"
          alt=""
          @error="hideBrokenImage"
        />
        <span>{{ item.name }}</span>
        <button
          class="entry-asset-remove"
          type="button"
          :aria-label="`移除${item.name}`"
          @click="remove(item.id)"
        >
          <Close aria-hidden="true" />
        </button>
      </li>
    </ul>
    <div v-else-if="placeholder" class="entry-assets-list">
      <span class="entry-asset-chip">
        <img
          v-if="placeholderAvatar"
          :src="String(resolveAssetUrl(placeholderAvatar))"
          alt=""
          @error="hideBrokenImage"
        />
        <span>{{ placeholder }}</span>
      </span>
    </div>
    <FormationAssetPicker
      v-if="open"
      :library="library"
      :items="choices"
      @select="add"
      @close="open = false"
    />
  </div>
</template>

<style scoped>
.entry-assets {
  display: grid;
  gap: 6px;
  min-width: 0;
  color: var(--el-text-color-regular);
  font-size: 12px;
}
.entry-assets-heading,
.entry-assets-actions,
.entry-assets-list,
.entry-asset-chip {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
}
.entry-assets-heading {
  justify-content: space-between;
}
.entry-assets-actions .el-button + .el-button {
  margin-left: 0;
}
.entry-assets-list {
  margin: 0;
  padding: 0;
  list-style: none;
}
.entry-asset-chip {
  gap: 4px;
  max-width: 100%;
  padding: 2px 3px 2px 6px;
  border-radius: var(--el-border-radius-base);
  background: var(--el-fill-color-light);
}
.entry-asset-chip span {
  overflow-wrap: anywhere;
}
.entry-asset-chip img {
  width: 22px;
  height: 22px;
  object-fit: contain;
}
.entry-asset-remove {
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  padding: 5px;
  border: 0;
  border-radius: var(--el-border-radius-base);
  background: transparent;
  color: var(--el-text-color-secondary);
  cursor: pointer;
}
.entry-asset-remove:hover {
  background: var(--el-fill-color-dark);
  color: var(--el-text-color-primary);
}
.entry-asset-remove:focus-visible {
  outline: 2px solid var(--el-color-primary);
}
</style>
