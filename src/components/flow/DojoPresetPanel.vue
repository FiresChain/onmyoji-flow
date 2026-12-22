<script setup lang="ts">
import { computed, getCurrentInstance, nextTick, ref, watchEffect } from "vue";
import { Setting } from "@element-plus/icons-vue";
import type { ContentKind } from "@/types/longContent";
import type { TeamPasteChoices } from "@/components/composables/useTeamPasteChoices";
import type { SectionTarget } from "@/utils/longSectionCanvas";
import {
  authorFields,
  longDisplayDefaults,
  type AuthorField,
  type DojoProject,
  type LongDetail,
  type LongDisplayMode,
  type LongSection,
} from "@/types/dojo";
import type { LinkedResult } from "@/utils/linkedTeams";
import ThemeGallery, { themeNames } from "./ThemeGallery.vue";
import type { TeamTemplate } from "@/types/teamTemplate";
import { configBlocks, withGuideOrder } from "@/utils/guideOrder";
import { emptyDojo, emptyRegular } from "@/utils/dojoProject";
import { normalizeGuideRules } from "@/utils/guideRules";

const props = defineProps<{
  project: DojoProject;
  templates?: TeamTemplate[];
  result?: LinkedResult;
  disabled: boolean;
  hasLegacyCards?: boolean;
  pasteChoices?: TeamPasteChoices;
}>();
const emit = defineEmits<{
  change: [patch: Partial<DojoProject>];
  "content-settings": [kind: ContentKind | "theme"];
  "use-custom": [template: TeamTemplate];
  "locate-section": [section: SectionTarget, mode?: "preview"];
}>();
const themesOpen = ref(true);
function selectTheme(id: string) {
  const template = props.templates?.find((item) => item.id === id);
  if (template) emit("use-custom", template);
  else emit("change", { theme: id, customTemplate: undefined });
}
const configGroupCount = computed(
  () => configBlocks(withGuideOrder(props.project)).length,
);
const editedCount = computed(
  () => props.project.entries.filter((e) => e.edited).length,
);
const cover = computed(() => props.project.layout === "cover");
const dojo = computed(() => props.project.layout === "dojo");
const longGuide = computed(
  () => dojo.value && props.project.dojoLayout === "long",
);
const article = computed(
  () => longGuide.value && props.project.longEdition === "article",
);
const importedEntries = computed(() =>
  props.project.entries.filter(
    (e) => !e.edited || e.fingerprint || e.qrModules,
  ),
);
const hasImportedBattle = computed(() =>
  importedEntries.value.some((e) => e.role === "battle"),
);
const hasBattleEntries = computed(() =>
  props.project.entries.some((e) => e.role === "battle"),
);
const custom = computed(() =>
  props.project.layout === "portrait"
    ? props.project.customTemplate
    : undefined,
);
const basic = computed(
  () =>
    props.project.layout === "portrait" &&
    !props.project.theme &&
    !custom.value,
);
const simple = computed(() => cover.value || !!custom.value || basic.value);
const directions = [
  ["portrait", "竖版"],
  ["cover", "横版"],
] as const;
const dojoLayouts = [
  ["long", "长图"],
  ["pages", "分页"],
] as const;
const longEditions = [
  ["article", "基础长图"],
  [undefined, "旧版长图"],
] as const;
type Section = LongSection | "codes";
const regions = computed<{ name: string; sections: [Section, string][] }[]>(
  () => [
    {
      name: "篇首",
      sections: [
        ["cover", "题图"],
        ["description", article.value ? "标题" : "标题与概览"],
        ["author", "作者信息"],
        ["preface", "前言"],
      ],
    },
    {
      name: "正文",
      sections: [
        ["lineups", "翻牌阵容"],
        ["builds", "御魂配置"],
        ["skills", "阴阳师技能"],
      ],
    },
    article.value
      ? {
          name: "篇末",
          sections: [
            ["codes", "阵容码"],
            ["footer", "页尾"],
          ],
        }
      : { name: "附录", sections: [["codes", "阵容码"]] },
  ],
);
const authorLabels: Record<AuthorField, string> = {
  authorAvatar: "头像",
  authorName: "名字",
  authorBio: "简介",
};
type DetailSwitches = Partial<
  Record<Section, ReadonlyArray<readonly [LongDetail, string]>>
>;
const legacyDetailSwitches: DetailSwitches = {
  description: [
    ["title", "显示标题"],
    ["counts", "显示数量说明"],
  ],
  lineups: [["tactics", "显示打法说明"]],
  builds: [
    ["buildNames", "显示配装式神名称"],
    ["requirements", "显示额外要求"],
  ],
  skills: [["skillUse", "显示适用说明"]],
};
const articleDetailSwitches: DetailSwitches = {
  lineups: [
    ["lineupTitle", "显示章节标题"],
    ["badges", "显示多号机御魂标识"],
    ["tactics", "显示打法说明"],
  ],
  builds: [
    ["buildsTitle", "显示章节标题"],
    ["numbers", "显示配置序号"],
    ["requirements", "显示属性要求"],
    ["buildNotes", "显示备注"],
  ],
  skills: [
    ["skillsTitle", "显示章节标题"],
    ["skillLevels", "显示技能等级"],
    ["skillUse", "显示适用说明"],
  ],
  codes: [["codesTitle", "显示章节标题"]],
};
const detailSwitches = computed(() =>
  article.value ? articleDetailSwitches : legacyDetailSwitches,
);
type DisplayKey = keyof typeof longDisplayDefaults;
const displayFields: Partial<Record<Section, [DisplayKey, string][]>> = {
  builds: [
    ["hero", "配装式神"],
    ["soul", "御魂套装"],
  ],
  skills: [
    ["master", "阴阳师"],
    ["skill", "技能"],
  ],
};
const displayModes: [LongDisplayMode, string][] = [
  ["both", "图文"],
  ["icons", "图标"],
  ["text", "文字"],
];
const detailsId = "dojo-section-" + getCurrentInstance()?.uid;
const expanded = ref<Section>();
const qrHint =
  "开启时二维码图片会随画布保存。隐藏后重开需重新导入原图才能恢复。";

const sectionHasContent = computed<Record<Section, boolean>>(() => {
  const result = props.result;
  const battles = result?.battles ?? [];
  const configs = result?.configs ?? [];
  const lineups = battles.length > 0;
  const builds =
    configs.some(({ members }) => members.length) ||
    battles.some(({ members }) =>
      members.some(({ inlineBuild }) => inlineBuild),
    );
  const skills =
    !!result?.skills?.length ||
    battles.some(
      ({ members, alternatives }) =>
        members.find(({ asset }) => asset.library === "onmyoji")?.skills ||
        alternatives?.["0"]?.some((member) => member.skills),
    );
  const anyContent =
    lineups || !!configs.length || skills || !!result?.unresolved?.length;
  const eligibleEntries = new Set(
    importedEntries.value.filter(({ edited }) => !edited).map(({ id }) => id),
  );
  return {
    cover: anyContent,
    description: anyContent,
    author: anyContent,
    preface: anyContent,
    lineups,
    builds,
    skills,
    codes: [...battles, ...configs].some(
      ({ entryId, alternatives }) =>
        entryId && eligibleEntries.has(entryId) && !alternatives,
    ),
    footer: anyContent,
  };
});

function sectionChecked(section: Section) {
  if (section === "codes") return props.project.showQr;
  if (
    section === "description" &&
    !detailChecked("title") &&
    (article.value || !detailChecked("counts"))
  )
    return false;
  if (section === "author")
    return (
      !!props.project.longSections?.author && authorFields.some(detailChecked)
    );
  return (
    props.project.longSections?.[section] ??
    (section !== "preface" && section !== "footer")
  );
}

function canExpand(section: Section) {
  return (
    (section === "author" || !!detailSwitches.value[section]) &&
    sectionChecked(section) &&
    (!props.result || sectionHasContent.value[section])
  );
}

function activateSection(section: Section) {
  if (!canExpand(section)) {
    emit("locate-section", section);
    return;
  }
  if (expanded.value === section) {
    expanded.value = undefined;
    return;
  }
  expanded.value = section;
  if (sectionHasContent.value[section])
    emit("locate-section", section, "preview");
}

watchEffect(() => {
  if (expanded.value && (!longGuide.value || !canExpand(expanded.value)))
    expanded.value = undefined;
});

function detailChecked(detail: LongDetail) {
  const saved = props.project.longDetails?.[detail];
  if (saved !== undefined) return saved;
  if (detail === "buildNames") return props.project.showNames;
  return !["lineupTitle", "pickNames", "skillLevels"].includes(detail);
}

function updateDetail(detail: LongDetail, visible: boolean) {
  emit("change", {
    longDetails: { ...props.project.longDetails, [detail]: visible },
  });
}

function updateLineupNames(showNames: boolean) {
  if (article.value) {
    updateDetail("pickNames", showNames);
    return;
  }
  emit("change", {
    showNames,
    longDetails: {
      ...props.project.longDetails,
      buildNames: detailChecked("buildNames"),
    },
  });
}

function displayMode(key: DisplayKey) {
  return props.project.longDisplay?.[key] ?? longDisplayDefaults[key];
}

function updateDisplay(key: DisplayKey, event: Event) {
  const value = (event.target as HTMLSelectElement).value as LongDisplayMode;
  emit("change", {
    longDisplay: { ...props.project.longDisplay, [key]: value },
  });
}

function updateSection(section: Section, visible: boolean) {
  if (section === "author" && visible && !authorFields.some(detailChecked)) {
    emit("change", {
      longSections: { ...props.project.longSections, author: true },
      longDetails: { ...props.project.longDetails, authorName: true },
    });
    return;
  }
  if (
    section === "description" &&
    visible &&
    !detailChecked("title") &&
    (article.value || !detailChecked("counts"))
  ) {
    emit("change", {
      longSections: { ...props.project.longSections, description: true },
      longDetails: {
        ...props.project.longDetails,
        title: true,
        ...(!article.value && { counts: true }),
      },
    });
    return;
  }
  emit(
    "change",
    section === "codes"
      ? { showQr: visible }
      : { longSections: { ...props.project.longSections, [section]: visible } },
  );
}

async function toggleSection(section: Section, event: Event) {
  const input = event.target as HTMLInputElement;
  const checked = input.checked;
  if (!checked && expanded.value === section) expanded.value = undefined;
  updateSection(section, checked);
  if (
    (section === "preface" || section === "footer") &&
    checked &&
    sectionHasContent.value[section]
  )
    emit("locate-section", section);
  if (section === "author" && checked && sectionHasContent.value.author)
    emit("locate-section", section, "preview");
  await nextTick();
  if (checked && section === "author" && canExpand(section))
    expanded.value = section;
  input.checked = sectionChecked(section);
}

function available(key: string) {
  if (
    basic.value ||
    (key === "showQr" &&
      editedCount.value &&
      editedCount.value === props.project.entries.length)
  )
    return false;
  if (custom.value)
    return (
      key === "showQr" &&
      custom.value.graph.nodes.some(
        (n) => n.properties.templateBinding?.kind === "teamQr",
      )
    );
  return key === "showNames" || !cover.value;
}
const switches = [
  ["showNames", "显示式神名称"],
  ["showSpeed", "显示配速链"],
  ["showQr", "显示阵容码"],
] as const;
const visibleSwitches = computed(() =>
  switches.filter(
    ([key]) =>
      !dojo.value ||
      key === "showNames" ||
      (key === "showSpeed" && hasBattleEntries.value) ||
      (key === "showQr" && importedEntries.value.length),
  ),
);
function updateCodeDescription(visible: boolean) {
  const presentation = props.project.presentation;
  const hidden = (presentation.rules?.hidden ?? []).filter(
    (field) => field !== "note",
  );
  emit("change", {
    presentation: {
      ...presentation,
      rules: normalizeGuideRules({
        ...presentation.rules,
        hidden: visible ? hidden : [...hidden, "note"],
      }),
    },
  });
}

function reset() {
  expanded.value = undefined;
  const {
    theme,
    customTemplate,
    presentation,
    showNames,
    showSpeed,
    showQr,
    layout,
    dojoLayout,
  } = dojo.value ? emptyDojo() : emptyRegular();
  emit("change", {
    theme,
    customTemplate,
    presentation,
    showNames,
    showSpeed,
    showQr,
    layout,
    ...(dojoLayout
      ? {
          dojoLayout,
          longDetails: undefined,
          longDisplay: undefined,
          longSections: {
            ...(props.project.longSections?.preface !== undefined && {
              preface: false,
            }),
            ...(props.project.longSections?.footer !== undefined && {
              footer: false,
            }),
            ...(props.project.longSections?.author !== undefined && {
              author: false,
            }),
          },
        }
      : {}),
  });
}
function update(
  key: "mode" | "names" | "suits" | "crit" | "bounds",
  event: Event,
) {
  const value = (event.target as HTMLSelectElement).value;
  const presentation = { ...props.project.presentation };
  if (key === "crit" || key === "bounds")
    presentation.rules = { ...presentation.rules, [key]: value };
  else Object.assign(presentation, { [key]: value });
  emit("change", { presentation });
}
</script>
<template>
  <section class="dojo-prefs" aria-label="出图预设">
    <header class="prefs-title">
      <h2>出图预设</h2>
      <div class="prefs-actions">
        <button type="button" :disabled="disabled" @click="reset">
          恢复默认
        </button>
      </div>
    </header>
    <div class="prefs-body">
      <section class="preset-group">
        <h3>版式</h3>
        <div v-if="dojo" class="directions" role="group" aria-label="PVP 版式">
          <button
            v-for="[dojoLayout, label] in dojoLayouts"
            :key="dojoLayout"
            type="button"
            :disabled="disabled"
            :aria-pressed="(project.dojoLayout ?? 'pages') === dojoLayout"
            @click="emit('change', { dojoLayout })"
          >
            {{ label }}
          </button>
        </div>
        <div v-else class="directions" role="group" aria-label="画布方向">
          <button
            type="button"
            v-for="[layout, label] in directions"
            :key="layout"
            :disabled="disabled"
            :aria-pressed="project.layout === layout"
            @click="emit('change', { layout })"
          >
            {{ label }}
          </button>
        </div>
        <div
          v-if="longGuide"
          class="directions long-editions"
          role="group"
          aria-label="长图模板"
        >
          <button
            v-for="[edition, label] in longEditions"
            :key="label"
            type="button"
            :disabled="disabled"
            :aria-pressed="project.longEdition === edition"
            @click="emit('change', { longEdition: edition })"
          >
            {{ label }}
          </button>
        </div>
        <div v-if="hasLegacyCards" class="dojo-summary preset-notice">
          旧卡片没有来源数据，预设只调整新导入的阵容。
        </div>
        <div v-if="result" class="dojo-summary" role="status">
          {{ configGroupCount }} 组御魂配置 · {{ result.battles.length }} 套翻牌
          <span v-if="result.skills?.length">
            · {{ result.skills.length }} 项阴阳师技能</span
          >
          <span v-if="result.total">
            · 匹配 {{ result.matched }}/{{ result.total }}</span
          >
        </div>
      </section>
      <section class="preset-group">
        <div class="section-row theme-heading">
          <button
            type="button"
            class="section-name"
            aria-label="主题风格"
            :aria-expanded="themesOpen"
            :aria-controls="detailsId + '-themes'"
            @click="themesOpen = !themesOpen"
          >
            主题风格
            <span
              v-if="
                !themesOpen ||
                basic ||
                (custom && !templates?.some((t) => t.id === custom?.id))
              "
              class="theme-current"
              :title="custom?.name || themeNames[project.theme]"
              >{{
                custom?.name || themeNames[project.theme] || "不使用模板"
              }}</span
            >
          </button>
          <button
            type="button"
            class="content-trigger"
            aria-label="设置主题风格"
            title="设置主题风格"
            :disabled="disabled"
            @click="emit('content-settings', 'theme')"
          >
            <Setting aria-hidden="true" />
          </button>
        </div>
        <div :id="detailsId + '-themes'" v-show="themesOpen">
          <ThemeGallery
            compact
            :selected="custom?.id ?? project.theme"
            :templates="project.layout === 'portrait' ? templates : undefined"
            :disabled="disabled"
            @select="selectTheme"
          />
        </div>
      </section>
      <section class="preset-group">
        <h3>{{ longGuide ? "版面分区" : "显示内容" }}</h3>
        <div v-if="longGuide" class="section-list" aria-label="长图章节">
          <div
            v-for="region in regions"
            :key="region.name"
            class="section-region"
          >
            <h4>{{ region.name }}</h4>
            <ul :aria-label="region.name">
              <li v-for="[section, label] in region.sections" :key="section">
                <div class="section-row">
                  <input
                    type="checkbox"
                    :aria-label="label"
                    :checked="sectionChecked(section)"
                    :disabled="
                      disabled || (!!result && !sectionHasContent[section])
                    "
                    :title="section === 'codes' ? qrHint : undefined"
                    @change="toggleSection(section, $event)"
                  />
                  <button
                    type="button"
                    class="section-name"
                    :aria-label="
                      canExpand(section) ? `${label}设置` : `定位到${label}`
                    "
                    :aria-expanded="
                      canExpand(section) ? expanded === section : undefined
                    "
                    :aria-controls="
                      expanded === section
                        ? `${detailsId}-${section}`
                        : undefined
                    "
                    :disabled="
                      disabled ||
                      !sectionChecked(section) ||
                      (!canExpand(section) && !sectionHasContent[section])
                    "
                    @click="activateSection(section)"
                  >
                    {{ label }}
                  </button>
                  <span
                    v-if="result && !sectionHasContent[section]"
                    class="section-empty"
                  >
                    暂无内容
                  </span>
                  <button
                    v-if="section === 'cover' || section === 'author'"
                    type="button"
                    class="content-trigger"
                    :disabled="disabled"
                    :title="'设置' + label"
                    :aria-label="'设置' + label"
                    @click.stop="emit('content-settings', section)"
                  >
                    <Setting aria-hidden="true" />
                  </button>
                </div>
                <div
                  v-if="expanded === section && canExpand(section)"
                  :id="`${detailsId}-${section}`"
                  class="section-settings"
                  role="group"
                  :aria-label="`${label}设置`"
                >
                  <template v-if="section === 'author'">
                    <div
                      v-for="field in authorFields"
                      :key="field"
                      class="preset-row"
                    >
                      <button
                        type="button"
                        class="author-field"
                        :disabled="
                          disabled ||
                          !detailChecked(field) ||
                          !sectionHasContent.author
                        "
                        :aria-label="`定位到作者${authorLabels[field]}`"
                        @click="emit('locate-section', field)"
                      >
                        {{ authorLabels[field] }}
                      </button>
                      <el-switch
                        size="small"
                        :disabled="disabled"
                        :aria-label="`显示作者${authorLabels[field]}`"
                        :model-value="detailChecked(field)"
                        @change="updateDetail(field, $event === true)"
                      />
                    </div>
                  </template>
                  <template v-if="section === 'lineups'">
                    <div class="preset-row">
                      <span>显示式神名称</span>
                      <el-switch
                        aria-label="显示式神名称"
                        :disabled="disabled"
                        :model-value="
                          article
                            ? detailChecked('pickNames')
                            : project.showNames
                        "
                        size="small"
                        @change="updateLineupNames($event === true)"
                      />
                    </div>
                    <div v-if="!result || hasImportedBattle" class="preset-row">
                      <span>显示配速链</span>
                      <el-switch
                        aria-label="显示配速链"
                        :disabled="disabled"
                        :model-value="project.showSpeed"
                        size="small"
                        @change="emit('change', { showSpeed: $event === true })"
                      />
                    </div>
                    <div v-if="hasImportedBattle" class="preset-row">
                      <span>显示码内说明</span>
                      <el-switch
                        aria-label="显示码内说明"
                        :disabled="disabled"
                        :model-value="
                          !project.presentation.rules?.hidden?.includes('note')
                        "
                        size="small"
                        @change="updateCodeDescription($event === true)"
                      />
                    </div>
                  </template>
                  <div
                    v-for="[detail, detailLabel] in detailSwitches[section]"
                    :key="detail"
                    class="preset-row"
                  >
                    <span>{{ detailLabel }}</span>
                    <el-switch
                      :aria-label="detailLabel"
                      :disabled="disabled"
                      :model-value="detailChecked(detail)"
                      size="small"
                      @change="updateDetail(detail, $event === true)"
                    />
                  </div>
                  <template v-if="article">
                    <label
                      v-for="[key, displayLabel] in displayFields[section]"
                      :key="key"
                      class="preset-row"
                    >
                      {{ displayLabel }}
                      <select
                        :value="displayMode(key)"
                        :disabled="disabled"
                        @change="updateDisplay(key, $event)"
                      >
                        <option
                          v-for="[mode, modeLabel] in displayModes"
                          :key="mode"
                          :value="mode"
                        >
                          {{ modeLabel }}
                        </option>
                      </select>
                    </label>
                  </template>
                  <label
                    v-if="
                      (section === 'lineups' &&
                        (!article || detailChecked('pickNames'))) ||
                      (section === 'builds' &&
                        (!canExpand('lineups') ||
                          (article && !detailChecked('pickNames'))))
                    "
                    class="preset-row"
                    >名称写法
                    <select
                      :value="project.presentation.names || 'full'"
                      :disabled="
                        disabled ||
                        (article
                          ? !detailChecked('pickNames') &&
                            displayMode('hero') === 'icons'
                          : !project.showNames && !detailChecked('buildNames'))
                      "
                      @change="update('names', $event)"
                    >
                      <option value="full">全名</option>
                      <option value="short">简称</option>
                    </select>
                  </label>
                </div>
              </li>
            </ul>
          </div>
        </div>
        <div v-if="editedCount" class="dojo-summary">
          {{ editedCount }} 份手动创建或已修改的阵容不显示二维码。
        </div>
        <template v-if="!longGuide">
          <div
            v-for="[key, label] in visibleSwitches"
            :key="key"
            class="preset-row"
            :title="key === 'showQr' ? qrHint : undefined"
          >
            <span>{{ label }}</span>
            <el-switch
              :aria-label="label"
              :disabled="disabled || !available(key)"
              :model-value="available(key) && project[key]"
              @change="emit('change', { [key]: $event })"
              size="small"
            />
          </div>
          <div v-if="dojo && hasImportedBattle" class="preset-row">
            <span>显示码内说明</span>
            <el-switch
              aria-label="显示码内说明"
              :disabled="disabled"
              :model-value="
                !project.presentation.rules?.hidden?.includes('note')
              "
              @change="updateCodeDescription($event === true)"
              size="small"
            />
          </div>
          <label class="preset-row"
            >名称写法
            <select
              :value="project.presentation.names || 'full'"
              :disabled="
                disabled || !project.showNames || !available('showNames')
              "
              @change="update('names', $event)"
            >
              <option value="full">全名</option>
              <option value="short">简称</option>
            </select>
          </label>
          <label
            class="preset-row"
            v-if="project.layout === 'portrait' && !simple"
            >御魂套装
            <select
              :value="
                project.theme === 'builtin-white'
                  ? 'text'
                  : (project.presentation.suits ?? 'both')
              "
              :disabled="disabled || project.theme === 'builtin-white'"
              @change="update('suits', $event)"
            >
              <option value="both">图文</option>
              <option value="icons">图标</option>
              <option value="text">文字</option>
            </select>
          </label>
        </template>
      </section>
      <section
        class="preset-group"
        v-if="!simple && (!dojo || project.entries.length)"
      >
        <h3>攻略表达</h3>
        <label class="preset-row"
          >表达方式
          <select
            :value="project.presentation.mode || 'suggested'"
            :disabled="disabled"
            @change="update('mode', $event)"
          >
            <option value="suggested">攻略建议</option>
            <option value="exact">按码简写</option>
            <option value="original">原始明细</option>
          </select>
        </label>
        <template v-if="project.presentation.mode !== 'original'">
          <label class="preset-row"
            >属性区间
            <select
              :value="project.presentation.rules?.bounds || 'compact'"
              :disabled="disabled"
              @change="update('bounds', $event)"
            >
              <option value="compact">省略默认端点</option>
              <option value="full">完整区间</option>
            </select>
          </label>
          <label
            class="preset-row"
            v-if="
              project.presentation.mode === 'suggested' &&
              project.presentation.rules?.bounds !== 'full'
            "
            >暴击写法
            <select
              :value="project.presentation.rules?.crit || 'short'"
              :disabled="disabled"
              @change="update('crit', $event)"
            >
              <option value="short">满暴 / 80暴</option>
              <option value="numeric">保留数值</option>
            </select>
          </label>
        </template>
      </section>
      <section v-if="pasteChoices" class="preset-group">
        <h3>粘贴偏好</h3>
        <label class="preset-row"
          >识别到阵容码
          <select v-model="pasteChoices.settings.mode" :disabled="disabled">
            <option value="auto">自动转换</option>
            <option value="ask">每次询问</option>
            <option value="image">仅粘贴图片</option>
          </select>
        </label>
        <label class="preset-row"
          >当前画布重复
          <select v-model="pasteChoices.settings.repeat" :disabled="disabled">
            <option value="ask">每次询问</option>
            <option value="convert">再次生成阵容</option>
            <option value="image">仅粘贴图片</option>
          </select>
        </label>
      </section>
    </div>
  </section>
</template>
<style scoped>
.dojo-prefs {
  color: var(--el-text-color-primary);
  font-size: var(--flow-text, 13px);
  background: var(--el-bg-color);
}

.prefs-title {
  box-sizing: border-box;
  position: sticky;
  z-index: 2;
  top: 0;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0 4px;
  min-height: var(--flow-panel-head, 40px);
  padding-inline: 12px;
  border-bottom: 1px solid var(--el-border-color-lighter);
  background: var(--el-bg-color);
}

.prefs-title h2 {
  margin: 0;
  font-size: var(--flow-heading, 14px);
  font-weight: 600;
}

.prefs-actions {
  display: flex;
  gap: 4px;
}

.prefs-body {
  padding: 8px 12px 12px;
}

.preset-group + .preset-group {
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid var(--el-border-color-lighter);
}

.preset-group h3 {
  margin: 0 0 8px;
  font-size: inherit;
  font-weight: 600;
}

.prefs-body button,
.prefs-title button {
  box-sizing: border-box;
  padding: 0;
  border: 1px solid transparent;
  border-radius: var(--flow-radius, 5px);
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;
}

.prefs-body button:disabled,
.prefs-title button:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.prefs-body button:focus-visible,
.prefs-title button:focus-visible,
select:focus-visible {
  outline: 2px solid var(--el-color-primary);
  outline-offset: -2px;
}

.prefs-actions button {
  min-height: var(--flow-control, 28px);
  padding-inline: 4px;
  color: var(--el-text-color-regular);
  white-space: nowrap;
}

.prefs-actions button:hover:enabled {
  background: var(--el-fill-color-light);
}

.directions {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 4px;
}

.long-editions {
  margin-top: 4px;
}

.directions button {
  min-height: var(--flow-control, 28px);
  padding: 4px 8px;
  border-color: var(--el-border-color);
  color: var(--el-text-color-regular);
}

.directions button:where(:hover:enabled) {
  background: var(--el-fill-color-light);
}

.directions button[aria-pressed="true"] {
  border-color: var(--el-color-primary-light-5);
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
  font-weight: 600;
}

.dojo-summary {
  margin-top: 8px;
  color: var(--el-text-color-secondary);
  font-size: var(--flow-small, 12px);
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.preset-notice {
  padding-inline-start: 8px;
  border-inline-start: 2px solid var(--el-color-warning);
}

.theme-heading {
  margin-bottom: 5px;
}
.theme-heading .section-name {
  font-weight: 600;
  white-space: nowrap;
}
.theme-heading .section-name[aria-expanded] {
  min-width: 0;
  padding-inline-start: 0;
  background: transparent;
  color: inherit;
}
.theme-current {
  order: 1;
  margin-inline-start: auto;
  font-weight: 400;
  color: var(--el-text-color-secondary);
  font-size: var(--flow-small, 12px);
  text-overflow: ellipsis;
  overflow: hidden;
  white-space: nowrap;
  max-width: 46%;
}
.section-region + .section-region {
  margin-top: 8px;
}
.section-region h4 {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 0 2px;
  font-size: 12px;
  font-weight: 500;
  color: var(--el-text-color-regular);
}
.section-region h4::after {
  content: "";
  flex: 1;
  border-top: 1px solid var(--el-border-color-lighter);
}
.section-region ul {
  margin: 0;
  padding: 0;
  list-style: none;
}

.section-row {
  display: flex;
  align-items: center;
  min-height: var(--flow-control, 28px);
}

.section-row > input {
  flex: none;
  width: 14px;
  height: 14px;
  margin: 0 4px;
  accent-color: var(--el-color-primary);
  cursor: pointer;
}

.section-row > input:disabled {
  cursor: not-allowed;
}

.section-row .content-trigger {
  display: grid;
  place-items: center;
  flex: none;
  width: var(--flow-control, 28px);
  height: var(--flow-control, 28px);
  padding: 0;
  color: var(--el-text-color-secondary);
}
.content-trigger svg {
  width: 16px;
  height: 16px;
}

.section-row .section-name {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1;
  min-height: var(--flow-control, 28px);
  padding-inline: 8px;
  text-align: start;
}

.section-name[aria-expanded]::after {
  content: "";
  width: 5px;
  height: 5px;
  border-right: 1.5px solid currentColor;
  border-bottom: 1.5px solid currentColor;
  transform: rotate(-45deg);
  opacity: 0.75;
}

.section-row .section-name[aria-expanded="true"] {
  color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
}

.section-name[aria-expanded="true"]::after {
  transform: translateY(-1px) rotate(45deg);
}

.author-field {
  flex: 1;
  text-align: start;
}
.author-field:hover:enabled,
.section-row button:hover:enabled {
  background: var(--el-fill-color-light);
  color: var(--el-color-primary);
}

.section-empty {
  color: var(--el-text-color-secondary);
  font-size: var(--flow-small, 12px);
  white-space: nowrap;
}

.section-settings {
  margin: 2px 0 6px 26px;
  padding-inline-start: 8px;
  border-inline-start: 1px solid var(--el-border-color-lighter);
}

.preset-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: var(--flow-control, 28px);
}

.preset-row + .preset-row {
  margin-top: 4px;
}

.preset-row select {
  width: min(120px, 56%);
  box-sizing: border-box;
  min-height: var(--flow-control, 28px);
  min-width: 0;
  padding: 4px 8px;
  border: 1px solid var(--el-border-color);
  border-radius: var(--flow-radius, 5px);
  background: var(--el-bg-color);
  color: var(--el-text-color-primary);
  font: inherit;
}

.preset-row select:disabled {
  background: var(--el-disabled-bg-color);
  color: var(--el-disabled-text-color);
  cursor: not-allowed;
}
</style>
