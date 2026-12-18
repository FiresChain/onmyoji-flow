import {
  computed,
  inject,
  onBeforeUnmount,
  reactive,
  ref,
  shallowRef,
  watch,
} from "vue";
import {
  guideCredentialsKey,
  type GuideSettingsTarget,
} from "@/utils/guideLab/credentials";
import {
  guideModelEfforts,
  guidePresets,
  listGuideModelCatalog,
  type GuideEffort,
  type GuideModelCatalogEntry,
} from "@/utils/guideLab/transport";

export function useGuideModels() {
  const credentials = inject(guideCredentialsKey, null);
  const provider = ref<GuideSettingsTarget>("local");
  const providers = computed(() => {
    const entries: [GuideSettingsTarget, string][] = [
      ["openai", guidePresets.openai.label],
      ["deepseek", guidePresets.deepseek.label],
    ];
    for (const s of credentials?.services ?? []) entries.push([s.id, s.name]);
    return Object.fromEntries([
      ["local", "内置小模型"],
      ...entries.filter(([id]) => !credentials?.hidden.includes(id)),
    ]);
  });
  const preset = computed(() =>
    provider.value === "openai" || provider.value === "deepseek"
      ? provider.value
      : undefined,
  );
  const custom = computed(() =>
    credentials?.services.find((s) => s.id === provider.value),
  );
  const presetSettings = computed(() =>
    preset.value ? credentials?.presets?.[preset.value] : undefined,
  );
  const config = computed(() =>
    preset.value ? guidePresets[preset.value] : custom.value,
  );
  const needsSettings = computed(
    () => !!preset.value && !credentials?.configured[preset.value],
  );
  const selected = reactive(new Map<string, string>());
  const effortByModel = reactive(new Map<string, GuideEffort>());
  const catalogs = reactive(new Map<string, GuideModelCatalogEntry[]>());
  const loading = shallowRef<AbortController>();
  const loadError = ref("");
  const defaultModel = computed(
    () => presetSettings.value?.model || config.value?.model || "",
  );
  const model = computed({
    get: () => selected.get(provider.value) ?? defaultModel.value,
    set: (id: string) => {
      if (id.trim()) selected.set(provider.value, id.trim());
    },
  });
  const models = computed<GuideModelCatalogEntry[]>(() => {
    const catalog = catalogs.get(provider.value);
    const savedIds = presetSettings.value?.models ?? custom.value?.models;
    const rows =
      catalog ??
      (savedIds?.length
        ? savedIds
        : Object.keys(preset.value ? guidePresets[preset.value].models : {})
      ).map((id) => ({ id }));
    const list = new Map<string, GuideModelCatalogEntry>();
    for (const id of [model.value, defaultModel.value])
      if (id) list.set(id, { id });
    for (const item of rows) list.set(item.id, item);
    return Array.from(list.values());
  });
  const current = computed(() =>
    models.value.find((item) => item.id === model.value),
  );
  const efforts = computed(() =>
    guideModelEfforts(preset.value, model.value, current.value?.efforts),
  );
  const effortKey = computed(() => provider.value + "/" + model.value);
  const effort = computed({
    get: () => {
      const saved = effortByModel.get(effortKey.value);
      if (saved && efforts.value.includes(saved)) return saved;
      return efforts.value.includes("none")
        ? "none"
        : efforts.value.includes("medium")
          ? "medium"
          : efforts.value[0];
    },
    set: (level: GuideEffort) => {
      if (efforts.value.includes(level))
        effortByModel.set(effortKey.value, level);
    },
  });
  function displayName(id: string, name?: string) {
    const labels: Record<string, string> = preset.value
      ? guidePresets[preset.value].models
      : {};
    if (Object.prototype.hasOwnProperty.call(labels, id)) return labels[id];
    return (
      name ||
      id
        .replace(/^gpt-(?=\d)/, "GPT-")
        .replace(/^(GPT-\d+(?:\.\d+)?)-(nano|mini|pro)$/, "$1 $2")
        .replace(
          /-(astra|terra|sol|luna)$/,
          (_, suffix: string) =>
            " " + suffix[0].toUpperCase() + suffix.slice(1),
        )
    );
  }
  const modelDisplay = computed(() =>
    displayName(model.value, current.value?.name),
  );
  function cancelLookup() {
    loading.value?.abort();
    loading.value = undefined;
  }
  watch(providers, (items) => {
    if (!items[provider.value]) provider.value = "local";
  });
  watch(
    provider,
    () => {
      cancelLookup();
      loadError.value = "";
    },
    { flush: "sync" },
  );
  watch(
    () => credentials?.revision.value,
    () => {
      cancelLookup();
      catalogs.clear();
      loadError.value = "";
    },
  );
  watch(
    () => [
      ...(["openai", "deepseek"] as const).map((id) => ({
        id,
        model: credentials?.presets?.[id]?.model || guidePresets[id].model,
        endpoint: guidePresets[id].endpoint,
      })),
      ...(credentials?.services ?? []).map(({ id, model, endpoint }) => ({
        id,
        model,
        endpoint,
      })),
    ],
    (items, previous) => {
      for (const old of previous) {
        const service = items.find((item) => item.id === old.id);
        if (
          !service ||
          service.model !== old.model ||
          service.endpoint !== old.endpoint
        ) {
          selected.delete(old.id);
          catalogs.delete(old.id);
        }
      }
    },
  );
  onBeforeUnmount(cancelLookup);
  async function lookup(force = false) {
    const id = provider.value,
      endpoint = config.value?.endpoint;
    if (
      !credentials ||
      !endpoint ||
      loading.value ||
      (!force && catalogs.has(id))
    )
      return;
    const task = new AbortController();
    loading.value = task;
    loadError.value = "";
    try {
      await credentials.ready;
      if (task.signal.aborted || needsSettings.value) return;
      const apiKey = await credentials.read(id, endpoint);
      if (task.signal.aborted || (preset.value && !apiKey)) return;
      const result = await listGuideModelCatalog({
        endpoint,
        apiKey,
        signal: task.signal,
      });
      if (!task.signal.aborted) catalogs.set(id, result);
    } catch (e) {
      if (!task.signal.aborted)
        loadError.value = e instanceof Error ? e.message : "无法读取模型列表。";
    } finally {
      if (loading.value === task) loading.value = undefined;
    }
  }
  return {
    credentials,
    provider,
    providers,
    preset,
    custom,
    needsSettings,
    model,
    defaultModel,
    modelDisplay,
    models,
    displayName,
    efforts,
    effort,
    lookup,
    loading,
    loadError,
    cancelLookup,
    reportedEfforts: computed(() => current.value?.efforts),
  };
}
