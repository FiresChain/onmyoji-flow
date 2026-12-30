import { extraTheme, recolor } from "@/configs/themePack";
import ink from "@/configs/originals/art/ink.webp?inline";
import moon from "@/configs/originals/art/moon.webp?inline";
import palace from "@/configs/originals/art/palace.webp?inline";
import pulse from "@/configs/originals/art/pulse.webp?inline";
import sakura from "@/configs/originals/art/sakura.webp?inline";
import white from "@/configs/originals/art/white.webp?inline";
import dreamFlight from "@/configs/originals/art/dream-flight.webp?inline";
import { sans, serif } from "@/configs/originals/card";
import {
  mirrorMoonArt,
  previousSiHuoShi,
  pvpArt,
  studioArt,
  type StudioArt,
} from "@/configs/pvpArt";
import { getPvpTheme, isPvpTheme } from "@/configs/pvpThemes";

const themes = {
  "builtin-dream-flight": {
    art: dreamFlight,
    artName: "雪月结守",
    paper: "#ffffff",
    surface: "#F5F7FD",
    tint: "#ECF0FC",
    line: "#B38A50",
    ink: "#202640",
    accent: "#414F88",
    banner: "#414F88",
    bannerText: "#FFFFFF",
    table: "#414F88",
    font: serif,
  },
  "builtin-sakura": {
    art: sakura,
    artName: "春枝与绯伞",
    paper: "#fff6f5",
    surface: "#fffaf7",
    tint: "#f9e8e9",
    line: "#ddb4bc",
    ink: "#2c2228",
    accent: "#86294f",
    banner: "#59283d",
    bannerText: "#fff7ed",
    table: "#a84568",
    font: serif,
  },
  "builtin-moon": {
    art: moon,
    artName: "月下鸟居与灯影",
    paper: "#0c1d35",
    surface: "#152b45",
    tint: "#203951",
    line: "#52677a",
    ink: "#fff7e6",
    accent: "#f3d395",
    banner: "#284766",
    bannerText: "#fff7e6",
    table: "#244868",
    font: serif,
  },
  "builtin-ink": {
    art: ink,
    artName: "云山松鹤",
    paper: "#f3ecda",
    surface: "#f8f3e6",
    tint: "#e9e6d6",
    line: "#b4af96",
    ink: "#232e2a",
    accent: "#8a372d",
    banner: "#32413b",
    bannerText: "#faf4e4",
    table: "#4d5d50",
    font: serif,
  },
  "builtin-palace": {
    art: palace,
    artName: "绯月灯市",
    titleFade:
      "linear-gradient(90deg,#fff0d7f5 0%,#fff0d7db 40%,#fff0d700 76%)",
    paper: "#fff0d7",
    surface: "#fff8e9",
    tint: "#f7e5c8",
    line: "#d2a478",
    ink: "#422526",
    accent: "#8b3520",
    banner: "#813c30",
    bannerText: "#fff0c9",
    table: "#9b503d",
    font: serif,
  },
  "builtin-white": {
    art: white,
    artName: "金风与鹤",
    titleFade:
      "linear-gradient(90deg,#fbfbf8ef 0%,#fbfbf8bc 40%,#fbfbf800 72%)",
    paper: "#fbfbf8",
    surface: "#ffffff",
    tint: "#fff4bf",
    line: "#cebf7d",
    ink: "#111820",
    accent: "#a3371e",
    banner: "#f9db34",
    bannerText: "#111820",
    table: "#f9db34",
    font: sans,
  },
  "builtin-pulse": {
    art: pulse,
    artName: "星宿与狐面",
    paper: "#101026",
    surface: "#1a1b37",
    tint: "#252442",
    line: "#55537d",
    ink: "#f5f4ff",
    accent: "#71fbe2",
    banner: "#343063",
    bannerText: "#f5f4ff",
    table: "#3c3675",
    font: sans,
  },
};

export type LinkedTeamTheme = (typeof themes)[keyof typeof themes] & {
  pvp?: {
    id: string;
    legacy: boolean;
    inkNumbers: boolean;
    studio?: StudioArt;
    sectionMark?: string;
    footMark?: string;
    gold: string;
    folded: boolean;
    marks: readonly string[];
    titleMark: string;
    cornerMark: string;
  };
};

export type PvpEdition = "legacy" | "imagery" | "studio" | "ink";

export function linkedTeamTheme(
  id: string,
  edition: PvpEdition = "ink",
): LinkedTeamTheme {
  const extra = extraTheme(id);
  if (extra) {
    const result = recolor(
      linkedTeamTheme(
        extra.base === "regular-guide" ? "builtin-dream-flight" : extra.base,
        edition,
      ),
      extra,
    );
    result.artName = extra.name;
    if (extra.cover) result.art = extra.cover;
    if (result.pvp) result.pvp.id = id;
    return result;
  }
  if (isPvpTheme(id)) {
    const legacy = edition === "legacy";
    const inkNumbers = edition === "ink" && !!getPvpTheme(id);
    const mirror =
      inkNumbers && id === "pvp-chan-tun-feng" ? mirrorMoonArt : undefined;
    const studio =
      edition === "studio" || edition === "ink"
        ? studioArt[id as keyof typeof pvpArt]
        : undefined;
    const art =
      legacy && id === "pvp-si-huo-shi"
        ? previousSiHuoShi
        : pvpArt[id as keyof typeof pvpArt];
    const {
      gold,
      folded,
      marks,
      titleMark,
      cornerMark,
      sectionMark,
      footMark,
      ...base
    } = art as typeof art & { sectionMark?: string; footMark?: string };
    const accent = mirror?.accent ?? studio?.accent ?? base.accent;
    const foil = mirror?.gold ?? studio?.gold ?? gold;
    return {
      ...base,
      art: mirror?.art ?? base.art,
      surface: mirror?.surface ?? base.surface,
      ink: mirror?.ink ?? studio?.ink ?? base.ink,
      tint: mirror?.tint ?? studio?.tint ?? base.tint,
      accent,
      font: studio ? (studio.numeral === "heavy" ? sans : serif) : base.font,
      paper: "#ffffff",
      line: foil,
      banner: accent,
      bannerText: "#ffffff",
      table: accent,
      pvp: {
        id,
        inkNumbers,
        studio,
        gold: foil,
        folded,
        marks: studio?.marks ?? marks,
        titleMark: studio?.title ?? titleMark,
        cornerMark: studio?.notes ?? cornerMark,
        sectionMark: studio?.table ?? sectionMark,
        footMark: studio?.foot ?? footMark,
        legacy,
      },
    };
  }
  return Object.prototype.hasOwnProperty.call(themes, id)
    ? themes[id as keyof typeof themes]
    : themes["builtin-sakura"];
}
