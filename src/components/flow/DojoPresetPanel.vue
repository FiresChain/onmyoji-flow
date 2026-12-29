<script setup lang="ts">
import {
  computed,
  getCurrentInstance,
  nextTick,
  ref,
  watch,
  watchEffect,
} from "vue";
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
  type RegularGuideSettings,
  type regularSwitches,
} from "@/types/dojo";
import type { LinkedResult } from "@/utils/linkedTeams";
import ThemeGallery, { isQuickTheme, themeNames } from "./ThemeGallery.vue";
import { isRegularLongContent } from "@/utils/longContent";
import { getPvpTheme } from "@/configs/pvpThemes";
import type { TeamTemplate } from "@/types/teamTemplate";
import { configBlocks, withGuideOrder } from "@/utils/guideOrder";
import { emptyDojo, emptyRegular } from "@/utils/dojoProject";
import { normalizeGuideRules } from "@/utils/guideRules";
import { cleanTeamText } from "@/utils/teamCodeProjection";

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
  const template =
    props.project.layout === "portrait"
      ? props.templates?.find((item) => item.id === id)
      : undefined;
  if (template) emit("use-custom", template);
  else emit("change", { theme: id, customTemplate: undefined });
}
const configGroupCount = computed(
  () => configBlocks(withGuideOrder(props.project)).length,
);
const legacyCover = computed(
  () =>
    props.project.layout === "cover" && !isRegularLongContent(props.project),
);
const dojo = computed(() => props.project.layout === "dojo");
const pvpTheme = computed(() =>
  dojo.value ? getPvpTheme(props.project.theme) : undefined,
);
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
const regularGuide = computed(() => isRegularLongContent(props.project));
const selectedThemeId = computed(() => custom.value?.id ?? props.project.theme);
const showThemeName = computed(
  () => !themesOpen.value || !isQuickTheme(selectedThemeId.value, dojo.value),
);
const currentThemeName = computed(
  () =>
    custom.value?.name ||
    pvpTheme.value?.name ||
    themeNames[props.project.theme],
);
const basic = computed(
  () =>
    props.project.layout === "portrait" &&
    !props.project.theme &&
    !custom.value,
);
const simple = computed(
  () => legacyCover.value || !!custom.value || basic.value,
);
const directions = [
  ["portrait", "竖版"],
  ["cover", "横版"],
] as const;
const dojoLayouts = [
  ["long", "长图"],
  ["pages", "分页"],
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
type RegularSwitch = (typeof regularSwitches)[number];
type DisplayRegion = "head" | "lineup" | "notes" | "end" | "flat";
const regularSections: Record<
  DisplayRegion,
  ReadonlyArray<readonly [RegularSwitch, string]>
> = {
  head: [
    ["cover", "题图"],
    ["title", "标题"],
    ["subtitle", "副标题"],
    ["author", "作者信息"],
    ["preface", "前言"],
  ],
  lineup: [
    ["numbers", "阵容序号"],
    ["skills", "技能"],
    ["builds", "御魂配置"],
  ],
  notes: [["tactics", "打法说明"]],
  end: [["footer", "页尾"]],
  flat: [],
};
const regularRegions = [
  { key: "head", name: "篇首" },
  { key: "lineup", name: "正文" },
  { key: "end", name: "篇末" },
] as const;
const folded = ref<Partial<Record<DisplayRegion, boolean>>>({
  head: true,
  end: true,
});
function regionParts(key: DisplayRegion): DisplayRegion[] {
  return key === "lineup" ? ["lineup", "notes"] : [key];
}
const displayRegions = computed(() =>
  regularGuide.value ? regularRegions : [{ key: "flat", name: "" } as const],
);
const hasRegularAuthor = computed(() => {
  const author = props.project.regular?.authorContent;
  return !!(
    props.project.byline?.trim() ||
    author?.name.trim() ||
    author?.bio.trim() ||
    author?.avatar.trim()
  );
});
const regularAuthorExpanded = ref(false);
const regularBuildsExpanded = ref(false);
const regularBuildFields = [
  ["mainStats", "二四六号位"],
  ["metric", "计算指标"],
  ["requirements", "属性要求"],
] as const;
const regularTextDraft = ref<{
  title: string;
  note: string;
  prefaceText: string;
  footerText: string;
}>();

function openRegularText() {
  regularTextDraft.value = {
    title: props.project.title,
    note: props.project.note,
    prefaceText: props.project.regular?.prefaceText ?? "",
    footerText: props.project.regular?.footerText ?? "",
  };
}

function saveRegularText() {
  const draft = regularTextDraft.value;
  if (!draft || props.disabled) return;
  emit("change", {
    title: cleanTeamText(draft.title),
    note: cleanTeamText(draft.note),
    regular: {
      ...props.project.regular,
      ...(props.project.layout === "portrait" && {
        prefaceText: cleanTeamText(draft.prefaceText) || undefined,
      }),
      footerText: cleanTeamText(draft.footerText) || undefined,
    },
  });
  regularTextDraft.value = undefined;
}

watch(
  () => props.project,
  () => {
    regularTextDraft.value = undefined;
  },
);

function regularChecked(key: RegularSwitch) {
  if (key === "preface")
    return (
      props.project.regular?.preface ?? !!props.project.regular?.prefaceText
    );
  return (
    (key !== "author" || hasRegularAuthor.value) &&
    props.project.regular?.[key] !== false
  );
}

function updateRegular<K extends keyof RegularGuideSettings>(
  key: K,
  value: RegularGuideSettings[K],
) {
  emit("change", { regular: { ...props.project.regular, [key]: value } });
}

async function toggleRegularSection(key: RegularSwitch, event: Event) {
  const input = event.target as HTMLInputElement;
  updateRegular(key, input.checked);
  await nextTick();
  input.checked = regularChecked(key);
}

watchEffect(() => {
  if (!regularGuide.value || !regularChecked("author"))
    regularAuthorExpanded.value = false;
  if (!regularGuide.value || !regularChecked("builds"))
    regularBuildsExpanded.value = false;
});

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
  const eligibleEntries = new Set(importedEntries.value.map(({ id }) => id));
  return {
    cover: anyContent,
    description: anyContent,
    author: anyContent,
    preface: anyContent,
    lineups,
    builds,
    skills,
    codes: [...battles, ...configs].some(
      ({ entryId }) => entryId && eligibleEntries.has(entryId),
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
  if (basic.value) return false;
  if (custom.value)
    return (
      key === "showQr" &&
      custom.value.graph.nodes.some(
        (n) => n.properties.templateBinding?.kind === "teamQr",
      )
    );
  return key === "showNames" || !legacyCover.value;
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
function showSwitch(region: DisplayRegion, key: (typeof switches)[number][0]) {
  return (
    region === "flat" ||
    (region === "lineup" && key === "showNames") ||
    (region === "notes" && key === "showSpeed") ||
    (region === "end" && key === "showQr")
  );
}
// A custom template may have hidden the QR in its display rules. Let the
// explicit switch reflect and override that preference without changing the template.
const qrHiddenByRule = computed(
  () => !dojo.value && props.project.presentation.rules?.hidden?.includes("qr"),
);
function updateSwitch(key: (typeof switches)[number][0], value: boolean) {
  if (key !== "showQr" || !value || !qrHiddenByRule.value) {
    emit("change", { [key]: value });
    return;
  }
  const { presentation } = props.project;
  emit("change", {
    showQr: true,
    presentation: {
      ...presentation,
      rules: normalizeGuideRules({
        ...presentation.rules,
        hidden: presentation.rules?.hidden?.filter((field) => field !== "qr"),
      }),
    },
  });
}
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
  regularAuthorExpanded.value = false;
  regularBuildsExpanded.value = false;
  const {
    theme,
    customTemplate,
    presentation,
    showNames,
    showSpeed,
    showQr,
    layout,
    dojoLayout,
    longEdition,
  } = dojo.value ? emptyDojo() : emptyRegular();
  const { authorContent, coverUrl, prefaceText, footerText } =
    props.project.regular ?? {};
  emit("change", {
    theme,
    customTemplate,
    presentation,
    showNames,
    showSpeed,
    showQr,
    layout,
    ...(regularGuide.value &&
      props.project.regular && {
        regular:
          authorContent || coverUrl || prefaceText || footerText
            ? {
                ...(authorContent && { authorContent }),
                ...(coverUrl && { coverUrl }),
                ...(prefaceText && { prefaceText }),
                ...(footerText && { footerText }),
              }
            : undefined,
      }),
    ...(dojoLayout
      ? {
          dojoLayout,
          longEdition,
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
            :aria-describedby="
              showThemeName ? detailsId + '-theme-name' : undefined
            "
            @click="themesOpen = !themesOpen"
          >
            主题风格
            <span
              v-if="showThemeName"
              :id="detailsId + '-theme-name'"
              class="theme-current"
              :title="currentThemeName"
              >{{ currentThemeName || "不使用模板" }}</span
            >
          </button>
          <button
            type="button"
            class="content-trigger"
            aria-label="更多主题设置"
            title="更多主题设置"
            :disabled="disabled"
            @click="emit('content-settings', 'theme')"
          >
            <Setting aria-hidden="true" />更多
          </button>
        </div>
        <div :id="detailsId + '-themes'" v-show="themesOpen">
          <ThemeGallery
            compact
            :pvp="dojo"
            :selected="selectedThemeId"
            :templates="project.layout === 'portrait' ? templates : undefined"
            :disabled="disabled"
            @select="selectTheme"
          />
        </div>
      </section>
      <section class="preset-group">
        <h3>{{ longGuide || regularGuide ? "版面分区" : "显示内容" }}</h3>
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
        <div
          v-for="region in longGuide ? [] : displayRegions"
          :key="region.key"
          :class="regularGuide ? 'section-region' : undefined"
          :role="regularGuide ? 'group' : undefined"
          :aria-label="region.name || undefined"
        >
          <h4 v-if="region.name" class="region-heading">
            <button
              type="button"
              class="section-name"
              :aria-controls="detailsId + '-regular-' + region.key"
              :aria-expanded="!folded[region.key]"
              @click="folded[region.key] = !folded[region.key]"
            >
              {{ region.name }}
            </button>
          </h4>
          <div
            :id="detailsId + '-regular-' + region.key"
            v-show="!folded[region.key]"
          >
            <template v-for="part in regionParts(region.key)" :key="part">
              <h5 v-if="region.key === 'lineup'">
                {{ part === "lineup" ? "式神配置" : "说明" }}
              </h5>
              <div
                v-for="[key, label] in visibleSwitches.filter(([key]) =>
                  showSwitch(part, key),
                )"
                :key="key"
                class="preset-row"
              >
                <span>{{ label }}</span>
                <el-switch
                  :aria-label="label"
                  :disabled="disabled || !available(key)"
                  :model-value="
                    available(key) &&
                    project[key] &&
                    !(key === 'showQr' && qrHiddenByRule)
                  "
                  @change="updateSwitch(key, $event === true)"
                  size="small"
                />
              </div>
              <label
                v-if="
                  part === 'end' &&
                  project.showQr &&
                  !qrHiddenByRule &&
                  available('showQr')
                "
                class="preset-row"
                >阵容码位置
                <select
                  :value="project.regular?.qrPosition ?? 'right'"
                  :disabled="disabled"
                  @change="
                    updateRegular(
                      'qrPosition',
                      ($event.target as HTMLSelectElement).value === 'below'
                        ? 'below'
                        : 'right',
                    )
                  "
                >
                  <option value="right">右侧</option>
                  <option value="below">下方</option>
                </select>
              </label>
              <ul v-if="regularSections[part].length">
                <li
                  v-for="[key, label] in regularSections[part].filter(
                    ([key]) =>
                      key !== 'preface' || project.layout === 'portrait',
                  )"
                  :key="key"
                >
                  <div class="section-row">
                    <input
                      :id="`${detailsId}-regular-${key}`"
                      type="checkbox"
                      :aria-label="label"
                      :checked="regularChecked(key)"
                      :disabled="
                        disabled || (key === 'author' && !hasRegularAuthor)
                      "
                      @change="toggleRegularSection(key, $event)"
                    />
                    <button
                      v-if="key === 'author' && regularChecked(key)"
                      type="button"
                      class="section-name"
                      :aria-expanded="regularAuthorExpanded"
                      :aria-controls="
                        regularAuthorExpanded
                          ? `${detailsId}-regular-author-settings`
                          : undefined
                      "
                      :disabled="disabled"
                      @click="regularAuthorExpanded = !regularAuthorExpanded"
                    >
                      {{ label }}
                    </button>
                    <button
                      v-else-if="key === 'builds' && regularChecked('builds')"
                      type="button"
                      class="section-name"
                      aria-label="御魂配置设置"
                      :aria-expanded="regularBuildsExpanded"
                      :aria-controls="
                        regularBuildsExpanded
                          ? detailsId + '-regular-build-settings'
                          : undefined
                      "
                      :disabled="disabled"
                      @click="regularBuildsExpanded = !regularBuildsExpanded"
                    >
                      {{ label }}
                    </button>
                    <label
                      v-else
                      class="section-name"
                      :for="`${detailsId}-regular-${key}`"
                      >{{ label }}</label
                    >
                    <button
                      v-if="key === 'cover' || key === 'author'"
                      type="button"
                      class="content-trigger"
                      :title="'设置' + label"
                      :aria-label="'设置' + label"
                      :disabled="disabled"
                      @click="emit('content-settings', key)"
                    >
                      <Setting aria-hidden="true" />
                    </button>
                    <button
                      v-if="key === 'title'"
                      type="button"
                      class="content-trigger"
                      title="设置文字"
                      aria-label="设置文字"
                      :disabled="disabled"
                      @click="openRegularText"
                    >
                      <Setting aria-hidden="true" />
                    </button>
                  </div>
                  <div
                    v-if="key === 'builds' && regularBuildsExpanded"
                    :id="detailsId + '-regular-build-settings'"
                    class="section-settings"
                    role="group"
                    aria-label="御魂配置设置"
                  >
                    <label class="preset-row"
                      >御魂套装
                      <select
                        :value="project.presentation.suits ?? 'both'"
                        :disabled="disabled"
                        @change="update('suits', $event)"
                      >
                        <option
                          v-for="[value, caption] in displayModes"
                          :key="value"
                          :value="value"
                        >
                          {{ caption }}
                        </option>
                      </select>
                    </label>
                    <div
                      v-for="[field, caption] in regularBuildFields"
                      :key="field"
                      class="preset-row"
                    >
                      <span>{{ caption }}</span>
                      <el-switch
                        size="small"
                        :aria-label="'显示' + caption"
                        :model-value="regularChecked(field)"
                        :disabled="disabled"
                        @change="updateRegular(field, $event === true)"
                      />
                    </div>
                  </div>
                  <div
                    v-if="key === 'author' && regularAuthorExpanded"
                    :id="`${detailsId}-regular-author-settings`"
                    class="section-settings"
                    role="group"
                    aria-label="作者信息设置"
                  >
                    <div
                      v-for="field in authorFields"
                      :key="field"
                      class="preset-row"
                    >
                      <span>{{ authorLabels[field] }}</span>
                      <el-switch
                        size="small"
                        :disabled="disabled"
                        :aria-label="`显示作者${authorLabels[field]}`"
                        :model-value="regularChecked(field)"
                        @change="updateRegular(field, $event === true)"
                      />
                    </div>
                  </div>
                </li>
              </ul>
              <label v-if="part === 'notes'" class="preset-row"
                >阴阳师
                <select
                  :value="project.regular?.master ?? 'auto'"
                  :disabled="disabled"
                  @change="
                    updateRegular(
                      'master',
                      ($event.target as HTMLSelectElement)
                        .value as RegularGuideSettings['master'],
                    )
                  "
                >
                  <option value="auto">自动</option>
                  <option value="icons">图标</option>
                  <option value="text">文字</option>
                  <option value="both">图文</option>
                  <option value="hidden">隐藏</option>
                </select>
              </label>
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
              <label
                v-if="part === 'flat' || part === 'lineup'"
                class="preset-row"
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
                v-if="part === 'flat' && !dojo && !simple"
                class="preset-row"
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
          </div>
        </div>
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
    <el-dialog
      v-if="regularTextDraft"
      :model-value="true"
      class="onmyoji-flow-dialog"
      title="设置文字"
      width="min(460px, 94vw)"
      align-center
      :close-on-click-modal="false"
      @close="regularTextDraft = undefined"
    >
      <el-form
        label-position="top"
        :disabled="disabled"
        @submit.prevent="saveRegularText"
      >
        <el-form-item label="标题">
          <el-input v-model="regularTextDraft.title" />
        </el-form-item>
        <el-form-item label="副标题">
          <el-input v-model="regularTextDraft.note" />
        </el-form-item>
        <el-form-item v-if="project.layout === 'portrait'" label="前言">
          <el-input
            v-model="regularTextDraft.prefaceText"
            type="textarea"
            :rows="3"
          />
        </el-form-item>
        <el-form-item label="页尾">
          <el-input
            v-model="regularTextDraft.footerText"
            type="textarea"
            :rows="3"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="regularTextDraft = undefined">取消</el-button>
        <el-button type="primary" :disabled="disabled" @click="saveRegularText"
          >应用</el-button
        >
      </template>
    </el-dialog>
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
.section-region h4:not(.region-heading)::after {
  content: "";
  flex: 1;
  border-top: 1px solid var(--el-border-color-lighter);
}
.region-heading button {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  padding: 6px 0;
  background: none;
  border: 0;
  cursor: pointer;
  font: inherit;
  font-weight: 600;
  color: var(--el-text-color-primary);
}
.region-heading button:hover {
  color: var(--el-color-primary);
}
.section-region h5 {
  margin: 6px 0 2px;
  font-size: 12px;
  font-weight: 500;
  color: var(--el-text-color-secondary);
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
.theme-heading .content-trigger {
  display: flex;
  gap: 4px;
  width: auto;
  padding-inline: 4px;
  font-size: var(--flow-small, 12px);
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
