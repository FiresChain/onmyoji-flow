<script setup lang="ts">
import {
  computed,
  inject,
  nextTick,
  onBeforeUnmount,
  reactive,
  shallowRef,
  ref,
  watch,
  type Ref,
} from "vue";
import {
  EditPen,
  Key,
  SetUp,
  Picture,
  User,
  PictureFilled,
  Brush,
} from "@element-plus/icons-vue";
import { useGlobalMessage } from "@/ts/useGlobalMessage";
import { useSafeI18n } from "@/ts/useSafeI18n";
import {
  guideCredentialsKey,
  type GuideModelSettings,
  type GuidePresetSettings,
  type GuideService,
  type GuideSettingsTarget,
} from "@/utils/guideLab/credentials";
import { guidePresets, type GuidePreset } from "@/utils/guideLab/presets";
import {
  readNodeCreateSizeConfig,
  cloneNodeCreateSizeConfig,
  DEFAULT_NODE_CREATE_SIZE_CONFIG,
  type NodeCreateSizeConfig,
} from "@/utils/nodeCreateSizeConfig";
import previewArt from "@/configs/originals/art/moon.webp?inline";
import GuideServiceKeyField from "./GuideServiceKeyField.vue";
import GuideServiceModelField from "./GuideServiceModelField.vue";
import type {
  ContentSettings,
  LongContentController,
} from "@/components/composables/useLongContent";
import type { WatermarkSource } from "@/components/composables/useToolbarDialogState";
import type { ContentKind } from "@/types/longContent";
import { defaultAuthorName } from "@/utils/longContentLibrary";
import { resolveAuthorName } from "@/utils/longContent";
import LongContentPicker from "./LongContentPicker.vue";
import NodeDefaults from "./NodeDefaults.vue";
type Locale = "zh" | "ja" | "en";
type Watermark = {
  source?: WatermarkSource;
  text: string;
  fontSize: number;
  color: string;
  rows: number;
  cols: number;
  angle: number;
};
const props = defineProps<{
  language: Locale;
  languages: { value: Locale; label: string }[];
  controls: readonly { key: string; value: Ref<boolean> }[];
  watermark: Watermark;
  aiTarget?: GuideSettingsTarget;
  content?: LongContentController;
  contentTarget?: ContentKind | "theme";
}>();
const emit = defineEmits<{
  close: [];
  "content-applied": [kind: ContentKind];
  save: [
    value: {
      controls: boolean[];
      language: Locale;
      watermark: Watermark;
      sizes?: NodeCreateSizeConfig;
    },
  ];
  apply: [config: NodeCreateSizeConfig];
}>();
const { t } = useSafeI18n();
const { showMessage } = useGlobalMessage();
const credentials = inject(guideCredentialsKey, null);
const sections = [
  { id: "canvas", icon: SetUp },
  { id: "defaults", icon: Picture },
  { id: "theme", icon: Brush },
  { id: "author", icon: User },
  { id: "cover", icon: PictureFilled },
  { id: "watermark", icon: EditPen },
  { id: "ai", icon: Key },
] as const;
const visibleSections = sections.filter(({ id }) =>
  id === "theme" || id === "author" || id === "cover"
    ? !!props.content
    : id !== "ai" || credentials,
);
const section = ref<(typeof sections)[number]["id"]>(
  credentials && props.aiTarget ? "ai" : (props.contentTarget ?? "canvas"),
);
const settingsPage = ref<HTMLElement>();
const settingsHeading = ref<HTMLElement>();
const providers = [
  { id: "openai", ...guidePresets.openai },
  { id: "deepseek", ...guidePresets.deepseek },
] as const;
const draftKeys = reactive<Partial<Record<string, string>>>({});
const clearKeys = reactive<Partial<Record<string, boolean>>>({});
const services = ref<GuideService[]>([]);
const presetDrafts = reactive<Record<GuidePreset, GuideModelSettings>>({
  openai: { model: guidePresets.openai.model, models: [] },
  deepseek: { model: guidePresets.deepseek.model, models: [] },
});
const hiddenServices = reactive(new Set<string>());
const changedEndpoints = reactive(new Set<string>());
const editingService = ref<GuideService["id"]>();
const validationError = ref("");
const invalidPreset = ref<GuidePreset>();
const credentialStatus = ref<"loading" | "ready" | "error">("loading");
const credentialSaveFailed = ref(false);
const saving = ref(false);
const importing = ref(false);
const importFailed = ref(false);
const importPicker = ref<HTMLInputElement>();
type RemoteService = Exclude<GuideSettingsTarget, "local">;
const modelRequests = reactive(new Map<RemoteService, AbortController>());
const modelResults = reactive<
  Partial<
    Record<RemoteService, "loaded" | "failed" | "key-required" | "key-error">
  >
>({});

function focusAiField(fieldId?: string) {
  const field =
    (fieldId &&
      settingsPage.value?.querySelector<HTMLElement>(
        `#${fieldId}:not(:disabled)`,
      )) ||
    settingsHeading.value;
  if (fieldId === "settings-api-name")
    field?.closest(".custom-service")?.scrollIntoView?.({ block: "start" });
  field?.focus({ preventScroll: true });
  field?.scrollIntoView?.({ block: "nearest" });
}

function focusAiTarget() {
  const target = props.aiTarget;
  if (section.value !== "ai" || !target) return;
  if (target === "openai" || target === "deepseek") {
    focusAiField(`settings-key-${target}`);
  } else if (target !== "local" && editingService.value === target) {
    focusAiField("settings-api-name");
  } else {
    focusAiField();
  }
}

function savedKeyAvailable(id: string) {
  return !!credentials?.configured[id] && !changedEndpoints.has(id);
}

function setVisibility(id: string, visible: boolean) {
  if (visible) hiddenServices.delete(id);
  else hiddenServices.add(id);
}

function cancelModelLookups() {
  for (const task of modelRequests.values()) task.abort();
  modelRequests.clear();
}
function resetModelLookup(id: RemoteService) {
  modelRequests.get(id)?.abort();
  modelRequests.delete(id);
  delete modelResults[id];
}
onBeforeUnmount(cancelModelLookups);
watch(section, (value) => {
  if (value !== "ai") cancelModelLookups();
});

async function editService(
  id?: GuideService["id"],
  field = "settings-api-name",
) {
  const current = editingService.value;
  if (current && current !== id && modelRequests.has(current))
    resetModelLookup(current);
  editingService.value = id;
  if (id) {
    await nextTick();
    focusAiField(field);
  }
}

function addService() {
  const id: GuideService["id"] = `custom-${crypto.randomUUID()}`;
  services.value.push({ id, name: "", endpoint: "", model: "", models: [] });
  validationError.value = "";
  void editService(id);
}

function removeService(id: GuideService["id"]) {
  if (editingService.value === id) void editService();
  resetModelLookup(id);
  services.value = services.value.filter((service) => service.id !== id);
  hiddenServices.delete(id);
  delete draftKeys[id];
  delete clearKeys[id];
  validationError.value = "";
}

function changeEndpoint(service: GuideService, endpoint: string) {
  if (service.endpoint.trim() !== endpoint.trim()) {
    resetModelLookup(service.id);
    changedEndpoints.add(service.id);
    delete draftKeys[service.id];
    delete clearKeys[service.id];
    service.models = [];
    service.model = "";
  }
  service.endpoint = endpoint;
  validationError.value = "";
}

function changeKey(id: RemoteService, value: string) {
  resetModelLookup(id);
  draftKeys[id] = value;
}

function toggleKey(id: RemoteService) {
  resetModelLookup(id);
  clearKeys[id] = !clearKeys[id];
}

watch(
  () => props.aiTarget,
  async (target) => {
    section.value = credentials && target ? "ai" : "canvas";
    const service = services.value.find(({ id }) => id === target);
    if (service) {
      await editService(service.id);
    } else {
      await nextTick();
      focusAiTarget();
    }
  },
);
watch(
  credentialStatus,
  () => {
    if (document.activeElement === settingsHeading.value) focusAiTarget();
  },
  { flush: "post" },
);

async function loadModels(
  id: RemoteService,
  address: string,
  draft: GuideModelSettings,
) {
  const endpoint = address.trim();
  if (!credentials || !endpoint || saving.value || modelRequests.has(id))
    return;
  const task = new AbortController();
  modelRequests.set(id, task);
  delete modelResults[id];
  try {
    let apiKey = clearKeys[id] ? "" : draftKeys[id]?.trim() || "";
    if (!apiKey && !clearKeys[id] && savedKeyAvailable(id)) {
      try {
        apiKey = await credentials.read(id, endpoint);
      } catch {
        if (!task.signal.aborted) modelResults[id] = "key-error";
        return;
      }
    }
    if (task.signal.aborted) return;
    if ((id === "openai" || id === "deepseek") && !apiKey) {
      modelResults[id] = "key-required";
      return;
    }
    const { listGuideModels } = await import("@/utils/guideLab/transport");
    if (task.signal.aborted) return;
    const models = await listGuideModels({
      endpoint,
      apiKey,
      signal: task.signal,
    });
    if (task.signal.aborted) return;
    draft.models = models;
    modelResults[id] = "loaded";
  } catch {
    if (!task.signal.aborted) modelResults[id] = "failed";
  } finally {
    if (modelRequests.get(id) === task) modelRequests.delete(id);
  }
}

async function importKeys(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (!file || importing.value) return;
  importing.value = true;
  importFailed.value = false;
  try {
    if (file.size > 8192) throw new Error();
    const values = JSON.parse(await file.text());
    const entries = Object.entries(values);
    if (
      !entries.length ||
      entries.some(
        ([field, value]) =>
          !providers.some((p) => p.id === field) ||
          typeof value !== "string" ||
          !/^sk-[a-zA-Z0-9_-]+$/.test(value.trim()),
      )
    )
      throw new Error();
    for (const { id } of providers) {
      if (!Object.prototype.hasOwnProperty.call(values, id)) continue;
      changeKey(id, values[id].trim());
      clearKeys[id] = false;
    }
  } catch {
    importFailed.value = true;
  } finally {
    importing.value = false;
  }
}
credentials?.ready.then(
  () => {
    services.value = credentials.services.map((service) => ({
      ...service,
      models: [...service.models],
    }));
    for (const { id } of providers) {
      const value = credentials.presets?.[id];
      if (value)
        presetDrafts[id] = { model: value.model, models: [...value.models] };
    }
    for (const id of credentials.hidden) hiddenServices.add(id);
    editingService.value = services.value.find(
      ({ id }) => id === props.aiTarget,
    )?.id;
    credentialStatus.value = "ready";
  },
  () => (credentialStatus.value = "error"),
);
const controls = ref(props.controls.map((c) => c.value.value));
const language = ref(props.language);
const mark = reactive({
  source: "custom" as WatermarkSource,
  ...props.watermark,
});
const contentEdit = shallowRef<ContentSettings>();
const contentFailed = ref(false);
if (props.content) {
  props.content
    .edit()
    .then((value) => (contentEdit.value = value))
    .catch(() => (contentFailed.value = true));
}
const followAuthor = computed(
  () => !!props.content && mark.source === "author",
);
const markText = computed(() => {
  if (!followAuthor.value) return mark.text;
  const edit = contentEdit.value;
  if (!edit) return "";
  const author = edit.draft.apply.author
    ? edit.chosen("author")
    : edit.draft.current?.author;
  const name = author?.kind === "author" ? author.name : "";
  return resolveAuthorName(name, defaultAuthorName(edit.draft.library));
});
function revealTab() {
  settingsPage.value
    ?.closest(".settings-layout")
    ?.querySelector<HTMLElement>('nav button[aria-pressed="true"]')
    ?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
}
watch(section, () => nextTick(revealTab));
const original = readNodeCreateSizeConfig();
const sizes = ref(cloneNodeCreateSizeConfig(original));
const numbers = [
  { key: "fontSize", min: 10, max: 100 },
  { key: "angle", min: -90, max: 90 },
  { key: "rows", min: 1, max: 10 },
  { key: "cols", min: 1, max: 10 },
] as const;
const sample = computed(() => {
  const rows = mark.rows || 1,
    cols = mark.cols || 1;
  return Array.from({ length: rows * cols }, (_, i) => ({
    x: (1080 * ((i % cols) + 0.5)) / cols,
    y: (440 * (Math.floor(i / cols) + 0.5)) / rows,
  }));
});

async function saveGuideSettings() {
  if (!credentials || credentialStatus.value !== "ready") return true;

  cancelModelLookups();
  const changes: Partial<Record<string, string>> = {};
  const saved = credentials.services;
  const serviceDrafts = services.value.map((service) => ({
    id: service.id,
    name: service.name.trim(),
    endpoint: service.endpoint.trim(),
    model: service.model.trim(),
    models: [...service.models],
  }));
  for (const { id } of [...providers, ...serviceDrafts]) {
    const key = draftKeys[id]?.trim();
    if (clearKeys[id]) changes[id] = "";
    else if (key) changes[id] = key;
    else if (changedEndpoints.has(id) && credentials.configured[id])
      changes[id] = "";
  }
  for (const { id } of saved) {
    if (!serviceDrafts.some((service) => service.id === id)) changes[id] = "";
  }
  const hidden = [...hiddenServices].sort();
  const changedServices =
    JSON.stringify(serviceDrafts) !== JSON.stringify(saved);
  const changedVisibility =
    JSON.stringify(hidden) !== JSON.stringify([...credentials.hidden].sort());
  const presets: GuidePresetSettings = {};
  for (const { id, model: builtIn } of providers) {
    const model = presetDrafts[id].model.trim();
    const models = presetDrafts[id].models;
    if (model !== builtIn || models.length)
      presets[id] = { model, models: [...models] };
  }
  const changedPresets = providers.some(({ id }) => {
    const saved = credentials.presets?.[id];
    const draft = presets[id];
    return (
      saved?.model !== draft?.model ||
      JSON.stringify(saved?.models) !== JSON.stringify(draft?.models)
    );
  });
  if (
    !Object.keys(changes).length &&
    !changedServices &&
    !changedVisibility &&
    !changedPresets
  )
    return true;

  saving.value = true;
  credentialSaveFailed.value = false;
  validationError.value = "";
  invalidPreset.value = undefined;
  try {
    if (changedPresets) {
      const invalid = providers.find(({ id }) => presets[id]?.model === "");
      if (invalid) {
        section.value = "ai";
        invalidPreset.value = invalid.id;
        await nextTick();
        focusAiField(`settings-model-${invalid.id}`);
        return false;
      }
    }
    if (changedServices) {
      const { validateGuideEndpoint } =
        await import("@/utils/guideLab/transport");
      const names = new Set([
        ...providers.map(({ label }) => normalizeServiceName(label)),
        "内置小模型",
        "管理...",
        "管理 ai 服务...",
      ]);
      for (const service of serviceDrafts) {
        const name = normalizeServiceName(service.name);
        if (!name)
          return rejectService(
            service.id,
            "settings.aiNameRequired",
            "settings-api-name",
          );
        if (names.has(name))
          return rejectService(
            service.id,
            "settings.aiNameTaken",
            "settings-api-name",
          );
        names.add(name);
        try {
          validateGuideEndpoint(service.endpoint);
        } catch {
          return rejectService(
            service.id,
            "settings.aiEndpointError",
            "settings-api-endpoint",
          );
        }
        if (!service.model)
          return rejectService(
            service.id,
            "settings.aiModelRequired",
            "settings-api-model",
          );
      }
    }
    if (changedServices || changedVisibility || changedPresets) {
      await credentials.update(changes, {
        hidden,
        services: serviceDrafts,
        ...(changedPresets && { presets }),
      });
    } else {
      await credentials.update(changes);
    }
  } catch {
    section.value = "ai";
    credentialSaveFailed.value = true;
    return false;
  } finally {
    saving.value = false;
  }
  showMessage("success", t("settings.aiSaved"));
  return true;
}

function normalizeServiceName(name: string) {
  return name.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
}

function rejectService(id: GuideService["id"], error: string, field: string) {
  section.value = "ai";
  validationError.value = error;
  void editService(id, field);
  return false;
}

async function save() {
  if (
    saving.value ||
    importing.value ||
    contentEdit.value?.draft.uploading ||
    !(await saveGuideSettings())
  )
    return;
  const edit = contentEdit.value;
  if (edit) {
    saving.value = true;
    try {
      if (!(await edit.save())) return;
    } finally {
      saving.value = false;
    }
  }
  const watermark = { ...mark, color: mark.color || props.watermark.color };
  for (const { key } of numbers)
    if (!Number.isFinite(mark[key])) watermark[key] = props.watermark[key];
  emit("save", {
    controls: controls.value,
    language: language.value,
    watermark,
    sizes:
      JSON.stringify(sizes.value) === JSON.stringify(original)
        ? undefined
        : sizes.value,
  });
  if (edit?.draft.apply.author) emit("content-applied", "author");
  else if (edit?.draft.apply.cover) emit("content-applied", "cover");
}
function close() {
  if (saving.value) return;
  cancelModelLookups();
  emit("close");
}
</script>
<template>
  <el-dialog
    :model-value="true"
    class="onmyoji-flow-dialog flow-preferences"
    width="820px"
    :title="t('toolbar.menu.settings')"
    align-center
    :close-on-click-modal="false"
    :close-on-press-escape="!saving"
    :show-close="!saving"
    @close="close"
    @opened="
      focusAiTarget();
      revealTab();
    "
  >
    <div class="settings-layout" :inert="saving">
      <nav :aria-label="t('toolbar.menu.settings')">
        <button
          type="button"
          v-for="s in visibleSections"
          :key="s.id"
          :aria-pressed="section === s.id"
          @click="section = s.id"
        >
          <component :is="s.icon" />{{ t("settings." + s.id) }}
        </button>
        <span class="nav-divider"></span>
        <slot name="managers" />
      </nav>
      <section ref="settingsPage" class="settings-page" :key="section">
        <div class="settings-heading">
          <h3 ref="settingsHeading" tabindex="-1">
            {{ t("settings." + section) }}
          </h3>
          <slot v-if="section === 'theme'" name="themeActions" />
        </div>
        <template v-if="section === 'canvas'">
          <div class="setting-row">
            <label for="settings-language">{{ t("settings.language") }}</label>
            <el-select
              id="settings-language"
              v-model="language"
              popper-class="onmyoji-flow-popper"
              style="width: 148px"
            >
              <el-option
                v-for="item in languages"
                :key="item.value"
                v-bind="item"
              />
            </el-select>
          </div>
          <div
            v-for="(control, i) in props.controls"
            :key="control.key"
            class="setting-row"
          >
            <label :for="'pref-' + control.key"
              >{{ t("flowEditor.controls." + control.key)
              }}<small>{{
                t("settings." + control.key + "Help")
              }}</small></label
            >
            <el-switch
              v-model="controls[i]"
              :id="'pref-' + control.key"
              :aria-label="t('flowEditor.controls.' + control.key)"
            />
          </div>
        </template>
        <template v-else-if="section === 'defaults'">
          <NodeDefaults v-model="sizes" :locale="language" />
        </template>
        <slot v-else-if="section === 'theme'" name="theme" />
        <template v-else-if="section === 'author' || section === 'cover'">
          <LongContentPicker
            v-if="contentEdit"
            :kind="section"
            :edit="contentEdit"
          />
          <p v-else-if="contentFailed" role="alert">
            {{ t("settings.contentError") }}
          </p>
        </template>
        <template v-else-if="section === 'ai' && credentials">
          <p class="credential-note">{{ t("settings.aiPrivacy") }}</p>
          <p class="credential-note">{{ t("settings.aiVisibilityHelp") }}</p>
          <p v-if="credentialStatus === 'loading'" role="status">
            {{ t("settings.aiLoading") }}
          </p>
          <p
            v-else-if="credentialStatus === 'error'"
            class="credential-error"
            role="alert"
          >
            {{ t("settings.aiLoadError") }}
          </p>
          <template v-else>
            <div
              v-for="{ id, label: name, endpoint, models } in providers"
              :key="id"
              class="setting-row credential-row"
            >
              <label :for="'settings-key-' + id">{{ name }}</label>
              <el-switch
                :model-value="!hiddenServices.has(id)"
                :aria-label="name + ' · ' + t('settings.aiVisible')"
                @update:model-value="setVisibility(id, $event === true)"
              />
              <GuideServiceKeyField
                :id="'settings-key-' + id"
                :label="name + ' ' + t('settings.aiKey')"
                :saved="savedKeyAvailable(id)"
                :draft="draftKeys[id]"
                :clearing="clearKeys[id]"
                :disabled="saving"
                @change="changeKey(id, $event)"
                @toggle-clear="toggleKey(id)"
              />
              <GuideServiceModelField
                :id="'settings-model-' + id"
                v-model="presetDrafts[id].model"
                :service-name="name"
                :models="
                  presetDrafts[id].models.length
                    ? presetDrafts[id].models
                    : Object.keys(models)
                "
                :loading="modelRequests.has(id)"
                :status="modelResults[id]"
                @lookup="loadModels(id, endpoint, presetDrafts[id])"
                @update:model-value="
                  invalidPreset === id && (invalidPreset = undefined)
                "
              />
              <p
                v-if="invalidPreset === id"
                class="preset-error credential-error"
                role="alert"
              >
                {{ t("settings.aiModelRequired") }}
              </p>
            </div>
            <input
              ref="importPicker"
              hidden
              type="file"
              accept=".json"
              @change="importKeys"
            />
            <el-button
              class="flow-action"
              :disabled="saving || importing"
              @click="importPicker?.click()"
              >{{ t("settings.aiImport") }}</el-button
            >
            <p v-if="importFailed" class="credential-error" role="alert">
              {{ t("settings.aiImportError") }}
            </p>
            <section class="custom-connection">
              <div class="custom-heading">
                <h4>{{ t("settings.aiCustomServices") }}</h4>
                <el-button
                  class="flow-action"
                  size="small"
                  @click="addService"
                  >{{ t("settings.aiAddService") }}</el-button
                >
              </div>
              <div
                v-for="service in services"
                :key="service.id"
                class="custom-service"
              >
                <div class="service-row">
                  <div class="service-name">
                    <strong>{{
                      service.name.trim() || t("settings.aiAddService")
                    }}</strong>
                    <small
                      v-if="service.model && editingService !== service.id"
                      >{{ service.model }}</small
                    >
                  </div>
                  <div class="service-actions">
                    <el-button
                      text
                      size="small"
                      :aria-expanded="editingService === service.id"
                      @click="
                        validationError = '';
                        editService(
                          editingService === service.id
                            ? undefined
                            : service.id,
                        );
                      "
                      >{{
                        t(
                          editingService === service.id
                            ? "common.close"
                            : "settings.aiEditService",
                        )
                      }}</el-button
                    >
                    <el-switch
                      :model-value="!hiddenServices.has(service.id)"
                      :aria-label="
                        (service.name || t('settings.aiAddService')) +
                        ' · ' +
                        t('settings.aiVisible')
                      "
                      @update:model-value="
                        setVisibility(service.id, $event === true)
                      "
                    />
                  </div>
                </div>
                <div v-if="editingService === service.id" class="custom-fields">
                  <label for="settings-api-name">{{
                    t("settings.aiServiceName")
                  }}</label>
                  <el-input
                    id="settings-api-name"
                    v-model="service.name"
                    autocomplete="off"
                    @input="validationError = ''"
                  />
                  <label for="settings-api-endpoint">{{
                    t("settings.aiEndpoint")
                  }}</label>
                  <el-input
                    id="settings-api-endpoint"
                    :model-value="service.endpoint"
                    type="url"
                    autocomplete="off"
                    spellcheck="false"
                    placeholder="https://example.com/v1/chat/completions"
                    @update:model-value="changeEndpoint(service, $event)"
                  />
                  <label for="settings-api-key">{{
                    t("settings.aiOptionalKey")
                  }}</label>
                  <GuideServiceKeyField
                    id="settings-api-key"
                    :label="t('settings.aiOptionalKey')"
                    :saved="savedKeyAvailable(service.id)"
                    :draft="draftKeys[service.id]"
                    :clearing="clearKeys[service.id]"
                    :disabled="saving || !service.endpoint.trim()"
                    @change="changeKey(service.id, $event)"
                    @toggle-clear="toggleKey(service.id)"
                  />
                  <GuideServiceModelField
                    id="settings-api-model"
                    v-model="service.model"
                    :service-name="service.name || t('settings.aiAddService')"
                    :models="service.models"
                    :disabled="!service.endpoint.trim()"
                    :loading="modelRequests.has(service.id)"
                    :status="modelResults[service.id]"
                    @lookup="loadModels(service.id, service.endpoint, service)"
                    @update:model-value="validationError = ''"
                  />
                  <p
                    v-if="validationError"
                    class="credential-error"
                    role="alert"
                  >
                    {{ t(validationError) }}
                  </p>
                  <el-button
                    text
                    type="danger"
                    class="remove-service"
                    @click="removeService(service.id)"
                  >
                    {{ t("settings.aiRemoveService") }}
                  </el-button>
                </div>
              </div>
            </section>
          </template>
          <p v-if="credentialSaveFailed" class="credential-error" role="alert">
            {{ t("settings.aiSaveError") }}
          </p>
        </template>
        <template v-else>
          <div
            class="mark-preview"
            :style="{ backgroundImage: 'url(' + previewArt + ')' }"
            :aria-label="t('settings.watermark')"
          >
            <svg viewBox="0 0 1080 440" aria-hidden="true">
              <text
                v-for="({ x, y }, i) in sample"
                :key="i"
                :transform="
                  'translate(' +
                  x +
                  ' ' +
                  y +
                  ') rotate(' +
                  (mark.angle || 0) +
                  ')'
                "
                text-anchor="middle"
                dominant-baseline="middle"
                :font-size="mark.fontSize"
                font-family="sans-serif"
                :fill="mark.color"
              >
                {{ markText }}
              </text>
            </svg>
            <span v-if="!markText">{{ t("settings.noWatermark") }}</span>
          </div>
          <div v-if="content" class="mark-source">
            <el-radio-group
              v-model="mark.source"
              :aria-label="t('settings.markSource')"
            >
              <el-radio-button value="custom">{{
                t("settings.customText")
              }}</el-radio-button>
              <el-radio-button value="author">{{
                t("settings.followAuthor")
              }}</el-radio-button>
            </el-radio-group>
            <button
              v-if="followAuthor"
              type="button"
              @click="section = 'author'"
            >
              {{ t("settings.author") }} ↗
            </button>
          </div>
          <div class="mark-grid">
            <label class="mark-word"
              >{{ t("watermark.text")
              }}<el-input
                v-if="followAuthor"
                readonly
                :model-value="markText"
                :placeholder="t('settings.missingAuthor')" />
              <el-input
                v-else
                clearable
                v-model="mark.text"
                :placeholder="t('settings.markHint')"
            /></label>
            <label class="mark-color"
              >{{ t("watermark.color")
              }}<el-color-picker
                v-model="mark.color"
                show-alpha
                popper-class="onmyoji-flow-popper"
            /></label>
            <label v-for="item in numbers" :key="item.key"
              >{{ t("watermark." + item.key) }}
              <el-input-number
                v-model="mark[item.key]"
                :min="item.min"
                :max="item.max"
                :precision="0"
                controls-position="right"
                :aria-label="t('watermark.' + item.key)"
              />
            </label>
          </div>
        </template>
      </section>
    </div>
    <template #footer>
      <div class="settings-footer">
        <template v-if="section === 'defaults'">
          <el-button
            text
            :disabled="saving"
            @click="
              sizes = cloneNodeCreateSizeConfig(DEFAULT_NODE_CREATE_SIZE_CONFIG)
            "
            >{{ t("nodeSize.reset") }}</el-button
          >
          <el-button
            :disabled="saving || !sizes.assetThemeEnabled"
            @click="emit('apply', sizes)"
            >{{ t("nodeSize.applyCurrent") }}</el-button
          >
        </template>
        <span class="filler"></span>
        <el-button :disabled="saving" @click="close">{{
          t("common.cancel")
        }}</el-button>
        <el-button
          type="primary"
          :disabled="saving || contentEdit?.draft.uploading"
          :loading="saving"
          @click="save"
          >{{ t("common.save") }}</el-button
        >
      </div>
    </template>
  </el-dialog>
</template>
<style scoped>
:global(.flow-preferences.el-dialog) {
  padding: 0;
  overflow: hidden;
  max-width: calc(100vw - 24px);
}
:global(.flow-preferences .el-dialog__header) {
  margin: 0;
  padding: 16px 20px;
  border-bottom: 1px solid var(--el-border-color);
}
:global(.flow-preferences .el-dialog__footer) {
  padding: 12px 18px;
  border-top: 1px solid var(--el-border-color);
}
.settings-layout {
  display: grid;
  grid-template-columns: 182px minmax(0, 1fr);
  height: min(492px, calc(90dvh - 128px));
  color: var(--el-text-color-primary);
  font-size: var(--flow-text);
}
nav {
  display: flex;
  flex-direction: column;
  gap: 4px;
  overflow: auto;
  padding: 12px 10px;
  border-right: 1px solid var(--el-border-color);
  background: var(--el-bg-color-page);
}
nav :deep(button) {
  border: 0;
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 0 12px;
  border-radius: var(--flow-radius);
  height: 36px;
  flex: none;
  cursor: pointer;
  background: transparent;
  color: var(--el-text-color-regular);
  font: inherit;
  white-space: nowrap;
}
nav :deep(svg) {
  width: 16px;
  height: 16px;
  flex: none;
}
nav :deep(button svg + svg) {
  width: 12px;
  height: 12px;
  margin-left: auto;
  color: var(--el-text-color-secondary);
}
nav :deep(button:hover) {
  background: var(--el-fill-color);
}
nav button[aria-pressed="true"] {
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
  font-weight: 600;
}
.nav-divider {
  border-top: 1px solid var(--el-border-color);
  margin: 8px;
}
.settings-page {
  padding: 20px 24px;
  min-height: 0;
  overflow: auto;
  overscroll-behavior: contain;
}
.settings-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 12px;
}
h3 {
  font-size: var(--flow-heading);
  line-height: 22px;
  margin: 0;
  font-weight: 600;
}
.setting-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 18px 0;
  border-bottom: 1px solid var(--el-border-color-lighter);
}
.setting-row label {
  font-weight: 500;
  cursor: pointer;
}
.setting-row small {
  display: block;
  color: var(--el-text-color-secondary);
  font-size: var(--flow-small);
  font-weight: 400;
  margin-top: 4px;
  line-height: 1.6;
}
.credential-note {
  margin: 0;
  color: var(--el-text-color-secondary);
  line-height: 1.6;
}
.credential-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 8px 12px;
  padding: 10px 0;
}
.credential-error {
  color: var(--el-color-danger);
}
.preset-error {
  grid-column: 1 / -1;
  margin: 0;
}
.custom-connection {
  margin-top: 16px;
  padding-top: 16px;
  border-top: 1px solid var(--el-border-color-lighter);
}
.custom-connection h4 {
  margin: 0;
  font-size: var(--flow-heading);
  font-weight: 600;
}
.custom-heading,
.service-row,
.service-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}
.custom-heading,
.service-row {
  justify-content: space-between;
}
.custom-service {
  padding: 10px 0;
  border-bottom: 1px solid var(--el-border-color-lighter);
}
.service-name {
  min-width: 0;
  overflow-wrap: anywhere;
}
.service-name strong {
  font-weight: 600;
}
.service-name small {
  display: block;
  color: var(--el-text-color-secondary);
}
.service-actions {
  flex: none;
}
.remove-service {
  justify-self: start;
}
.custom-fields {
  display: grid;
  gap: 6px;
  margin-top: 12px;
}
.custom-fields label:not(:first-child) {
  margin-top: 6px;
}
.custom-fields p {
  margin: 0;
}
.settings-footer {
  display: flex;
  gap: 8px;
  align-items: center;
  flex-wrap: wrap;
  justify-content: flex-end;
}
.filler {
  flex: 1;
}
.settings-footer .el-button {
  margin: 0;
}
.mark-source {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
}
.mark-source button {
  border: none;
  background: transparent;
  color: var(--el-color-primary);
  cursor: pointer;
  font: inherit;
}
.mark-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 14px 12px;
  align-items: end;
}
.mark-grid label {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.mark-grid :deep(.el-input-number) {
  width: 100%;
}
.mark-word {
  grid-column: span 3;
}
.mark-color {
  align-items: flex-start;
}
.mark-preview {
  position: relative;
  display: grid;
  place-items: center;
  margin-bottom: 14px;
  background: #172c44 center/cover no-repeat;
  height: 206px;
  overflow: hidden;
  border-radius: 6px;
  border: 1px solid var(--el-border-color);
}
.mark-preview svg {
  width: 100%;
  height: 100%;
  position: absolute;
}
.mark-preview span {
  color: white;
  background: #101d31bf;
  padding: 4px 10px;
  border-radius: 5px;
  font-size: 13px;
}
@media (max-width: 720px) {
  .settings-layout {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto minmax(0, 1fr);
    height: calc(90dvh - 148px);
  }
  nav {
    flex-direction: row;
    gap: 2px;
    padding: 6px;
    border-right: none;
    border-bottom: 1px solid var(--el-border-color);
  }
  nav :deep(button) {
    padding: 0 9px;
    gap: 5px;
  }
  .nav-divider {
    margin: 4px;
    border-left: 1px solid var(--el-border-color);
  }
  .settings-page {
    padding: 14px;
  }
  .settings-footer {
    gap: 5px;
  }
  .settings-footer .el-button {
    padding-inline: 8px;
  }
  .mark-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .mark-word {
    grid-column: span 2;
  }
  .mark-color {
    grid-column: span 2;
    flex-direction: row !important;
    align-items: center;
  }
  .mark-preview {
    height: 155px;
  }
}
</style>
