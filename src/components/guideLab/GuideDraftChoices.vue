<script setup lang="ts">
import type { DojoBuildChoice } from "@/utils/buildChoices";
import type { CandidateEdit } from "@/utils/dojoMatchup";
import type {
  GameBuildChoice,
  GameEdit,
  GamePick,
} from "@/types/gameWorkspace";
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
    builds?: (GuideBuildChoice | DojoBuildChoice | GameBuildChoice)[];
    catalogOnly?: boolean;
    selectionOnly?: boolean;
    /** Triggered by an existing canvas portrait, with no second choice list. */
    pickerIndex?: number;
    refsForHand?: (string | null)[];
    limit?: number;
    placeholder?: string;
    emptyLabel?: string;
    panel?: {
      picks: GamePick[];
      active?: number;
      alternatives: boolean;
    };
  }>(),
  { limit: 12, placeholder: "搜索或输入名称", emptyLabel: "添加候选" },
);
const emit = defineEmits<{
  refs: [ids: (string | null)[]];
  pick: [change: CandidateEdit];
  action: [index: number, action: GameEdit];
  focusPick: [index: number];
  close: [];
}>();
const values = defineModel<string[]>({ default: () => [] });
const editIndex = ref<number | null>(props.pickerIndex ?? null);
const maxInputLength = 60;
const query = ref("");
const input = ref<HTMLInputElement>();
const trigger = ref<HTMLElement>();
const error = ref("");
const panelPicks = computed(() =>
  props.panel?.alternatives
    ? props.panel.picks
    : props.panel?.picks.slice(0, 1),
);
const names = computed(
  () => panelPicks.value?.map(({ name }) => name) ?? values.value,
);
const refsForHand = computed(
  () =>
    panelPicks.value?.map(({ buildKey }) => buildKey ?? null) ??
    props.refsForHand,
);
const selectedNames = computed(() => names.value.map(guidePortraitName));
const available = computed(() =>
  props.options.filter(({ name }) => !duplicate(name)),
);
const availableBuilds = computed(() => {
  const used = new Set(
    refsForHand.value?.filter((_, index) => index !== editIndex.value),
  );
  if (!props.panel) return props.builds?.filter((b) => !used.has(b.key));
  const choices = props.builds?.filter(
    (b) => !props.catalogOnly || ("heroId" in b && b.heroId),
  );
  const groups = new Map<string, string[]>();
  for (const choice of choices ?? []) {
    const name = guideHeroKey(choice.name);
    const keys = groups.get(name) ?? [];
    keys.push(choice.key);
    groups.set(name, keys);
  }
  return choices?.map((choice) => {
    const keys = groups.get(guideHeroKey(choice.name))!;
    return {
      ...choice,
      variant: keys.length > 1 ? keys.indexOf(choice.key) + 1 : undefined,
      status:
        editIndex.value !== null &&
        refsForHand.value?.[editIndex.value] === choice.key
          ? ("当前" as const)
          : used.has(choice.key)
            ? ("本手已选" as const)
            : undefined,
    };
  });
});
const pickerLibrary = computed(() => props.options[0]?.library);
const summaries = computed(() =>
  names.value.map((name, index) => {
    const summary = panelPicks.value?.[index]?.summary;
    if (summary) return summary;
    if (props.panel && !props.builds) return "";
    const key = refsForHand.value?.[index];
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
  if (panelPicks.value) {
    const key = guideHeroKey(name);
    return panelPicks.value.some(
      (pick, index) =>
        index !== editIndex.value &&
        !pick.buildKey &&
        guideHeroKey(pick.name) === key,
    );
  }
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
  if (panelPicks.value?.[index]) emit("focusPick", index);
  nextTick(() => input.value?.focus());
}
function close() {
  if (editIndex.value === null) return;
  editIndex.value = null;
  if (props.pickerIndex !== undefined) emit("close");
  else nextTick(() => trigger.value?.focus());
}
function pickBuild(key: string) {
  const choice = availableBuilds.value?.find((b) => b.key === key);
  if (!choice) return;
  if (props.panel) {
    if ("status" in choice && choice.status) return close();
    return commit(choice.name, choice.key);
  }
  if ("ref" in choice) {
    if (!props.catalogOnly) return commitBuild(choice.name, choice.key);
    if (editIndex.value !== null)
      emit("pick", {
        index: editIndex.value,
        value: { id: choice.heroId, buildRef: choice.ref },
      });
    return;
  }
  if ("build" in choice) {
    const id = (choice.build.buildId ??= choice.key);
    commitBuild(choice.name, id);
  }
}
function commitBuild(name: string, id: string) {
  const previous = names.value[editIndex.value ?? -1];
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
  if (props.panel) {
    emit("action", index, {
      type: "replace",
      name,
      ...(buildId ? { buildKey: buildId } : {}),
    });
    close();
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
  commitInput();
}
function commitInput() {
  if (query.value.length > maxInputLength) {
    error.value = `名称最多 ${maxInputLength} 字符`;
    return;
  }
  commit(query.value);
}
function selectAsset(item: DraftOption) {
  if (props.panel || !props.catalogOnly) return commit(item.name);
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
  <div :class="pickerIndex === undefined ? 'choice-editor' : 'picker-host'">
    <template v-if="pickerIndex === undefined">
      <div
        v-for="(name, index) in names"
        :key="index"
        class="choice-entry"
        :class="{ 'choice-active': panel?.active === index }"
        :data-candidate="panel ? index : undefined"
      >
        <button
          type="button"
          class="choice-name"
          :disabled="
            (selectionOnly && !options.length) ||
            (panel && catalogOnly && !pickerLibrary)
          "
          :aria-label="label + '，更换' + name"
          :aria-expanded="editIndex === index"
          :aria-current="panel?.active === index ? 'true' : undefined"
          :aria-description="summaries[index] || undefined"
          @click="open(index, $event)"
          aria-haspopup="dialog"
        >
          <GuideDraftPortrait
            :name="name"
            :options="options"
            :avatar="panelPicks?.[index]?.avatar"
          />
          <span
            >{{ name
            }}<small v-if="summaries[index]">{{
              summaries[index]
            }}</small></span
          >
        </button>
        <button
          v-if="!panel || panel.alternatives"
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
        v-if="names.length < limit"
        type="button"
        class="choice-add"
        :class="{ 'flow-action': limit === 1 }"
        :disabled="
          (selectionOnly && !available.length) ||
          (panel && catalogOnly && !pickerLibrary)
        "
        :aria-expanded="editIndex === names.length"
        :aria-label="label + '，' + emptyLabel"
        @click="open(names.length, $event)"
        aria-haspopup="dialog"
      >
        <Plus />
        {{ names.length ? "添加" : emptyLabel }}
      </button>
    </template>
    <FormationAssetPicker
      v-if="editIndex !== null && pickerLibrary"
      v-model:search="query"
      :library="pickerLibrary"
      :items="available"
      :builds="availableBuilds"
      :current-build="refsForHand?.[editIndex] ?? undefined"
      @select-build="pickBuild"
      :current="names[editIndex] ? { name: selectedNames[editIndex] } : null"
      @select="selectAsset"
      @close="close"
    >
      <template v-if="!catalogOnly && !selectionOnly" #search>
        <div class="choice-search" :class="{ 'choice-panel-search': panel }">
          <input
            ref="input"
            v-model="query"
            :aria-label="label + '名称'"
            :placeholder="
              availableBuilds?.length ? '搜索式神、速度或御魂' : placeholder
            "
            :maxlength="maxInputLength"
            @input="error = ''"
            @keydown.enter.stop="confirmKey"
          />
          <button
            type="button"
            class="draft-button flow-action"
            :disabled="!query.trim()"
            @click="commitInput"
          >
            使用输入值
          </button>
        </div>
        <p v-if="error" class="choice-error" role="alert">{{ error }}</p>
      </template>
    </FormationAssetPicker>
    <div
      v-else-if="editIndex !== null && !catalogOnly && !selectionOnly"
      :class="{ 'choice-panel-search': panel }"
      @keydown.esc.prevent.stop="close"
    >
      <input
        ref="input"
        v-model="query"
        :aria-label="label + '名称'"
        placeholder="输入名称"
        :maxlength="maxInputLength"
        @input="error = ''"
        @keydown.enter.stop="confirmKey"
      />
      <button type="button" class="draft-button" @click="commitInput">
        确定
      </button>
      <button type="button" class="draft-button" @click="close">取消</button>
      <p v-if="error" class="choice-error" role="alert">{{ error }}</p>
    </div>
  </div>
</template>

<style scoped>
.picker-host {
  display: contents;
}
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
.choice-entry:focus-within,
.choice-active {
  border-color: var(--draft-accent);
}
.choice-active {
  background: var(--draft-selected);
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
.choice-promote {
  padding: 0 3px;
}
.choice-promote:hover {
  color: var(--draft-accent);
  background: var(--draft-selected);
}
.choice-remove:hover {
  color: var(--draft-danger);
  background: var(--draft-danger-soft);
}
.choice-promote svg,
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
.choice-panel-search input {
  box-sizing: border-box;
  min-width: 0;
  width: 100%;
  padding: 6px 8px;
  color: var(--fc-ink, #202938);
  background: var(--fc-surface, #fff);
  border: 1px solid var(--fc-border, #dfe5ee);
  border-radius: 6px;
  font: inherit;
}
.choice-error {
  color: var(--draft-danger, var(--fc-danger, #b64444));
  margin: 6px 0 0;
}
</style>
