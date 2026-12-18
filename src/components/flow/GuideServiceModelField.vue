<script setup lang="ts">
import { computed, ref } from "vue";
import { guideModelOptions } from "@/utils/guideLab/modelOptions";
import { ArrowDown } from "@element-plus/icons-vue";
import { ElAutocomplete } from "element-plus";
import { useSafeI18n } from "@/ts/useSafeI18n";

const model = defineModel<string>({ required: true });
const props = defineProps<{
  id: string;
  serviceName: string;
  models: string[];
  loading?: boolean;
  disabled?: boolean;
  status?: "loaded" | "failed" | "key-required" | "key-error";
}>();
const emit = defineEmits<{ lookup: [] }>();
const { t } = useSafeI18n();
const statusLabels = {
  loaded: "settings.aiModelsLoaded",
  failed: "settings.aiModelsError",
  "key-required": "settings.aiModelsKeyRequired",
  "key-error": "settings.aiKeyReadError",
};
const picker = ref<InstanceType<typeof ElAutocomplete>>();
const filtering = ref(false);
const options = computed(() =>
  guideModelOptions(
    props.models.map((id) => ({ id })),
    model.value,
  ),
);

// The saved ID is a selection, not a search term. Only filter after a keystroke.
function suggestions(input: string) {
  const query = filtering.value ? input.trim().toLowerCase() : "";
  return options.value
    .filter(({ id }) => !query || id.toLowerCase().includes(query))
    .map(({ id }) => ({ value: id }));
}

function showAll() {
  filtering.value = false;
  picker.value?.focus();
  void picker.value?.getData("");
}
</script>

<template>
  <div class="service-model">
    <label :for="id"
      >{{ t("settings.aiModelId")
      }}<span v-if="options.length" class="model-count"
        >（{{ options.length }}）</span
      ></label
    >
    <div class="model-fields">
      <el-autocomplete
        :id="id"
        ref="picker"
        v-model="model"
        :fetch-suggestions="suggestions"
        :debounce="0"
        :aria-label="serviceName + ' · ' + t('settings.aiModelId')"
        popper-class="onmyoji-flow-popper guide-model-options"
        autocomplete="off"
        spellcheck="false"
        :disabled="disabled"
        @focus="filtering = false"
        @input="filtering = true"
        @select="picker?.blur()"
      >
        <template v-if="options.length" #suffix>
          <button
            type="button"
            class="model-list-toggle"
            :aria-label="serviceName + ' · ' + t('settings.aiShowModels')"
            :disabled="disabled"
            @mousedown.prevent
            @click="showAll"
          >
            <ArrowDown />
          </button>
        </template>
        <template #default="{ item }">
          <span
            :title="item.value"
            :class="{ 'selected-model': item.value === model }"
            >{{ item.value }}</span
          >
        </template>
      </el-autocomplete>
      <el-button
        class="flow-action"
        :disabled="disabled"
        :loading="loading"
        :aria-label="serviceName + ' · ' + t('settings.aiLoadModels')"
        @click="emit('lookup')"
        >{{ t("settings.aiLoadModels") }}</el-button
      >
    </div>
    <p
      v-if="status"
      :role="status === 'failed' || status === 'key-error' ? 'alert' : 'status'"
      :class="{ error: status === 'failed' || status === 'key-error' }"
    >
      {{ t(statusLabels[status]) }}
    </p>
  </div>
</template>

<style scoped>
.service-model {
  grid-column: 1 / -1;
  display: grid;
  gap: 6px;
  min-width: 0;
}
.model-fields {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.model-fields :deep(.el-autocomplete) {
  flex: 1 1 160px;
  min-width: 0;
}
.model-count {
  color: var(--el-text-color-secondary);
  font-weight: 400;
}
.model-list-toggle {
  display: grid;
  place-items: center;
  border: none;
  padding: 0;
  width: 24px;
  height: 26px;
  color: var(--el-text-color-regular);
  cursor: pointer;
  background: none;
}
.model-list-toggle svg {
  width: 14px;
  height: 14px;
}
.selected-model {
  color: var(--el-color-primary);
  font-weight: 600;
}
.service-model p {
  margin: 0;
  color: var(--el-text-color-secondary);
  line-height: 1.6;
}
.service-model .error {
  color: var(--el-color-danger);
}
</style>
