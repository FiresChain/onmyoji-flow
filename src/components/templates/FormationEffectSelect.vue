<script setup lang="ts">
import { computed, inject, type Ref } from "vue";
import { ElOption, ElSelect } from "element-plus";
import { formationEffectChoices } from "@/utils/formationDictionary";
import { effectAsset } from "@/utils/yuhunEffects";

const props = defineProps<{ modelValue: number[]; multiple?: boolean }>();
const emit = defineEmits<{ "update:modelValue": [ids: number[]] }>();
const dialogHost = inject<Ref<HTMLDialogElement | undefined> | null>(
  "formationDialog",
  null,
);
const effectIcons = new Map(
  formationEffectChoices.map(([id]) => [id, effectAsset(id)?.avatar]),
);
const options = computed(() => [
  ...formationEffectChoices,
  ...props.modelValue
    .filter((id) => !effectIcons.has(id))
    .map((id) => [id, `效果 #${id}`] as const),
]);

function choose(value: unknown) {
  if (Array.isArray(value)) emit("update:modelValue", value);
  else emit("update:modelValue", typeof value === "number" ? [value] : []);
}
</script>

<template>
  <label class="formation-effect-field">
    <span>两件套属性</span>
    <el-select
      :model-value="multiple ? modelValue : modelValue[0]"
      aria-label="两件套属性"
      :multiple="multiple"
      clearable
      placeholder="不限属性"
      :append-to="dialogHost ?? undefined"
      popper-class="onmyoji-flow-popper"
      @update:model-value="choose"
    >
      <template #label="{ value, label }">
        <span class="formation-effect-choice">
          <img
            v-if="effectIcons.get(value)"
            :src="effectIcons.get(value)"
            alt=""
          />
          {{ label }}
        </span>
      </template>
      <el-option
        v-for="[id, name] in options"
        :key="id"
        :label="name"
        :value="id"
      >
        <span class="formation-effect-choice">
          <img v-if="effectIcons.get(id)" :src="effectIcons.get(id)" alt="" />
          {{ name }}
        </span>
      </el-option>
    </el-select>
  </label>
</template>

<style scoped>
.formation-effect-field {
  display: grid;
  gap: 5px;
  min-width: 0;
  color: var(--el-text-color-regular);
  font-size: 12px;
}
.formation-effect-choice {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
.formation-effect-choice img {
  width: 18px;
  height: 18px;
  object-fit: contain;
}
</style>
