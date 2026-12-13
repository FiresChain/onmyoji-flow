<script setup lang="ts">
import { computed, ref, watch } from "vue";
import type { GuidePresentation } from "@/types/teamTemplate";
import { normalizeGuideRules, isGuideSuitKey } from "@/utils/guideRules";
import { guideName, guideSuits } from "@/utils/guidePhrases";

const props = defineProps<{
  source: string;
  kind: "heroes" | "suits";
  preferences: GuidePresentation;
}>();
const emit = defineEmits<{ apply: [preferences: GuidePresentation] }>();
const saved = computed(
  () => props.preferences.rules?.[props.kind]?.[props.source] ?? "",
);
const fallback = computed(() =>
  props.kind === "heroes" ? guideName(props.source) : guideSuits(props.source),
);
const alias = ref("");
const error = ref("");
watch(
  () => [props.kind, props.source, saved.value],
  () => {
    alias.value = saved.value;
    error.value = "";
  },
  { immediate: true },
);
function apply(remove = false) {
  const values = { ...props.preferences.rules?.[props.kind] };
  const name = alias.value.trim();
  if (!remove && !name) return;
  if (remove) delete values[props.source];
  else values[props.source] = name;
  try {
    const rules = normalizeGuideRules({
      ...props.preferences.rules,
      [props.kind]: values,
    });
    emit("apply", { ...props.preferences, rules });
    error.value = "";
  } catch (cause) {
    error.value = (cause as Error).message;
  }
}
</script>
<template>
  <div
    v-if="source && (kind === 'heroes' || isGuideSuitKey(source))"
    class="trial-alias"
  >
    <label>
      <span
        >{{ kind === "heroes" ? "式神简称" : "御魂简称"
        }}<small>同一模板内共用</small></span
      >
      <input
        type="text"
        v-model="alias"
        :aria-label="kind === 'heroes' ? '当前式神简称' : '当前御魂简称'"
        :placeholder="fallback.replaceAll('\n', ' + ')"
        @input="error = ''"
        @keydown.enter="!$event.isComposing && apply()"
      />
    </label>
    <button
      type="button"
      :disabled="!alias.trim() || saved === alias.trim()"
      @click="apply()"
    >
      应用简称
    </button>
    <button type="button" v-if="saved" @click="apply(true)">恢复</button>
    <p role="alert" v-if="error">{{ error }}</p>
  </div>
</template>
<style scoped>
.trial-alias {
  display: flex;
  gap: 6px;
  align-items: end;
  flex-wrap: wrap;
  margin-top: 10px;
  color: var(--el-text-color-regular, #405269);
  font-size: 13px;
}
.trial-alias label {
  display: grid;
  gap: 5px;
  min-width: 120px;
  flex: 1;
}
.trial-alias small {
  font-size: 11px;
  font-weight: 400;
  display: inline-block;
  margin-left: 5px;
  color: var(--el-text-color-secondary, #657486);
}
.trial-alias input,
.trial-alias button {
  box-sizing: border-box;
  min-width: 0;
  min-height: 36px;
  padding: 6px 9px;
  border: 1px solid var(--el-border-color, #cad7e0);
  border-radius: 5px;
  background: var(--el-bg-color, #fff);
  font: inherit;
  color: inherit;
}
.trial-alias button {
  color: var(--trial-active);
  cursor: pointer;
}
.trial-alias button:disabled {
  color: var(--el-text-color-secondary, #718092);
  cursor: default;
}
.trial-alias p {
  flex: 1 0 100%;
  color: #ac3434;
  font-size: 12px;
  margin: 0;
}
@media (max-width: 720px) {
  .trial-alias input {
    font-size: 16px;
  }
  .trial-alias input,
  .trial-alias button {
    min-height: 42px;
  }
}
</style>
