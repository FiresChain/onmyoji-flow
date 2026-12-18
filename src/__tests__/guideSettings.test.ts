import { flushPromises, mount } from "@vue/test-utils";
import ElementPlus, { ElAutocomplete, ElDialog } from "element-plus";
import { defineComponent, h, reactive, ref } from "vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import EditorSettings from "@/components/flow/EditorSettings.vue";
import { useGuideModels } from "@/components/guideLab/useGuideModels";
import {
  guideCredentialsKey,
  type GuidePresetSettings,
  type GuideService,
  type GuideSettingsTarget,
} from "@/utils/guideLab/credentials";
import { guidePresets, listGuideModels } from "@/utils/guideLab/transport";

const showMessage = vi.hoisted(() => vi.fn());
vi.mock("@/ts/useGlobalMessage", () => ({
  useGlobalMessage: () => ({ showMessage }),
}));
vi.mock("@/ts/useSafeI18n", () => ({
  useSafeI18n: () => ({ t: (key: string) => key }),
}));
vi.mock("@/utils/guideLab/transport", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/utils/guideLab/transport")>()),
  listGuideModels: vi.fn(),
}));
afterEach(() => vi.resetAllMocks());

function openSettings(
  credentials?: ReturnType<typeof existingCredentials>,
  aiTarget?: GuideSettingsTarget,
  attachTo?: HTMLElement,
) {
  const wrapper = mount(EditorSettings, {
    attachTo,
    props: {
      aiTarget,
      language: "en",
      languages: [{ label: "English", value: "en" }],
      controls: [],
      watermark: {
        text: "",
        fontSize: 32,
        color: "#fff",
        angle: 0,
        rows: 1,
        cols: 1,
      },
    },
    global: {
      plugins: [ElementPlus],
      provide: credentials ? { [guideCredentialsKey]: credentials } : {},
      stubs: {
        ElDialog: { template: "<div><slot /><slot name='footer' /></div>" },
      },
    },
  });
  function button(label: string, service?: string) {
    const match = wrapper
      .findAll("button")
      .find(
        (item) =>
          item.text() === label &&
          (!service ||
            item.attributes("aria-label") === service + " · " + label),
      );
    if (!match) throw new Error(`Missing button ${label}`);
    return match;
  }
  return { wrapper, button };
}

const firstService: GuideService = {
  id: "custom-first",
  name: "First service",
  endpoint: "https://first.example/v1/chat/completions",
  model: "first-model",
  models: ["first-model"],
};

function existingCredentials(update = vi.fn().mockResolvedValue(undefined)) {
  return {
    configured: reactive({
      openai: true,
      deepseek: true,
      "custom-first": true,
    }),
    hidden: [],
    services: reactive([firstService]),
    presets: reactive<GuidePresetSettings>({}),
    revision: ref(0),
    read: vi.fn().mockResolvedValue("first-test-key"),
    ready: Promise.resolve(),
    update,
  };
}

describe("guide AI credentials in editor settings", () => {
  it("keeps provider settings out of hosts that do not enable persistence", () => {
    const { wrapper } = openSettings();
    expect(wrapper.text()).not.toContain("settings.ai");
    wrapper.unmount();
  });

  it("focuses the selected provider key when opened from the assistant", async () => {
    const { wrapper } = openSettings(
      existingCredentials(),
      "deepseek",
      document.body,
    );
    await flushPromises();
    wrapper.getComponent(ElDialog).vm.$emit("opened");
    expect(document.activeElement?.id).toBe("settings-key-deepseek");
    wrapper.unmount();
  });

  it("shows saved keys without reading them and leaves them alone on cancel", async () => {
    const credentials = existingCredentials();
    const { wrapper, button } = openSettings(credentials);
    await button("settings.ai").trigger("click");
    await flushPromises();
    expect(wrapper.find("input[type=password]").exists()).toBe(false);
    expect(wrapper.get(".saved-key").text()).toContain("settings.aiKeySaved");
    expect(credentials.read).not.toHaveBeenCalled();
    await wrapper.get("#settings-key-openai").trigger("click");
    const openAI = wrapper.get<HTMLInputElement>("#settings-key-openai");
    expect(openAI.attributes("type")).toBe("password");
    expect(openAI.element.value).toBe("");
    await openAI.setValue("synthetic-replacement");
    await button("settings.aiClearKey").trigger("click");
    await button("common.cancel").trigger("click");
    expect(wrapper.emitted("close")).toHaveLength(1);
    expect(credentials.update).not.toHaveBeenCalled();
    wrapper.unmount();
  });

  it("submits only edited providers and waits for storage before saving general settings", async () => {
    let finish!: () => void;
    const pending = new Promise<void>((resolve) => (finish = resolve));
    const credentials = existingCredentials(vi.fn().mockReturnValue(pending));
    const { wrapper, button } = openSettings(credentials);
    await button("settings.ai").trigger("click");
    await flushPromises();
    const deepSeek = wrapper.findAll(".credential-row")[1];
    await deepSeek.get(".clear-key").trigger("click");
    const save = button("common.save");
    await save.trigger("click");
    await save.trigger("click");
    expect(credentials.update).toHaveBeenCalledExactlyOnceWith({
      deepseek: "",
    });
    expect(wrapper.emitted("save")).toBeUndefined();
    expect(showMessage).not.toHaveBeenCalled();
    finish();
    await flushPromises();
    expect(showMessage).toHaveBeenCalledExactlyOnceWith(
      "success",
      "settings.aiSaved",
    );
    expect(wrapper.emitted("save")).toHaveLength(1);
    wrapper.unmount();
  });

  it("stages only provider keys and rejects mixed files without submitting", async () => {
    const credentials = existingCredentials();
    const { wrapper, button } = openSettings(credentials);
    await button("settings.ai").trigger("click");
    await flushPromises();
    const input = wrapper.get("input[type=file]");
    async function load(value: object) {
      Object.defineProperty(input.element, "files", {
        configurable: true,
        value: [{ size: 100, text: async () => JSON.stringify(value) }],
      });
      await input.trigger("change");
      await flushPromises();
    }
    await load({ openai: "sk-test", endpoint: "https://example.com" });
    expect(wrapper.get("[role=alert]").text()).toBe("settings.aiImportError");
    expect(wrapper.find("input[type=password]").exists()).toBe(false);
    await load({ openai: "sk-one", deepseek: "sk-two" });
    expect(credentials.update).not.toHaveBeenCalled();
    await button("common.save").trigger("click");
    expect(credentials.update).toHaveBeenCalledExactlyOnceWith({
      openai: "sk-one",
      deepseek: "sk-two",
    });
    wrapper.unmount();
  });

  it("preserves the edit after a save failure and displays a generic error", async () => {
    const update = vi
      .fn()
      .mockRejectedValueOnce(new Error("raw storage error"))
      .mockResolvedValueOnce(undefined);
    const { wrapper, button } = openSettings(existingCredentials(update));
    await button("settings.ai").trigger("click");
    await flushPromises();
    await wrapper.get("#settings-key-openai").trigger("click");
    await wrapper
      .get("#settings-key-openai")
      .setValue(" synthetic-replacement ");
    await button("common.save").trigger("click");
    await flushPromises();
    expect(showMessage).not.toHaveBeenCalled();
    expect(wrapper.get('[role="alert"]').text()).toBe("settings.aiSaveError");
    expect(wrapper.emitted("save")).toBeUndefined();
    await button("common.save").trigger("click");
    await flushPromises();
    expect(update.mock.calls).toEqual([
      [{ openai: "synthetic-replacement" }],
      [{ openai: "synthetic-replacement" }],
    ]);
    expect(wrapper.emitted("save")).toHaveLength(1);
    wrapper.unmount();
  });

  it("opens a named service with a saved key indicator and discards the draft on cancel", async () => {
    const credentials = existingCredentials();
    const { wrapper, button } = openSettings(credentials, firstService.id);
    await flushPromises();
    const endpoint = wrapper.get<HTMLInputElement>("#settings-api-endpoint");
    expect(wrapper.find(".custom-fields input[type=password]").exists()).toBe(
      false,
    );
    const model = wrapper.get<HTMLInputElement>("#settings-api-model");
    expect(endpoint.element.value).toContain("first.example");
    expect(wrapper.get(".custom-fields .saved-key").text()).toContain(
      "settings.aiKeySaved",
    );
    await endpoint.setValue("https://second.example/v1/chat/completions");
    expect(
      wrapper.get<HTMLInputElement>("#settings-api-key").element.value,
    ).toBe("");
    expect(model.element.value).toBe("");
    expect(wrapper.find(".custom-fields .model-list-toggle").exists()).toBe(
      false,
    );
    await button("common.cancel").trigger("click");
    expect(credentials.services).toEqual([firstService]);
    expect(listGuideModels).not.toHaveBeenCalled();
    expect(credentials.read).not.toHaveBeenCalled();
    expect(credentials.update).not.toHaveBeenCalled();
    wrapper.unmount();
  });

  it("uses stored credentials only at the original endpoint and clears them on save after a change", async () => {
    const credentials = existingCredentials();
    const { wrapper, button } = openSettings(credentials, firstService.id);
    await flushPromises();
    expect(listGuideModels).not.toHaveBeenCalled();
    vi.mocked(listGuideModels).mockResolvedValue(["first-model"]);
    await button("settings.aiLoadModels", firstService.name).trigger("click");
    await flushPromises();
    expect(credentials.read).toHaveBeenCalledExactlyOnceWith(
      firstService.id,
      firstService.endpoint,
    );
    expect(listGuideModels).toHaveBeenCalledWith(
      expect.objectContaining({
        endpoint: firstService.endpoint,
        apiKey: "first-test-key",
      }),
    );
    const endpoint = "https://second.example/v1/chat/completions";
    await wrapper.get("#settings-api-endpoint").setValue(endpoint);
    expect(wrapper.find(".custom-fields .model-list-toggle").exists()).toBe(
      false,
    );
    vi.mocked(listGuideModels).mockResolvedValue(["second-model"]);
    await button("settings.aiLoadModels", firstService.name).trigger("click");
    await flushPromises();
    expect(credentials.read).toHaveBeenCalledTimes(1);
    expect(listGuideModels).toHaveBeenLastCalledWith(
      expect.objectContaining({ endpoint, apiKey: "" }),
    );
    expect(wrapper.get(".custom-fields .model-count").text()).toBe("（1）");
    await wrapper.get("#settings-api-model").setValue("second-model");
    expect(credentials.services).toEqual([firstService]);
    await button("common.save").trigger("click");
    await flushPromises();
    expect(credentials.update).toHaveBeenCalledExactlyOnceWith(
      { [firstService.id]: "" },
      {
        hidden: [],
        services: [
          {
            ...firstService,
            endpoint,
            model: "second-model",
            models: ["second-model"],
          },
        ],
      },
    );
    wrapper.unmount();
  });

  it("uses preset URLs and shows each model lookup outcome beside its service", async () => {
    const credentials = existingCredentials();
    const { wrapper, button } = openSettings(credentials, "openai");
    await flushPromises();
    vi.mocked(listGuideModels)
      .mockResolvedValueOnce(["openai-test-model"])
      .mockRejectedValueOnce(new Error("fake upstream failure"));

    await button("settings.aiLoadModels", "OpenAI").trigger("click");
    await flushPromises();
    await button("settings.aiLoadModels", "DeepSeek").trigger("click");
    await flushPromises();
    expect(listGuideModels).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        endpoint: guidePresets.openai.endpoint,
        apiKey: "first-test-key",
      }),
    );
    expect(listGuideModels).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ endpoint: guidePresets.deepseek.endpoint }),
    );
    const [openAI, deepSeek] = wrapper.findAll(".credential-row");
    expect(openAI.get('[role="status"]').text()).toBe(
      "settings.aiModelsLoaded",
    );
    expect(openAI.get(".model-count").text()).toBe("（1）");
    expect(deepSeek.get('[role="alert"]').text()).toBe(
      "settings.aiModelsError",
    );
    expect(
      deepSeek.get<HTMLInputElement>("#settings-model-deepseek").element.value,
    ).toBe(guidePresets.deepseek.model);
    await openAI.get("#settings-model-openai").setValue("openai-test-model");
    await deepSeek.get("#settings-model-deepseek").setValue("deepseek-manual");
    expect(credentials.presets).toEqual({});
    await button("common.save").trigger("click");
    await flushPromises();
    expect(credentials.update).toHaveBeenCalledExactlyOnceWith(
      {},
      {
        hidden: [],
        services: [firstService],
        presets: {
          openai: { model: "openai-test-model", models: ["openai-test-model"] },
          deepseek: { model: "deepseek-manual", models: [] },
        },
      },
    );
    wrapper.unmount();
  });

  it("opens the full text-model list with the existing default and only filters typed text", async () => {
    const credentials = existingCredentials();
    const { wrapper, button } = openSettings(credentials, "openai");
    await flushPromises();
    vi.mocked(listGuideModels).mockResolvedValue([
      "gpt-5.4-mini",
      "gpt-5.4-mini-2026-03-17",
      "gpt-6.3-astra",
      "tts-1",
      "gpt-4.1",
    ]);
    await button("settings.aiLoadModels", "OpenAI").trigger("click");
    await flushPromises();
    const picker = wrapper.getComponent(ElAutocomplete);
    const input = wrapper.get<HTMLInputElement>("#settings-model-openai");
    const suggest = picker.props("fetchSuggestions") as (
      text: string,
    ) => { value: string }[];
    await input.trigger("focus");
    expect(suggest(input.element.value).map((x) => x.value)).toEqual([
      "gpt-5.4-mini",
      "gpt-6.3-astra",
      "gpt-4.1",
    ]);
    await input.setValue("astr");
    expect(suggest("astr")).toEqual([{ value: "gpt-6.3-astra" }]);
    await input.setValue("gpt-6.3-astra");
    await button("common.save").trigger("click");
    await flushPromises();
    expect(credentials.update.mock.calls[0][0]).toEqual({});
    expect(credentials.update.mock.calls[0][1].presets.openai.model).toBe(
      "gpt-6.3-astra",
    );
    wrapper.unmount();
  });

  it("reports inaccessible saved keys separately and does not send an unauthenticated request", async () => {
    const credentials = existingCredentials();
    credentials.read.mockRejectedValueOnce(new Error("unreadable"));
    const { wrapper, button } = openSettings(credentials, "openai");
    await flushPromises();
    await button("settings.aiLoadModels", "OpenAI").trigger("click");
    await flushPromises();
    expect(wrapper.get('[role="alert"]').text()).toBe(
      "settings.aiKeyReadError",
    );
    expect(listGuideModels).not.toHaveBeenCalled();
    expect(credentials.update).not.toHaveBeenCalled();
    wrapper.unmount();
  });

  it("ignores a pending catalog when a custom endpoint changes", async () => {
    const credentials = existingCredentials();
    const { wrapper, button } = openSettings(credentials, firstService.id);
    await flushPromises();
    let finish!: (ids: string[]) => void;
    vi.mocked(listGuideModels).mockReturnValueOnce(
      new Promise((resolve) => (finish = resolve)),
    );
    await button("settings.aiLoadModels", firstService.name).trigger("click");
    await flushPromises();
    const [{ signal }] = vi.mocked(listGuideModels).mock.calls[0];
    await wrapper
      .get("#settings-api-endpoint")
      .setValue("https://new.example/v1/chat/completions");
    expect(signal.aborted).toBe(true);
    finish(["stale-id"]);
    await flushPromises();
    expect(wrapper.find(".custom-fields .model-list-toggle").exists()).toBe(
      false,
    );
    expect(wrapper.find(".custom-fields [role=status]").exists()).toBe(false);
    wrapper.unmount();
  });

  it("prevents an unauthenticated preset lookup and discards an unsaved model selection", async () => {
    const credentials = existingCredentials();
    credentials.configured.openai = false;
    const { wrapper, button } = openSettings(credentials, "openai");
    await flushPromises();
    await button("settings.aiLoadModels", "OpenAI").trigger("click");
    expect(wrapper.get('[role="status"]').text()).toBe(
      "settings.aiModelsKeyRequired",
    );
    expect(credentials.read).not.toHaveBeenCalled();
    expect(listGuideModels).not.toHaveBeenCalled();

    await wrapper.get("#settings-key-openai").setValue("draft-test-key");
    vi.mocked(listGuideModels).mockResolvedValue(["openai-test-model"]);
    await button("settings.aiLoadModels", "OpenAI").trigger("click");
    await flushPromises();
    expect(listGuideModels).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ apiKey: "draft-test-key" }),
    );
    expect(credentials.read).not.toHaveBeenCalled();
    await wrapper.get("#settings-model-openai").setValue("openai-test-model");
    await button("common.cancel").trigger("click");
    expect(credentials.update).not.toHaveBeenCalled();
    expect(credentials.presets).toEqual({});
    wrapper.unmount();
  });

  it("uses the new default in the assistant even after a temporary choice", async () => {
    const credentials = existingCredentials();
    const selection = mount(
      defineComponent({
        setup() {
          const selection = useGuideModels();
          selection.provider.value = "openai";
          return () => h("p", selection.model.value);
        },
      }),
      { global: { provide: { [guideCredentialsKey]: credentials } } },
    );
    expect(selection.text()).toBe(guidePresets.openai.model);
    const models = mount(
      defineComponent({
        setup() {
          const selection = useGuideModels();
          selection.provider.value = "openai";
          selection.model.value = "temporary";
          return () => h("p", selection.model.value);
        },
      }),
      { global: { provide: { [guideCredentialsKey]: credentials } } },
    );
    expect(models.text()).toBe("temporary");
    credentials.presets.openai = {
      model: "saved-model",
      models: ["saved-model"],
    };
    credentials.revision.value++;
    await flushPromises();
    expect(selection.text()).toBe("saved-model");
    expect(models.text()).toBe("saved-model");
    selection.unmount();
    models.unmount();
  });

  it("stages a new service and visibility changes without opening a generic form", async () => {
    const credentials = existingCredentials();
    const { wrapper, button } = openSettings(credentials, "local");
    await flushPromises();
    expect(wrapper.find("#settings-api-name").exists()).toBe(false);
    await wrapper
      .get('[role="switch"][aria-label="DeepSeek · settings.aiVisible"]')
      .trigger("click");
    await wrapper
      .get('[role="switch"][aria-label="First service · settings.aiVisible"]')
      .trigger("click");
    await button("settings.aiAddService").trigger("click");
    await flushPromises();
    await wrapper.get("#settings-api-name").setValue(" ＯＰＥＮＡＩ ");
    await wrapper
      .get("#settings-api-endpoint")
      .setValue("https://second.example/v1/chat/completions");
    await wrapper.get("#settings-api-model").setValue("second-model");
    await wrapper.get("#settings-api-key").setValue("second-test-key");
    await button("common.save").trigger("click");
    await flushPromises();
    expect(wrapper.get('[role="alert"]').text()).toBe("settings.aiNameTaken");
    expect(credentials.update).not.toHaveBeenCalled();
    await wrapper.get("#settings-api-name").setValue("Second service");
    await button("common.save").trigger("click");
    await flushPromises();
    const [[keys, { hidden, services }]] = credentials.update.mock.calls;
    expect(keys).toEqual({ [services[1].id]: "second-test-key" });
    expect(hidden).toEqual([firstService.id, "deepseek"]);
    expect(services).toEqual([
      firstService,
      {
        id: expect.stringMatching(/^custom-/),
        name: "Second service",
        endpoint: "https://second.example/v1/chat/completions",
        model: "second-model",
        models: [],
      },
    ]);
    expect(wrapper.emitted("save")).toHaveLength(1);
    wrapper.unmount();
  });

  it("deletes a named service and its key only after saving", async () => {
    const credentials = existingCredentials();
    const { wrapper, button } = openSettings(credentials, firstService.id);
    await flushPromises();
    await button("settings.aiRemoveService").trigger("click");
    expect(wrapper.text()).not.toContain(firstService.name);
    expect(credentials.update).not.toHaveBeenCalled();
    await button("common.save").trigger("click");
    await flushPromises();
    expect(credentials.update).toHaveBeenCalledExactlyOnceWith(
      { [firstService.id]: "" },
      {
        hidden: [],
        services: [],
      },
    );
    wrapper.unmount();
  });
});
