<script setup lang="ts">
import type { DojoBuildChoice } from "@/utils/buildChoices";
import type { CandidateEdit } from "@/utils/dojoMatchup";
import { computed, nextTick, ref } from "vue";
import { Close, Plus } from "@element-plus/icons-vue";
import FormationAssetPicker from "@/components/common/FormationAssetPicker.vue";
import GuideDraftPortrait from "./GuideDraftPortrait.vue";
import { guidePortraitName, guideHeroKey } from "@/utils/guideLab/draft";
import type {
  DraftOption,
  GuideBuildChoice,
} from "@/utils/guideLab/draftEditor";

const props = withDefaults(
  defineProps<{
    label: string;
    options: DraftOption[];
    builds?: (GuideBuildChoice | DojoBuildChoice)[];
    catalogOnly?: boolean;
    selectionOnly?: boolean;
    refsForHand?: (string | null)[];
    limit?: number;
    placeholder?: string;
    emptyLabel?: string;
  }>(),
  { limit: 12, placeholder: "搜索或输入名称", emptyLabel: "添加候选" },
);
const emit = defineEmits<{
  refs: [ids: (string | null)[]];
  pick: [change: CandidateEdit];
}>();
const values = defineModel<string[]>({ required: true });
const editIndex = ref<number | null>(null);
const query = ref("");
const input = ref<HTMLInputElement>();
const trigger = ref<HTMLElement>();
const error = ref("");
const selectedNames = computed(() =>
  values.value.map((name) => guidePortraitName(name)),
);
const available = computed(() =>
  props.options.filter(({ name }) => !duplicate(name)),
);
const availableBuilds = computed(() =>
  props.builds?.filter(
    (b) =>
      !props.refsForHand?.some(
        (id, index) => id === b.key && index !== editIndex.value,
      ),
  ),
);
const summaries = computed(() =>
  values.value.map((name, index) => {
    const key = props.refsForHand?.[index];
    const matches =
      props.builds?.filter(
        (b) => guideHeroKey(b.name) === guideHeroKey(name),
      ) ?? [];
    const current = matches.find((b) => b.key === key);
    if (!current)
      return key ? "配置已失效" : matches.length > 1 ? "选择配置" : "";
    return current.summary || "已关联";
  }),
);
function duplicate(name: string) {
  const normalized = guidePortraitName(name);
  return selectedNames.value.some(
    (other, index) => other === normalized && index !== editIndex.value,
  );
}
function open(index: number, event: MouseEvent) {
  editIndex.value = index;
  trigger.value = event.currentTarget as HTMLElement;
  query.value = "";
  error.value = "";
  nextTick(() => input.value?.focus());
}
function close() {
  editIndex.value = null;
  nextTick(() => trigger.value?.focus());
}
function pickBuild(key: string) {
  const choice = availableBuilds.value?.find((b) => b.key === key);
  if (!choice) return;
  if ("ref" in choice) {
    if (!props.catalogOnly) return commitBuild(choice.name, choice.key);
    if (editIndex.value !== null)
      emit("pick", {
        index: editIndex.value,
        value: { id: choice.heroId, buildRef: choice.ref },
      });
    return;
  }
  const id = (choice.build.buildId ??= choice.key);
  commitBuild(choice.name, id);
}
function commitBuild(name: string, id: string) {
  const previous = values.value[editIndex.value ?? -1];
  commit(
    previous && guidePortraitName(previous) === guidePortraitName(name)
      ? previous
      : name,
    id,
  );
}
function commit(value: string, buildId: string | null = null) {
  const name = value.trim();
  const index = editIndex.value;
  if (!name || index === null) return;
  if (!buildId && duplicate(name)) {
    error.value = "已有此候选";
    return;
  }
  const next = [...values.value];
  next.splice(index, 1, name);
  const refs = values.value.map((_, i) => props.refsForHand?.[i] ?? null);
  refs.splice(index, 1, buildId);
  values.value = next;
  if (props.builds) emit("refs", refs);
  close();
}
function confirmKey(event: KeyboardEvent) {
  if (event.isComposing || event.keyCode === 229) return;
  event.preventDefault();
  commit(query.value);
}
function selectAsset(item: DraftOption) {
  if (!props.catalogOnly) return commit(item.name);
  if (editIndex.value !== null)
    emit("pick", { index: editIndex.value, value: { id: Number(item.id) } });
}
function remove(index: number) {
  if (props.catalogOnly) return emit("pick", { index, value: null });
  if (props.refsForHand)
    emit(
      "refs",
      props.refsForHand.filter((_, i) => i !== index),
    );
  values.value = values.value.filter((_, position) => index !== position);
}
</script>

<template>
  <div class="choice-editor">
    <div class="choice-entry" v-for="(name, index) in values" :key="index">
      <button
        type="button"
        class="choice-name"
        :disabled="selectionOnly && !options.length"
        :aria-label="label + '，更换' + name"
        :aria-expanded="editIndex === index"
        :aria-description="summaries[index] || undefined"
        @click="open(index, $event)"
        aria-haspopup="dialog"
      >
        <GuideDraftPortrait :name="name" :options="options" />
        <span
          >{{ name
          }}<small v-if="summaries[index]">{{ summaries[index] }}</small></span
        >
      </button>
      <button
        type="button"
        class="choice-remove"
        :aria-label="label + '，移除' + name"
        :aria-description="summaries[index] || undefined"
        @click="remove(index)"
      >
        <Close />
      </button>
    </div>
    <button
      v-if="values.length < limit"
      type="button"
      class="choice-add"
      :class="{ 'flow-action': limit === 1 }"
      :disabled="selectionOnly && !available.length"
      :aria-expanded="editIndex === values.length"
      :aria-label="label + '，' + emptyLabel"
      @click="open(values.length, $event)"
      aria-haspopup="dialog"
    >
      <Plus />
      {{ values.length ? "添加" : emptyLabel }}
    </button>
    <FormationAssetPicker
      v-if="editIndex !== null && options.length"
      v-model:search="query"
      :library="options[0].library"
      :items="available"
      :builds="availableBuilds"
      :current-build="refsForHand?.[editIndex] ?? undefined"
      @select-build="pickBuild"
      :current="values[editIndex] ? { name: selectedNames[editIndex] } : null"
      @select="selectAsset"
      @close="close"
    >
      <template v-if="!catalogOnly && !selectionOnly" #search>
        <div class="choice-search">
          <input
            ref="input"
            v-model="query"
            :aria-label="label + '名称'"
            :placeholder="
              availableBuilds?.length ? '搜索式神、速度或御魂' : placeholder
            "
            maxlength="60"
            @input="error = ''"
            @keydown.enter.stop="confirmKey"
          />
          <button
            type="button"
            class="draft-button flow-action"
            :disabled="!query.trim()"
            @click="commit(query)"
          >
            使用输入值
          </button>
        </div>
        <p v-if="error" class="choice-error" role="alert">{{ error }}</p>
      </template>
    </FormationAssetPicker>
    <div
      v-else-if="editIndex !== null && !catalogOnly && !selectionOnly"
      @keydown.esc.prevent.stop="close"
    >
      <input
        ref="input"
        v-model="query"
        :aria-label="label + '名称'"
        placeholder="输入名称"
        maxlength="60"
        @input="error = ''"
        @keydown.enter.stop="confirmKey"
      />
      <button type="button" class="draft-button" @click="commit(query)">
        确定
      </button>
      <button type="button" class="draft-button" @click="close">取消</button>
      <p v-if="error" class="choice-error" role="alert">{{ error }}</p>
    </div>
  </div>
</template>

<style scoped>
.choice-editor {
  min-width: 0;
  display: grid;
  align-content: start;
  gap: 6px;
}
.choice-entry {
  display: flex;
  align-items: stretch;
  border: 1px solid var(--draft-line);
  border-radius: 8px;
  background: var(--draft-surface);
  min-width: 0;
}
.choice-entry:focus-within {
  border-color: var(--draft-accent);
}
.choice-entry button,
.choice-add {
  display: flex;
  align-items: center;
  appearance: none;
  border: 0;
  background: none;
  color: inherit;
  cursor: pointer;
  font: inherit;
  text-align: start;
}
.choice-name {
  min-width: 0;
  flex: 1;
  gap: 7px;
  padding: 6px 1px 6px 6px;
  line-height: 1.38;
  overflow-wrap: anywhere;
}
.choice-name small {
  display: block;
  color: var(--draft-accent);
  font-size: 11px;
  line-height: 1.45;
  margin-top: 2px;
  font-variant-numeric: tabular-nums;
}
.choice-remove {
  padding: 0 5px;
  border-radius: 0 7px 7px 0;
}
.choice-remove:hover {
  color: var(--draft-danger);
  background: var(--draft-danger-soft);
}
.choice-remove svg,
.choice-add svg {
  width: 14px;
  height: 14px;
  flex: none;
}
.choice-add {
  gap: 5px;
  justify-content: center;
  text-align: center;
  min-height: 34px;
  padding: 5px 8px;
  color: var(--draft-muted);
  border: 1px dashed var(--draft-line);
  border-radius: 7px;
}
.choice-add:hover,
.choice-name:hover {
  color: var(--draft-accent);
  background: var(--draft-selected);
}
.choice-search {
  display: flex;
  gap: 6px;
}
.choice-search button {
  flex: none;
}
.choice-error {
  color: var(--draft-danger);
  margin: 6px 0 0;
}
</style>
