import { reactive, readonly, ref, type InjectionKey } from "vue";
import type { GuidePreset } from "./presets";

const providers = ["openai", "deepseek"] as const;
const storeName = "providers";
type StoredKey = {
  key: CryptoKey;
  iv: Uint8Array<ArrayBuffer>;
  data: ArrayBuffer;
};
type Updates = Partial<Record<string, string>>;
export type GuideSettingsTarget = GuidePreset | "local" | `custom-${string}`;
export type GuideModelSettings = { model: string; models: string[] };
export type GuidePresetSettings = Partial<
  Record<GuidePreset, GuideModelSettings>
>;
export type GuideService = GuideModelSettings & {
  id: `custom-${string}`;
  name: string;
  endpoint: string;
};
type ServiceConfig = {
  hidden: string[];
  services: GuideService[];
  presets?: GuidePresetSettings;
};
const settingsKey = "service-config";

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("onmyoji-flow.guide-keys", 1);
    request.onupgradeneeded = () => request.result.createObjectStore(storeName);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}

async function transaction<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await openDatabase();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(storeName, mode);
      tx.onabort = () => reject(tx.error);
      const request = run(tx.objectStore(storeName));
      tx.oncomplete = () => resolve(request.result);
    });
  } finally {
    db.close();
  }
}

// Keep plaintext out of storage and bind each ciphertext to its provider.
// Same-origin scripts still have access to this device-local key.
async function seal(id: string, value: string): Promise<StoredKey> {
  const key = await crypto.subtle.generateKey(
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: new TextEncoder().encode(id) },
    key,
    new TextEncoder().encode(value),
  );
  return { key, iv, data };
}

export function createGuideCredentials() {
  const revision = ref(0);
  const configured = reactive<Record<string, boolean>>({
    openai: false,
    deepseek: false,
  });
  const hidden = reactive<string[]>([]);
  const services = reactive<GuideService[]>([]);
  const presets = reactive<GuidePresetSettings>({});

  function sync(ids: IDBValidKey[], config?: ServiceConfig) {
    if (config) {
      services.splice(0, services.length, ...config.services);
      hidden.splice(0, hidden.length, ...config.hidden);
      for (const id of providers) {
        const value = config.presets?.[id];
        if (value) presets[id] = value;
        else delete presets[id];
      }
    }
    for (const id of Object.keys(configured)) delete configured[id];
    for (const id of [...providers, ...services.map((s) => s.id)])
      configured[id] = ids.includes(id);
  }
  const ready = (async () => {
    let metadata: IDBRequest<ServiceConfig>;
    const ids = await transaction("readonly", (store) => {
      metadata = store.get(settingsKey);
      return store.getAllKeys();
    });
    sync(ids, metadata!.result);
  })();
  // Settings observes the rejection. No storage is required for offline analysis.
  void ready.catch(() => {});

  async function update(changes: Updates, next?: ServiceConfig) {
    await ready;
    // Only persist the allowlisted fields, never the settings form or its key inputs.
    const presetConfig: GuidePresetSettings = {};
    for (const id of providers) {
      const value = (next?.presets ?? presets)[id];
      if (value)
        presetConfig[id] = { model: value.model, models: [...value.models] };
    }
    const config: ServiceConfig | undefined = next && {
      hidden: [...new Set(next.hidden)],
      ...(Object.keys(presetConfig).length && { presets: presetConfig }),
      services: next.services.map(({ id, name, endpoint, model, models }) => ({
        id,
        name,
        endpoint,
        model,
        models: [...models],
      })),
    };
    const targets = config?.services ?? services;
    const endpoints = new Map<string, string>(
      targets.map((s) => [s.id, s.endpoint]),
    );
    if (
      endpoints.size !== targets.length ||
      targets.some((s) => !/^custom-[\w-]+$/.test(s.id))
    )
      throw new Error("服务标识无效");
    const records = await Promise.all(
      [...providers, ...endpoints.keys()]
        .filter((id) => changes[id] !== undefined)
        .map(async (id) => {
          const value = changes[id]!.trim();
          const binding = endpoints.has(id)
            ? id + "\n" + endpoints.get(id)
            : id;
          return { id, record: value ? await seal(binding, value) : null };
        }),
    );
    if (!config && !records.length) return;
    const ids = await transaction("readwrite", (store) => {
      if (config) {
        for (const old of services) {
          if (endpoints.get(old.id) !== old.endpoint) store.delete(old.id);
        }
        store.put(config, settingsKey);
      }
      for (const { id, record } of records) {
        if (record) store.put(record, id);
        else store.delete(id);
      }
      return store.getAllKeys();
    });
    sync(ids, config);
    revision.value++;
  }

  async function read(
    id: GuideSettingsTarget,
    endpoint?: string,
  ): Promise<string> {
    try {
      await ready;
      const service = services.find((s) => s.id === id);
      if (
        id === "local" ||
        (id.startsWith("custom-") &&
          (!service || service.endpoint !== endpoint))
      )
        return "";
      const binding = service ? id + "\n" + service.endpoint : id;
      const record: StoredKey | undefined = await transaction(
        "readonly",
        (store) => store.get(id),
      );
      if (!record) {
        configured[id] = false;
        return "";
      }
      const result = await crypto.subtle.decrypt(
        {
          name: "AES-GCM",
          iv: record.iv,
          additionalData: new TextEncoder().encode(binding),
        },
        record.key,
        record.data,
      );
      return new TextDecoder().decode(result);
    } catch {
      throw new Error("无法读取本机密钥，请在设置中重新填写。");
    }
  }
  return {
    revision: readonly(revision),
    configured: readonly(configured),
    hidden: readonly(hidden),
    services: readonly(services),
    presets: readonly(presets),
    ready,
    update,
    read,
  };
}

export const guideCredentialsKey: InjectionKey<
  ReturnType<typeof createGuideCredentials>
> = Symbol("guideCredentials");
