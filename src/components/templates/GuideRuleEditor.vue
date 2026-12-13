<script setup lang="ts">
import { computed, reactive, ref } from "vue";
import {
  getAssetDataSource,
  isAssetCatalogLoaded,
} from "@/configs/assetCatalog";
import type {
  GuideHiddenField,
  GuideMode,
  GuidePresentation,
  GuideRules,
  GuideSection,
  TeamTemplateData,
} from "@/types/teamTemplate";
import {
  DEFAULT_HIGHLIGHT,
  isGuideSuitKey,
  normalizeGuideRules,
} from "@/utils/guideRules";

const props = defineProps<{
  modelValue?: GuideRules;
  freeLayout?: boolean;
  available?: ReadonlySet<string>;
  data?: TeamTemplateData;
  mode: GuideMode;
  names: NonNullable<GuidePresentation["names"]>;
  details: NonNullable<GuidePresentation["details"]>;
}>();
const emit = defineEmits<{
  "update:modelValue": [value: GuideRules | undefined];
}>();

const aliasGroups = [
  { kind: "heroes", title: "式神简称", source: "式神全名" },
  { kind: "suits", title: "御魂简称", source: "首个套装全名" },
] as const;
type AliasKind = (typeof aliasGroups)[number]["kind"];
const emptyAlias = () => ({
  first: "",
  second: "",
  alias: "",
  originalKey: "",
  error: "",
});
const drafts = reactive({ heroes: emptyAlias(), suits: emptyAlias() });
const error = ref("");
const keys = (values: string[]) => [...new Set(values.filter(Boolean))];
const selectable = computed(() => {
  const members = (props.data?.members ?? [])
    .slice(1)
    .filter((m) => m.occupied);
  const heroes = keys(members.map((m) => m.main?.name ?? ""));
  const suits = keys(
    members
      .filter((m) => !m.yuhunDisabled)
      .map((m) => m.fields?.sets ?? "")
      .filter(isGuideSuitKey),
  );
  const fromCatalog = (library: "shikigami" | "yuhun", live: string[]) =>
    isAssetCatalogLoaded()
      ? keys(
          getAssetDataSource(library, "zh")
            .filter((asset) => library !== "yuhun" || asset.id !== "300000")
            .map((asset) => asset.name),
        )
          .filter((name) => !live.includes(name))
          .sort((a, b) => a.localeCompare(b, "zh"))
      : [];
  return {
    heroes: { live: heroes, catalog: fromCatalog("shikigami", heroes) },
    suits: {
      live: suits,
      catalog: fromCatalog("yuhun", suits).filter(isGuideSuitKey),
    },
  };
});

const fieldLabels: Record<GuideHiddenField, string> = {
  mainStats: "主属性",
  metric: "评分及其他门槛",
  highestStat: "最高属性",
  ranges: "属性范围（暴击单列）",
  crit: "暴击要求",
  bonus: "计算加成",
  skills: "技能",
  note: "说明",
  qr: "二维码",
};
const visibleFields = computed(() =>
  (Object.keys(fieldLabels) as GuideHiddenField[]).filter(
    (key) => !props.freeLayout || !props.available || props.available.has(key),
  ),
);
const sectionLabels: Record<GuideSection, string> = {
  speed: "配速",
  members: "成员",
  summary: "全队要点",
};
const defaultOrder = computed<GuideSection[]>(() =>
  props.details === "focus"
    ? ["speed", "summary", "members"]
    : ["speed", "members", "summary"],
);
const order = computed(() => props.modelValue?.order ?? defaultOrder.value);
const visibleSections = computed(() =>
  order.value.filter(
    (section) => section !== "summary" || props.details !== "member",
  ),
);
const hidden = computed(() => props.modelValue?.hidden ?? []);
const swatches = [
  { label: "默认赤橙", color: DEFAULT_HIGHLIGHT },
  { label: "深青", color: "#08695f" },
  { label: "靛蓝", color: "#334c9b" },
  { label: "深紫", color: "#783f91" },
];
const highlight = computed(
  () => props.modelValue?.highlight ?? DEFAULT_HIGHLIGHT,
);

function apply(patch: Partial<GuideRules>) {
  const next = normalizeGuideRules({ ...props.modelValue, ...patch });
  emit("update:modelValue", next);
}

function update(patch: Partial<GuideRules>) {
  try {
    apply(patch);
    error.value = "";
  } catch (cause) {
    error.value = (cause as Error).message;
  }
}

function editAlias(kind: AliasKind, key: string) {
  const [first, second = ""] = key.split("\n");
  const alias = props.modelValue?.[kind]?.[key];
  Object.assign(drafts[kind], {
    first,
    second,
    alias: alias ?? "",
    originalKey: alias ? key : "",
    error: "",
  });
}

function selectAlias(kind: AliasKind, event: Event) {
  const select = event.target as HTMLSelectElement;
  editAlias(kind, select.value);
  select.value = "";
}

function saveAlias(kind: AliasKind, event?: KeyboardEvent) {
  if (event?.isComposing) return;
  event?.preventDefault();
  const draft = drafts[kind];
  const key = [draft.first.trim(), draft.second.trim()]
    .filter(Boolean)
    .join("\n");
  if (!draft.first.trim() || !draft.alias.trim()) {
    draft.error = "请填写原名和简称。";
    return;
  }
  const aliases = { ...props.modelValue?.[kind] };
  if (
    draft.originalKey !== key &&
    Object.prototype.hasOwnProperty.call(aliases, key)
  ) {
    draft.error = "该原名已有自定义简称。";
    return;
  }
  if (draft.originalKey && draft.originalKey !== key)
    delete aliases[draft.originalKey];
  try {
    apply({ [kind]: { ...aliases, [key]: draft.alias.trim() } });
    Object.assign(draft, emptyAlias());
  } catch (cause) {
    draft.error = (cause as Error).message;
  }
}

function removeAlias(kind: AliasKind, key: string) {
  const aliases = { ...props.modelValue?.[kind] };
  delete aliases[key];
  update({ [kind]: aliases });
  if (drafts[kind].originalKey === key)
    Object.assign(drafts[kind], emptyAlias());
}

function setVisible(field: GuideHiddenField, event: Event) {
  const visible = (event.target as HTMLInputElement).checked;
  update({
    hidden: visible
      ? hidden.value.filter((key) => key !== field)
      : [...hidden.value, field],
  });
}

function setHighlight(color: string) {
  update({ highlight: color === DEFAULT_HIGHLIGHT ? undefined : color });
}

function move(section: GuideSection, distance: -1 | 1) {
  const other =
    visibleSections.value[visibleSections.value.indexOf(section) + distance];
  if (!other) return;
  const next = order.value.map((item) =>
    item === section ? other : item === other ? section : item,
  );
  update({
    order: next.every((item, index) => item === defaultOrder.value[index])
      ? undefined
      : next,
  });
}

function reset() {
  Object.assign(drafts.heroes, emptyAlias());
  Object.assign(drafts.suits, emptyAlias());
  error.value = "";
  emit("update:modelValue", undefined);
}
</script>

<template>
  <details class="rule-editor">
    <summary>
      自定义规则<span v-if="modelValue" class="rule-status">已设置</span>
    </summary>
    <p v-if="mode === 'original'" class="rule-hint">
      原始明细暂停应用自定义规则。切换表达方式后继续使用这些设置。
    </p>
    <fieldset
      class="rule-fields"
      :disabled="mode === 'original'"
      aria-label="自定义规则"
    >
      <details
        v-for="{ kind, title, source } in aliasGroups"
        :key="kind"
        class="rule-group"
      >
        <summary>{{ title }}</summary>
        <p v-if="kind === 'heroes'" class="rule-hint">
          「式神名称」选为「简称」时使用。{{
            names === "full" ? "当前显示全名。" : ""
          }}
        </p>
        <p v-else class="rule-hint">
          用于套装文字。支持单个或两个确定套装，双套按原码顺序填写。
        </p>
        <ul
          v-if="Object.keys(modelValue?.[kind] ?? {}).length"
          class="rule-list"
        >
          <li v-for="(alias, key) in modelValue?.[kind]" :key="key">
            <span class="rule-alias-name"
              >{{ key.replaceAll("\n", " + ") }} →
              <strong>{{ alias }}</strong></span
            >
            <span class="rule-actions">
              <button
                type="button"
                :aria-label="'修改' + title + ' ' + key.replaceAll('\n', ' + ')"
                @click="editAlias(kind, key)"
              >
                修改
              </button>
              <button
                type="button"
                :aria-label="'移除' + title + ' ' + key.replaceAll('\n', ' + ')"
                @click="removeAlias(kind, key)"
              >
                移除
              </button>
            </span>
          </li>
        </ul>
        <label
          v-if="selectable[kind].live.length || selectable[kind].catalog.length"
          class="rule-control"
        >
          <span>从本队或素材目录选取</span>
          <select @change="selectAlias(kind, $event)">
            <option value="">选取原名</option>
            <optgroup v-if="selectable[kind].live.length" label="本队">
              <option
                v-for="key in selectable[kind].live"
                :key="key"
                :value="key"
              >
                {{ key.replaceAll("\n", " + ") }}
              </option>
            </optgroup>
            <optgroup v-if="selectable[kind].catalog.length" label="素材目录">
              <option
                v-for="key in selectable[kind].catalog"
                :key="key"
                :value="key"
              >
                {{ key }}
              </option>
            </optgroup>
          </select>
        </label>
        <div class="rule-grid">
          <label class="rule-control">
            <span>{{ source }}</span>
            <input
              v-model="drafts[kind].first"
              type="text"
              @input="drafts[kind].error = ''"
              @keydown.enter="saveAlias(kind, $event)"
            />
          </label>
          <label v-if="kind === 'suits'" class="rule-control">
            <span>第二个套装（选填）</span>
            <input
              v-model="drafts[kind].second"
              type="text"
              @input="drafts[kind].error = ''"
              @keydown.enter="saveAlias(kind, $event)"
            />
          </label>
          <label class="rule-control">
            <span>简称（1–12 字）</span>
            <input
              v-model="drafts[kind].alias"
              type="text"
              :aria-invalid="drafts[kind].error ? 'true' : undefined"
              @input="drafts[kind].error = ''"
              @keydown.enter="saveAlias(kind, $event)"
            />
          </label>
          <div class="rule-actions">
            <button type="button" class="rule-save" @click="saveAlias(kind)">
              应用简称
            </button>
            <button
              v-if="drafts[kind].originalKey"
              type="button"
              @click="Object.assign(drafts[kind], emptyAlias())"
            >
              取消
            </button>
          </div>
        </div>
        <p v-if="drafts[kind].error" class="rule-error" role="alert">
          {{ drafts[kind].error }}
        </p>
      </details>

      <details class="rule-group">
        <summary>数值与强调</summary>
        <div class="rule-grid">
          <label class="rule-control">
            <span>属性范围</span>
            <select
              :value="modelValue?.bounds ?? 'compact'"
              @change="
                update({
                  bounds:
                    ($event.target as HTMLSelectElement).value === 'full'
                      ? 'full'
                      : undefined,
                })
              "
            >
              <option value="compact">简化区间</option>
              <option value="full">完整区间</option>
            </select>
          </label>
          <label class="rule-control">
            <span>暴击表达</span>
            <select
              :value="modelValue?.crit ?? 'short'"
              @change="
                update({
                  crit:
                    ($event.target as HTMLSelectElement).value === 'numeric'
                      ? 'numeric'
                      : undefined,
                })
              "
            >
              <option value="short">允许简写</option>
              <option value="numeric">显示原数值</option>
            </select>
          </label>
        </div>
        <p class="rule-hint">
          完整区间保留属性上下限，配速链用明确区间表示。简化区间可搭配「显示原数值」保留暴击下限。
        </p>
        <div class="rule-colors" role="group" aria-label="强调色">
          <span>强调色</span>
          <button
            v-for="swatch in swatches"
            :key="swatch.color"
            type="button"
            class="rule-swatch"
            :style="{ '--rule-swatch': swatch.color }"
            :aria-label="swatch.label"
            :title="swatch.label"
            :aria-pressed="highlight === swatch.color"
            @click="setHighlight(swatch.color)"
          ></button>
          <input
            type="color"
            aria-label="自选强调色"
            title="自选强调色"
            :value="highlight"
            @change="setHighlight(($event.target as HTMLInputElement).value)"
          />
        </div>
      </details>

      <details v-if="visibleFields.length" class="rule-group">
        <summary>{{ freeLayout ? "字段显示" : "字段显示与区块顺序" }}</summary>
        <div class="rule-checks" role="group" aria-label="在成图中显示">
          <label v-for="field in visibleFields" :key="field">
            <input
              type="checkbox"
              :checked="!hidden.includes(field)"
              @change="setVisible(field, $event)"
            />
            <span>{{ fieldLabels[field] }}</span>
          </label>
        </div>
        <p
          v-if="visibleFields.includes('qr') && hidden.includes('qr')"
          class="rule-hint"
        >
          二维码已隐藏，导出的图片无法扫码导入。
        </p>
        <ol
          v-if="!freeLayout"
          class="rule-list rule-order"
          aria-label="成图区块顺序"
        >
          <li v-for="(section, index) in visibleSections" :key="section">
            <span>{{ index + 1 }}. {{ sectionLabels[section] }}</span>
            <span class="rule-actions">
              <button
                type="button"
                :aria-label="'上移' + sectionLabels[section]"
                :disabled="index === 0"
                @click="move(section, -1)"
              >
                上移
              </button>
              <button
                type="button"
                :aria-label="'下移' + sectionLabels[section]"
                :disabled="index === visibleSections.length - 1"
                @click="move(section, 1)"
              >
                下移
              </button>
            </span>
          </li>
        </ol>
      </details>
      <button v-if="modelValue" type="button" class="rule-reset" @click="reset">
        重置自定义规则
      </button>
      <p v-if="error" class="rule-error" role="alert">{{ error }}</p>
    </fieldset>
  </details>
</template>

<style scoped>
.rule-editor {
  --rule-border: var(--el-border-color, #c9d9d5);
  min-inline-size: 0;
  margin-top: 10px;
  border-top: 1px solid var(--rule-border);
  color: var(--el-text-color-primary, #263d39);
  font-size: 13px;
  line-height: 1.5;
}
summary {
  padding: 8px 0;
  cursor: pointer;
  font-weight: 600;
}
.rule-status {
  margin-inline-start: 8px;
  color: var(--el-text-color-secondary, #526c66);
  font-size: 12px;
  font-weight: 400;
}
.rule-fields {
  min-inline-size: 0;
  margin: 0;
  padding: 0;
  border: 0;
}
.rule-group {
  padding-inline: 8px;
  border: 1px solid var(--rule-border);
  border-radius: 6px;
  margin-bottom: 6px;
}
.rule-group[open] {
  padding-bottom: 8px;
}
.rule-grid,
.rule-checks {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(110px, 100%), 1fr));
  gap: 5px 8px;
  align-items: end;
}
.rule-control {
  display: grid;
  gap: 2px;
  min-width: 0;
}
.rule-group > .rule-control {
  margin-bottom: 6px;
}
input[type="text"],
select,
button {
  box-sizing: border-box;
  min-height: 34px;
  min-width: 0;
  border: 1px solid var(--rule-border);
  border-radius: 5px;
  background: var(--el-fill-color-blank, #fff);
  color: inherit;
  font: inherit;
  padding: 3px 6px;
}
input[type="text"],
select {
  width: 100%;
}
button,
.rule-checks label {
  cursor: pointer;
}
button:disabled {
  opacity: 0.45;
  cursor: default;
}
:is(summary, button, input, select):focus-visible {
  outline: 2px solid var(--el-color-primary, #08695f);
  outline-offset: 1px;
}
.rule-save,
.rule-reset {
  justify-self: start;
  color: var(--el-color-primary-dark-2, #075e50);
}
.rule-hint,
.rule-error {
  margin: 3px 0 7px;
  font-size: 12px;
  color: var(--el-text-color-regular, #526c66);
}
.rule-error {
  color: var(--el-color-danger-dark-2, #a7392d);
}
.rule-list {
  margin: 0 0 6px;
  padding: 0;
  list-style: none;
}
.rule-list li,
.rule-actions,
.rule-colors {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
}
.rule-list li {
  justify-content: space-between;
  padding-block: 3px;
  border-bottom: 1px solid var(--rule-border);
}
.rule-alias-name {
  min-width: 0;
  overflow-wrap: anywhere;
}
.rule-colors {
  margin-top: 5px;
}
.rule-colors span {
  margin-inline-end: 3px;
}
.rule-swatch,
input[type="color"] {
  width: 34px;
  height: 34px;
  border: 1px solid var(--rule-border);
  border-radius: 5px;
  padding: 3px;
  background: #fff;
  cursor: pointer;
}
.rule-swatch::before {
  display: block;
  width: 100%;
  height: 100%;
  background: var(--rule-swatch);
  border-radius: 2px;
  content: "";
}
.rule-swatch[aria-pressed="true"] {
  border-color: var(--rule-swatch);
  box-shadow: inset 0 0 0 1px var(--rule-swatch);
}
.rule-checks label {
  min-height: 32px;
  display: flex;
  align-items: center;
  gap: 5px;
}
.rule-checks input {
  margin: 0;
  accent-color: var(--el-color-primary, #08695f);
}
.rule-order {
  margin-top: 5px;
}
@media (pointer: coarse) {
  .rule-group summary,
  .rule-checks label,
  input,
  select,
  button {
    min-height: 44px;
  }
  input[type="text"],
  select {
    font-size: 16px;
  }
  .rule-swatch,
  input[type="color"] {
    width: 44px;
    height: 44px;
  }
  .rule-checks input {
    min-height: 0;
  }
}
</style>
