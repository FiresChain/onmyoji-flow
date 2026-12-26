/** PVP uses its own ids. Existing builtin-* ids still name the original drawings. */
export interface PvpThemeChoice {
  id: string;
  name: string;
}

export const pvpThemes: readonly PvpThemeChoice[] = [
  { id: "pvp-fwz-40", name: "倚梦飞行" },
  { id: "pvp-si-huo-shi", name: "思祸" },
  { id: "pvp-shen-long-ping", name: "神龙平" },
  { id: "pvp-chan-tun-feng", name: "禅吞凤" },
  { id: "pvp-huo-si-ku-xi-alt", name: "骷吸" },
  { id: "pvp-ping-yue-zuo-huo-shan", name: "平岳" },
  { id: "pvp-ping-yue-zuo-huo-shan-alt", name: "座凤阎" },
];

// Keep the original drawings and their generated titles when reopening old files.
export const legacyPvpThemes: readonly PvpThemeChoice[] = [
  { id: "pvp-si-tun-huo", name: "思吞祸" },
  { id: "pvp-huo-si-ku-xi", name: "祸思" },
];

// Reordering the gallery should not change new canvases' default design.
export const defaultPvpTheme: string = "pvp-si-huo-shi";
export function getPvpTheme(id: string) {
  return pvpThemes.find((t) => t.id === id);
}
export function isPvpTheme(id: unknown): boolean {
  return (
    typeof id === "string" &&
    (!!getPvpTheme(id) || legacyPvpThemes.some((t) => t.id === id))
  );
}
