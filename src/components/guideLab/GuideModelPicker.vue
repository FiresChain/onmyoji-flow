<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import { ElPopover } from "element-plus";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Check,
  Lightning,
  Plus,
  Refresh,
  Search,
  Setting,
  Timer,
} from "@element-plus/icons-vue";
import { guideModelOptions } from "@/utils/guideLab/modelOptions";
import { effortLabels } from "@/utils/guideLab/transport";
import type { useGuideModels } from "./useGuideModels";

const props = defineProps<{
  selection: ReturnType<typeof useGuideModels>;
  disabled: boolean;
}>();
const emit = defineEmits<{ settings: [] }>();
const {
  provider,
  providers,
  needsSettings,
  model,
  defaultModel,
  models,
  modelDisplay,
  effort,
  efforts,
  loading,
  loadError,
  lookup,
  cancelLookup,
  displayName,
} = props.selection;
const servicePopup = ref<InstanceType<typeof ElPopover>>();
const modelPopup = ref<InstanceType<typeof ElPopover>>();
const view = ref<"effort" | "models">("effort");
const search = ref<HTMLInputElement>();
const query = ref("");
const inputId = computed(() => query.value.trim());
const level = computed(() => efforts.value.indexOf(effort.value));
const levelLabel = computed(() =>
  effort.value === "none" ? "关闭思考" : effortLabels[effort.value],
);
const sorted = computed(() =>
  guideModelOptions(models.value, defaultModel.value, model.value),
);
const visible = computed(() => {
  const needle = inputId.value.toLowerCase();
  return sorted.value.filter(
    (m) =>
      !needle ||
      [m.id, displayName(m.id, m.name)].some((s) =>
        s.toLowerCase().includes(needle),
      ),
  );
});
const manual = computed(
  () =>
    !!inputId.value &&
    !/\s/.test(inputId.value) &&
    !visible.value.some(
      (m) => m.id.toLowerCase() === inputId.value.toLowerCase(),
    ),
);
function service(id: string) {
  servicePopup.value?.hide();
  provider.value = id as typeof provider.value;
}
function manage() {
  servicePopup.value?.hide();
  modelPopup.value?.hide();
  emit("settings");
}
function showList() {
  query.value = "";
  view.value = "models";
  void lookup();
  nextTick(() => search.value?.focus({ preventScroll: true }));
}
function openPicker() {
  if (efforts.value.length > 1) view.value = "effort";
  else showList();
}
function selectModel(id: string) {
  model.value = id;
  query.value = "";
  if (efforts.value.length > 1) view.value = "effort";
  else modelPopup.value?.hide();
}
function submitSearch(e: KeyboardEvent) {
  if (e.isComposing || !inputId.value) return;
  const exact = visible.value.find(
    (item) => item.id.toLowerCase() === inputId.value.toLowerCase(),
  );
  const id =
    exact?.id ??
    (visible.value.length === 1
      ? visible.value[0].id
      : manual.value
        ? inputId.value
        : undefined);
  if (id) selectModel(id);
}
function setLevel(index: number) {
  const value = efforts.value[index];
  if (value) effort.value = value;
}
watch([provider, () => props.disabled], () => {
  modelPopup.value?.hide();
  servicePopup.value?.hide();
});
</script>
<template>
  <ElPopover
    ref="servicePopup"
    trigger="click"
    placement="top-start"
    :disabled="disabled"
    :width="202"
    :hide-after="0"
    :offset="8"
    :show-arrow="false"
    :persistent="false"
    popper-class="onmyoji-flow-popper guide-flyout"
  >
    <template #reference>
      <button
        type="button"
        class="guide-trigger service-trigger"
        :disabled="disabled"
        aria-label="AI 来源"
        :title="'服务商 · ' + providers[provider]"
      >
        <span>{{ providers[provider] }}</span
        ><ArrowDown />
      </button>
    </template>
    <div
      class="picker"
      aria-label="选择服务商"
      @keydown.esc.stop="servicePopup?.hide()"
      @keydown.stop
    >
      <div class="subhead">选择服务商</div>
      <div class="scroll-list">
        <button
          v-for="(name, id) in providers"
          :key="id"
          type="button"
          class="row"
          :aria-pressed="id === provider"
          @click="service(String(id))"
        >
          <span>{{ name }}</span
          ><Check v-if="id === provider" />
        </button>
      </div>
      <div class="divider"></div>
      <button type="button" class="row manage" @click="manage">
        <Setting />管理…
      </button>
    </div>
  </ElPopover>
  <ElPopover
    v-if="provider !== 'local'"
    ref="modelPopup"
    trigger="click"
    placement="top-end"
    :disabled="disabled"
    :width="256"
    :offset="8"
    :hide-after="0"
    :show-arrow="false"
    :persistent="false"
    popper-class="onmyoji-flow-popper guide-flyout"
    @before-enter="openPicker"
    @before-leave="cancelLookup"
  >
    <template #reference>
      <button
        type="button"
        class="guide-trigger model-trigger"
        :disabled="disabled"
        aria-label="模型与思考强度"
        :title="model + (efforts.length ? ' · ' + levelLabel : '')"
      >
        <span>{{ modelDisplay }}</span
        ><small v-if="efforts.length">{{
          effort === "none" ? "关" : levelLabel
        }}</small>
      </button>
    </template>
    <div
      class="picker"
      @keydown.esc.stop="modelPopup?.hide()"
      @keydown.stop
      @paste.stop
      @copy.stop
    >
      <div v-if="view === 'effort' && efforts.length > 1" class="reasoning">
        <div class="dial">
          <button
            type="button"
            class="icon"
            title="最低思考强度"
            aria-label="最低思考强度"
            @click="setLevel(0)"
          >
            <Lightning />
          </button>
          <div class="dial-main">
            <strong>{{ levelLabel }}</strong>
            <button
              type="button"
              class="open-list"
              aria-label="选择模型"
              @click="showList"
            >
              <span>{{ modelDisplay }}</span
              ><ArrowRight />
            </button>
          </div>
          <button
            type="button"
            class="icon"
            aria-label="最高思考强度"
            title="最高思考强度"
            @click="setLevel(efforts.length - 1)"
          >
            <Timer />
          </button>
        </div>
        <div
          class="slider"
          :style="{ '--position': (100 * level) / (efforts.length - 1) + '%' }"
        >
          <div class="ticks" aria-hidden="true">
            <i
              v-for="(v, i) in efforts"
              :key="v"
              :class="{ filled: i <= level }"
            />
          </div>
          <input
            type="range"
            aria-label="思考强度"
            :aria-valuetext="levelLabel"
            :min="0"
            :max="efforts.length - 1"
            step="1"
            :value="level"
            @input="setLevel(($event.target as HTMLInputElement).valueAsNumber)"
          />
        </div>
      </div>
      <template v-else>
        <div class="list-title">
          <button
            v-if="efforts.length > 1"
            type="button"
            class="icon"
            aria-label="返回思考强度"
            @click="view = 'effort'"
          >
            <ArrowLeft />
          </button>
          <span
            >选择模型<small v-if="sorted.length">
              · {{ visible.length }}</small
            ></span
          >
          <button
            type="button"
            :disabled="!!loading || needsSettings"
            title="刷新模型列表"
            aria-label="刷新模型列表"
            class="icon"
            @click="lookup(true)"
          >
            <Refresh :class="{ spin: !!loading }" />
          </button>
        </div>
        <label class="filter"
          ><Search /><input
            ref="search"
            type="search"
            v-model="query"
            aria-label="搜索或输入模型 ID"
            placeholder="搜索或输入模型 ID"
            spellcheck="false"
            autocomplete="off"
            @keydown.enter.prevent="submitSearch"
        /></label>
        <button v-if="needsSettings" class="row manage" @click="manage">
          <Setting />配置 {{ providers[provider] }}
        </button>
        <p v-else-if="loadError" class="notice" role="alert">{{ loadError }}</p>
        <div class="scroll-list" :aria-busy="!!loading" :key="inputId">
          <button
            v-if="manual"
            type="button"
            class="row manual"
            @click="selectModel(inputId)"
          >
            <Plus /><span>使用 {{ inputId }}</span>
          </button>
          <button
            v-for="item in visible"
            :key="item.id"
            type="button"
            class="row"
            :title="item.id"
            :aria-pressed="model === item.id"
            @click="selectModel(item.id)"
          >
            <span
              >{{ displayName(item.id, item.name)
              }}<small v-if="item.id === defaultModel">默认</small></span
            ><Check v-if="model === item.id" />
          </button>
          <p v-if="!manual && !visible.length && !loading" class="notice">
            没有匹配的模型
          </p>
        </div>
      </template>
    </div>
  </ElPopover>
</template>
<style scoped>
:global(.onmyoji-flow-popper.guide-flyout.el-popover) {
  padding: 0;
  max-width: calc(100vw - 20px);
  border-radius: 16px;
  border: 1px solid var(--el-border-color-lighter);
  color: var(--el-text-color-primary);
  background: var(--el-bg-color-overlay);
  box-shadow:
    0 6px 18px rgb(20 30 50 / 10%),
    0 1px 3px rgb(20 30 50 / 4%);
}
.ai-panel button.guide-trigger {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 7px;
  border: none;
  border-radius: 14px;
  min-width: 0;
  font-size: 12px;
  line-height: 20px;
  background: transparent;
  color: var(--el-text-color-primary);
}
.ai-panel button.guide-trigger:hover:enabled,
.ai-panel button.guide-trigger[aria-expanded="true"] {
  background: var(--el-fill-color);
  color: var(--el-text-color-primary);
}
.guide-trigger span,
.open-list span {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.ai-panel button.service-trigger {
  max-width: 44%;
  flex: 0 2 auto;
  color: var(--el-text-color-regular);
}
.service-trigger svg,
.open-list svg {
  flex: none;
  width: 10px;
  height: 10px;
  color: var(--el-text-color-secondary);
}
.ai-panel button.model-trigger {
  flex: 0 1 auto;
  background: var(--el-fill-color-light);
  margin-left: 2px;
}
.model-trigger small {
  font-size: inherit;
  flex: none;
  color: var(--el-text-color-secondary);
}
@container assistant (max-width:268px) {
  .ai-panel button.guide-trigger {
    padding-inline: 4px;
    gap: 2px;
  }
  .service-trigger svg {
    display: none;
  }
}
.picker {
  padding: 6px;
  font: 400 13px/1.45 var(--el-font-family, sans-serif);
  color: var(--el-text-color-primary);
  overflow-wrap: anywhere;
}
.picker * {
  box-sizing: border-box;
}
.picker button {
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 6px;
  border: none;
  background: none;
  color: inherit;
  font: inherit;
  padding: 0;
}
.picker button:disabled {
  opacity: 0.5;
  cursor: default;
}
.picker button:focus-visible,
.slider:has(input:focus-visible) {
  outline: 2px solid var(--el-color-primary);
  outline-offset: -1px;
}
.picker .icon:hover:not(:disabled),
.picker .open-list:hover {
  color: var(--el-color-primary);
}
.picker .row {
  width: 100%;
  min-height: 31px;
  justify-content: space-between;
  text-align: left;
  border-radius: 10px;
  padding: 6px 9px;
  line-height: 19px;
}
.picker .row:hover,
.picker .row:focus-visible {
  background: var(--el-fill-color-light);
}
.row small {
  font-size: 11px;
  margin-left: 7px;
  color: var(--el-text-color-secondary);
}
.row svg,
.icon svg,
.filter svg {
  width: 15px;
  height: 15px;
  flex: none;
}
.row[aria-pressed="true"] svg {
  stroke: currentColor;
  stroke-width: 1.2;
}
.picker .manage,
.picker .manual {
  justify-content: flex-start;
}
.picker .manual {
  color: var(--el-color-primary);
}
.picker .icon {
  width: 26px;
  height: 26px;
  flex: none;
  justify-content: center;
  border-radius: 50%;
  color: var(--el-text-color-secondary);
}
.scroll-list {
  overflow: auto;
  max-height: min(270px, 43dvh);
  overscroll-behavior: contain;
  scrollbar-width: thin;
}
.subhead,
.list-title,
.notice {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  padding: 4px 9px;
  margin: 0;
}
.list-title {
  display: flex;
  align-items: center;
  padding: 0 3px 3px 8px;
  gap: 4px;
}
.list-title span {
  flex: 1;
}
.list-title .icon:first-child {
  margin-left: -7px;
}
.divider {
  height: 1px;
  background: var(--el-border-color-lighter);
  margin: 4px 6px;
}
.filter {
  display: flex;
  align-items: center;
  gap: 6px;
  background: var(--el-fill-color-light);
  border-radius: 9px;
  margin: 1px 3px 6px;
  padding: 6px 8px;
  color: var(--el-text-color-secondary);
}
.filter input {
  background: transparent;
  border: 0;
  min-width: 0;
  flex: 1;
  outline: none;
  font: inherit;
  color: var(--el-text-color-primary);
}
.filter:focus-within {
  box-shadow: 0 0 0 1px var(--el-color-primary-light-5);
}
.dial {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
}
.dial-main {
  display: grid;
  justify-items: center;
  min-width: 0;
  padding-top: 4px;
}
.dial-main strong {
  color: var(--el-color-primary);
  line-height: 19px;
  font-weight: 600;
}
.picker .open-list {
  max-width: 100%;
  min-width: 0;
  color: var(--el-text-color-regular);
  font-size: 12px;
  gap: 1px;
  line-height: 19px;
}
.slider {
  --thumb: 26px;
  position: relative;
  isolation: isolate;
  height: var(--thumb);
  margin: 11px 6px 6px;
  border-radius: 20px;
  box-shadow: inset 0 1px 2px rgb(0 0 0 / 5%);
  background: color-mix(
    in srgb,
    var(--el-text-color-primary) 10%,
    var(--el-bg-color-overlay)
  );
}
.ticks {
  position: absolute;
  inset: 0 calc(var(--thumb) / 2);
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.ticks::before {
  content: "";
  position: absolute;
  left: calc(var(--thumb) / -2);
  top: 0;
  bottom: 0;
  width: calc(var(--position) + var(--thumb) / 2);
  background: #2487ff;
  border-radius: 20px 0 0 20px;
  z-index: -1;
}
.ticks i {
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: rgb(0 0 0 / 17%);
}
.ticks i.filled {
  background: rgb(255 255 255 / 53%);
}
.slider input {
  appearance: none;
  position: relative;
  display: block;
  width: 100%;
  height: 100%;
  margin: 0;
  background: transparent;
  cursor: pointer;
  outline: none;
  touch-action: pan-y;
}
.slider input::-webkit-slider-thumb {
  appearance: none;
  width: var(--thumb);
  height: var(--thumb);
  border: 1px solid rgb(0 0 0 / 6%);
  border-radius: 50%;
  background: white;
  box-shadow: 0 1px 4px rgb(0 0 0 / 16%);
}
.slider input::-moz-range-thumb {
  width: 24px;
  height: 24px;
  border: 1px solid rgb(0 0 0 / 6%);
  border-radius: 50%;
  background: white;
  box-shadow: 0 1px 4px rgb(0 0 0 / 16%);
}
@media (max-width: 719px) {
  .picker .row {
    min-height: 38px;
  }
  .filter input {
    font-size: 16px;
  }
}
@media (prefers-reduced-motion: no-preference) {
  .spin {
    animation: guide-rotate 1s linear infinite;
  }
  @keyframes guide-rotate {
    to {
      transform: rotate(360deg);
    }
  }
}
</style>
