import { ref } from "vue";
import { DEFAULT_ASSET_BASE_URL } from "./assetCatalog";
import { originalIds, regularExtras } from "./originals";
import { pvpThemes } from "./pvpThemes";

const imageRoles = [
  "cover",
  "thumbnail",
  "paperArt",
  "titleMark",
  "avatarFrame",
  "dividerMark",
  "footerMark",
] as const;
export interface ExtraTheme extends Partial<
  Record<(typeof imageRoles)[number], string>
> {
  id: string;
  name: string;
  base: string;
  path: string;
  ornament?: "flame" | "overlay";
  colors?: Record<string, string>;
}

interface GallerySection {
  events: string[];
  afterEvents: string[];
}
type Gallery = {
  regular: GallerySection & { weekly?: Record<number, string[]> };
  pvp: GallerySection;
};
let gallery: Gallery | undefined;

// The CN schedule uses Beijing civil days, regardless of the device time zone.
const beijingOffset = 8 * 60 * 60 * 1000;
const dayMs = 24 * 60 * 60 * 1000;
export const themeWeekday = (now = Date.now()) =>
  new Date(now + beijingOffset).getUTCDay() || 7;
export const untilThemeMidnight = (now: number) =>
  dayMs - ((now + beijingOffset) % dayMs);

export function themeBadge(id: string, pvp: boolean, day: number) {
  if (gallery?.[pvp ? "pvp" : "regular"].events.includes(id)) return "活动";
  if (!pvp && gallery?.regular.weekly?.[day]?.includes(id)) return "今日";
  return undefined;
}

export function orderThemes<T extends { id: string }>(
  choices: T[],
  pvp: boolean,
  day = themeWeekday(),
  compact = false,
) {
  // In an embed the gallery can mount before the optional pack arrives.
  if (!isThemePackLoaded()) return compact ? choices.slice(0, 6) : choices;
  const section = gallery?.[pvp ? "pvp" : "regular"];
  const weekly = pvp ? undefined : gallery?.regular.weekly;
  const today = weekly?.[day] ?? [];
  const remaining = new Map(choices.map((theme) => [theme.id, theme]));
  if (compact && weekly) {
    const active = new Set([...(section?.events ?? []), ...today]);
    for (const id of Object.values(weekly).flat()) {
      if (!active.has(id)) remaining.delete(id);
    }
  }
  const ordered: T[] = [];
  for (const id of [
    ...(section?.events ?? []),
    ...today,
    ...(section?.afterEvents ?? []),
  ]) {
    const theme = remaining.get(id);
    if (theme) {
      ordered.push(theme);
      remaining.delete(id);
    }
  }
  const result = [...ordered, ...remaining.values()];
  return compact ? result.slice(0, 6) : result;
}

const extras = new Map<string, ExtraTheme>();
export const extraTheme = (id: string) => extras.get(id);
export const themeLayout = (id: string) => extraTheme(id)?.base ?? id;
export { regularExtras };
let pending: Promise<void> | undefined;
const ready = ref(false);
export const isThemePackLoaded = () => ready.value;

// Only allow data overrides on layouts that ship with this Flow version.
function install(
  input: { schemaVersion: number; themes: ExtraTheme[]; gallery?: Gallery },
  url: string,
) {
  if (input?.schemaVersion !== 1 || !Array.isArray(input.themes))
    throw new Error("无效扩展主题包");
  if (input.gallery !== undefined) {
    for (const group of ["regular", "pvp"] as const) {
      const section = input.gallery?.[group];
      for (const list of [section?.events, section?.afterEvents]) {
        if (!Array.isArray(list) || !list.every((id) => typeof id === "string"))
          throw new Error("无效主题排序配置");
      }
    }
  }
  const weekly = input.gallery?.regular.weekly;
  if (
    weekly !== undefined &&
    (!weekly ||
      typeof weekly !== "object" ||
      Array.isArray(weekly) ||
      Object.entries(weekly).some(
        ([key, list]) =>
          !/^[1-7]$/.test(key) ||
          !Array.isArray(list) ||
          !list.every((id) => typeof id === "string"),
      ))
  )
    throw new Error("无效主题周历");
  const root = new URL(".", new URL(url, document.baseURI));
  const ids = new Set<string>();
  const pvpBases = new Set(pvpThemes.map((t) => t.id));
  for (const t of input.themes) {
    if (
      !t ||
      typeof t.name !== "string" ||
      !t.name.trim() ||
      typeof t.base !== "string" ||
      typeof t.id !== "string" ||
      typeof t.path !== "string" ||
      !/^\d{4}\/[a-z0-9][a-z0-9-]*$/.test(t.path) ||
      t.id !==
        (t.base.startsWith("pvp-") ? "pvp-extra-" : "builtin-extra-") +
          t.path.replace("/", "-") ||
      ids.has(t.id) ||
      imageRoles
        .map((role) => t[role])
        .some(
          (file) =>
            file !== undefined &&
            (typeof file !== "string" ||
              !/^[a-zA-Z0-9_-]+\.(webp|png|jpg)$/.test(file)),
        ) ||
      (t.colors !== undefined &&
        (!t.colors ||
          typeof t.colors !== "object" ||
          Array.isArray(t.colors) ||
          Object.entries(t.colors).some(
            ([k, v]) =>
              typeof v !== "string" ||
              ![k, v].every((c) => /^#[a-f0-9]{6}$/i.test(c)),
          )))
    )
      throw new Error("扩展主题配置无效");
    ids.add(t.id);
  }
  for (const t of input.themes) {
    const pvp = t.id.startsWith("pvp-");
    if (
      pvp
        ? !pvpBases.has(t.base)
        : t.base === "regular-guide"
          ? !t.cover
          : !originalIds.some((id) => id === t.base)
    )
      continue;
    const theme = { ...t };
    for (const role of imageRoles) {
      if (t[role]) theme[role] = new URL(t.path + "/" + t[role], root).href;
    }
    extras.set(t.id, theme);
    if (pvp) pvpThemes.push({ id: t.id, name: t.name });
    else regularExtras.push(theme);
  }
  gallery = input.gallery;
}

export function loadThemePack(baseUrl?: string) {
  if (ready.value) return Promise.resolve();
  const base = (baseUrl?.trim() || DEFAULT_ASSET_BASE_URL).replace(/\/+$/, "");
  const url =
    import.meta.env.VITE_FLOW_THEME_URL || base + "/flow/themes/catalog.json";
  return (pending ??= (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    try {
      const response = await fetch(url, { signal: controller.signal });
      if (response.status !== 404) {
        if (!response.ok) throw new Error("HTTP " + response.status);
        install(await response.json(), url);
      }
      ready.value = true;
    } catch (error) {
      console.warn("扩展主题加载失败，继续使用内置主题", error);
    } finally {
      clearTimeout(timer);
    }
  })().finally(() => {
    pending = undefined;
  }));
}

// Only transform the unbound design, before any player content is applied.
export function recolor<T>(source: T, theme: ExtraTheme): T {
  const palette = new Map(
    Object.entries(theme.colors ?? {}).map(([from, to]) => [
      from.toLowerCase(),
      to,
    ]),
  );
  return JSON.parse(
    JSON.stringify(source, (_, value) =>
      typeof value === "string" && value.includes("#")
        ? value.replace(
            /#[a-f0-9]{6}/gi,
            (c) => palette.get(c.toLowerCase()) ?? c,
          )
        : value,
    ),
  );
}
