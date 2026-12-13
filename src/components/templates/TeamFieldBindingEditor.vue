<script setup lang="ts">
import { computed, ref, watch } from "vue";
import type { GraphNode } from "@/ts/schema";
import type {
  DisplayBinding,
  GuideMode,
  TemplateBinding,
} from "@/types/teamTemplate";
import {
  TEAM_FIELD_SLOTS,
  isAssetNameLabel,
  sameResourceBinding,
  sanitizeEmptyText,
  sanitizeFieldAffix,
  supportsTeamField,
  teamFieldForBinding,
  teamFieldGroupLabel,
  withDisplayOptions,
} from "@/utils/templateFieldAuthoring";
import { templateFields } from "@/utils/templateFields";

const props = defineProps<{
  node: GraphNode;
  occupiedResources?: TemplateBinding[];
  expanded?: boolean;
}>();
const emit = defineEmits<{ change: [binding: TemplateBinding] }>();
const FIXED = "__fixed__";
const UNSELECTED = "__unselected__";
const UNBOUND = "__unbound__";
const LEGACY = "__legacy__";
const currentBinding = computed(() => props.node.properties.templateBinding);
const linkedLabel = computed(() => isAssetNameLabel(props.node));
const current = computed(() => teamFieldForBinding(currentBinding.value));
const slots = computed(() =>
  TEAM_FIELD_SLOTS.filter((slot) =>
    templateFields(slot).some((field) => supportsTeamField(props.node, field)),
  ),
);
const selectedSlot = ref<number | null>(null);
const fields = computed(() =>
  templateFields(selectedSlot.value).filter((field) =>
    supportsTeamField(props.node, field),
  ),
);
const active = computed(() => {
  const kind = currentBinding.value?.kind;
  return !!kind && kind !== "fixed" && kind !== "hidden";
});
const statusLabel = computed(() => {
  if (linkedLabel.value) return "关联资产名称";
  if (current.value)
    return `${teamFieldGroupLabel(current.value.slot)} · ${current.value.field.label}`;
  if (active.value) return "原模板字段";
  if (currentBinding.value?.kind === "hidden") return "生成时隐藏";
  return "";
});

watch(
  [
    () => props.node.id,
    () => current.value?.field.id,
    () => current.value?.slot,
    () => currentBinding.value?.kind,
    () => slots.value.map(String).join(","),
  ],
  () => {
    const slot =
      current.value?.slot ??
      (currentBinding.value?.kind === "asset"
        ? currentBinding.value.slot
        : null);
    selectedSlot.value = slots.value.includes(slot)
      ? slot
      : (slots.value[0] ?? null);
  },
  { immediate: true },
);

const currentInGroup = computed(() => {
  if (current.value) return current.value.slot === selectedSlot.value;
  const binding = currentBinding.value;
  return binding?.kind !== "asset" || binding.slot === selectedSlot.value;
});
const selectedFieldId = computed(() => {
  if (!currentInGroup.value) return UNSELECTED;
  if (current.value) return current.value.field.id;
  if (statusLabel.value) return LEGACY;
  return currentBinding.value?.kind === "fixed" ? FIXED : UNBOUND;
});
const unavailable = (binding: TemplateBinding) =>
  props.occupiedResources?.some((other) => sameResourceBinding(other, binding));

function chooseField(event: Event) {
  const id = (event.target as HTMLSelectElement).value;
  if (id === FIXED) {
    emit("change", { kind: "fixed" });
    return;
  }
  const field = fields.value.find((candidate) => candidate.id === id);
  if (field && !unavailable(field.binding)) emit("change", field.binding);
}

const displayBinding = computed(() => {
  const binding = currentBinding.value;
  if (binding?.kind === "display") return binding;
  const equivalent = current.value?.field.binding;
  if (equivalent?.kind === "display") return equivalent;
});
const updateOptions = (
  patch: Partial<Pick<DisplayBinding, "format" | "prefix" | "suffix">>,
) => {
  const binding = displayBinding.value;
  if (binding) emit("change", withDisplayOptions(binding, patch));
};
const changeFormat = (event: Event) => {
  const format = (event.target as HTMLSelectElement).value as GuideMode | "";
  updateOptions({ format: format || undefined });
};
function readText(event: Event, limit: (value: string) => string) {
  if ((event as InputEvent).isComposing) return undefined;
  const input = event.target as HTMLTextAreaElement;
  const limited = limit(input.value);
  if (input.value !== limited) input.value = limited;
  return limited;
}
const changeAffix = (key: "prefix" | "suffix", event: Event) => {
  const value = readText(event, sanitizeFieldAffix);
  if (value !== undefined && value !== (displayBinding.value?.[key] || ""))
    updateOptions({ [key]: value });
};
const emptyTextBinding = computed(() => {
  const binding = currentBinding.value;
  if (binding?.kind === "text" || binding?.kind === "display") return binding;
});
const changeEmptyText = (event: Event) => {
  const binding = emptyTextBinding.value;
  if (!binding) return;
  const sanitized = readText(event, sanitizeEmptyText);
  if (sanitized === undefined) return;
  const emptyText = sanitized.trim() ? sanitized : "";
  if (emptyText === (binding.emptyText ?? "")) return;
  emit(
    "change",
    binding.kind === "display"
      ? withDisplayOptions(binding, { emptyText })
      : {
          kind: "text",
          field: binding.field,
          ...(emptyText ? { emptyText } : {}),
        },
  );
};

const formatHint = computed(() => {
  const format = displayBinding.value?.format;
  if (format === "exact") return "使用简称和简写，仅归纳阵容码里的配置。";
  if (format === "suggested") return "使用简写，允许补充并标注建议配速。";
  if (format === "original") return "保留完整名称和阵容码中的明细。";
  return "";
});
</script>

<template>
  <details class="team-field-binding" :open="expanded || active || undefined">
    <summary>
      <strong>阵容字段</strong>
      <span v-if="statusLabel" class="field-status" :title="statusLabel">{{
        statusLabel
      }}</span>
    </summary>
    <div class="field-controls">
      <p v-if="linkedLabel" class="field-help">
        此名称随资产更新。需要单独绑定文字时，请使用独立的文字节点。
      </p>
      <template v-else>
        <div
          v-if="slots.length || active"
          class="field-target-row"
          :class="{ 'has-source': slots.length > 1 }"
        >
          <label v-if="slots.length > 1">
            <span>绑定对象</span>
            <select
              aria-label="绑定对象"
              :value="selectedSlot === null ? 'team' : selectedSlot"
              @change="
                (event) => {
                  const value = (event.target as HTMLSelectElement).value;
                  selectedSlot = value === 'team' ? null : Number(value);
                }
              "
            >
              <option
                v-for="slot in slots"
                :key="slot ?? 'team'"
                :value="slot ?? 'team'"
              >
                {{ teamFieldGroupLabel(slot) }}
              </option>
            </select>
          </label>
          <label>
            <span>{{
              slots.length === 1 ? teamFieldGroupLabel(slots[0]) : "字段"
            }}</span>
            <select
              aria-label="绑定字段"
              :value="selectedFieldId"
              @change="chooseField"
            >
              <option v-if="!currentInGroup" :value="UNSELECTED" disabled>
                选择字段
              </option>
              <option
                v-if="selectedFieldId === UNBOUND"
                :value="UNBOUND"
                disabled
              >
                未绑定
              </option>
              <option
                v-if="selectedFieldId === LEGACY"
                :value="LEGACY"
                disabled
              >
                {{ statusLabel }}
              </option>
              <option :value="FIXED">固定内容</option>
              <option
                v-for="field in fields"
                :key="field.id"
                :value="field.id"
                :disabled="unavailable(field.binding)"
              >
                {{ field.label
                }}{{ unavailable(field.binding) ? "（已绑定）" : "" }}
              </option>
            </select>
          </label>
        </div>
        <p v-else class="field-help">此资产类型可保留为固定内容。</p>
        <label v-if="displayBinding && currentInGroup">
          <span>文字表达</span>
          <select
            aria-label="文字表达"
            :value="displayBinding.format || ''"
            @change="changeFormat"
          >
            <option value="">沿用模板设置</option>
            <option value="original">全名 / 原始明细</option>
            <option value="exact">简写 / 按码归纳</option>
            <option value="suggested">简写 / 攻略建议</option>
          </select>
        </label>
        <p v-if="formatHint && currentInGroup" class="field-help">
          {{ formatHint }}
        </p>
        <slot name="text-style" />
        <details
          v-if="displayBinding && currentInGroup"
          class="field-affix-text"
        >
          <summary>
            前缀与后缀
            <span
              v-if="displayBinding.prefix || displayBinding.suffix"
              class="field-status"
              >已设置</span
            >
          </summary>
          <div class="field-affixes">
            <label
              v-for="(label, key) in { prefix: '前缀', suffix: '后缀' }"
              :key="key"
            >
              <span>{{ label }}</span>
              <textarea
                :value="displayBinding[key] || ''"
                :aria-label="label"
                rows="2"
                placeholder="最多 24 字"
                @input="changeAffix(key, $event)"
                @compositionend="changeAffix(key, $event)"
              />
            </label>
          </div>
        </details>
        <details
          v-if="emptyTextBinding && currentInGroup"
          class="field-empty-text"
        >
          <summary>
            缺值时显示
            <span v-if="emptyTextBinding.emptyText?.trim()" class="field-status"
              >已设置</span
            >
          </summary>
          <textarea
            :value="emptyTextBinding.emptyText || ''"
            aria-label="缺值文案"
            placeholder="留空保持空白，最多 120 字"
            rows="3"
            @input="changeEmptyText"
            @compositionend="changeEmptyText"
          />
          <p class="field-help">仅在数据缺失时使用。空槽和隐藏字段不会显示。</p>
        </details>
      </template>
    </div>
  </details>
</template>

<style scoped>
.team-field-binding > summary {
  padding: 8px 10px;
  color: var(--el-text-color-primary, #303133);
  cursor: pointer;
  font-size: 13px;
}
.team-field-binding > summary > .field-status {
  display: inline-block;
  max-inline-size: calc(100% - 84px);
  overflow: hidden;
  text-overflow: ellipsis;
  vertical-align: bottom;
  white-space: nowrap;
}
.field-status {
  margin-inline-start: 6px;
  color: var(--el-color-primary-dark-2, #337ecc);
  font-size: 12px;
}
.field-controls {
  display: grid;
  gap: 8px;
  padding: 0 10px 10px;
}
.field-target-row.has-source {
  display: grid;
  grid-template-columns: minmax(0, 4fr) minmax(0, 5fr);
  gap: 8px;
}
.field-controls label {
  display: grid;
  gap: 4px;
  min-width: 0;
  font-size: 12px;
  color: var(--el-text-color-regular, #606266);
}
.field-controls select,
.field-controls textarea {
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  min-height: 32px;
  padding: 4px 8px;
  border: 1px solid var(--el-border-color, #dcdfe6);
  border-radius: 4px;
  background: var(--el-fill-color-blank, #fff);
  color: var(--el-text-color-primary, #303133);
  font: inherit;
}
.field-controls textarea {
  resize: vertical;
}
.field-controls :is(textarea, select):focus {
  outline: 1px solid var(--el-color-primary, #409eff);
  outline-offset: -1px;
}
.field-affixes {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}
.field-affix-text,
.field-empty-text {
  border-top: 1px solid var(--el-border-color-light, #ebeef5);
}
.field-affix-text > summary,
.field-empty-text > summary {
  padding-block: 7px;
  color: var(--el-text-color-regular, #606266);
  font-size: 12px;
  cursor: pointer;
}
.field-empty-text .field-help {
  margin-top: 4px;
}
.field-help {
  margin: 0;
  color: var(--el-text-color-secondary, #909399);
  font-size: 12px;
  line-height: 1.5;
}
@media (max-width: 720px) {
  .field-controls select,
  .field-controls textarea {
    min-height: 44px;
    font-size: 16px;
  }
  .team-field-binding > summary,
  .field-affix-text > summary,
  .field-empty-text > summary {
    padding-block: 13px;
  }
}
</style>
