import dreamingRibbon from "./pvpArt/dreaming-ribbon.webp?inline";
import dragonTealWave from "./pvpArt/dragon-teal-wave.webp?inline";
import moonIceFlower from "./pvpArt/moon-ice-flower.webp?inline";
import eclipseWhiteFeather from "./pvpArt/eclipse-white-feather.webp?inline";
import eclipseBat from "./pvpArt/eclipse-bat.webp?inline";
import phoenixFiretip from "./pvpArt/phoenix-firetip.webp?inline";
import mountainPurplePeak from "./pvpArt/mountain-purple-peak.webp?inline";
import mountainFireFan from "./pvpArt/mountain-fire-fan.webp?inline";
import masakadoSword from "./pvpArt/masakado-sword.webp?inline";
import siTunHuo from "./pvpArt/brew.webp?inline";
import siHuoShi from "./pvpArt/si-huo-shi.webp?inline";
import snowLetter from "./pvpArt/snow-letter.webp?inline";
import goldBranch from "./pvpArt/gold-branch.png?inline";
import stoneFlower from "./pvpArt/stone-flower.png?inline";
import shenLongPing from "./pvpArt/tide.webp?inline";
import huoSiKuXi from "./pvpArt/ashes.webp?inline";
import huoSiKuXiAlt from "./pvpArt/eclipse.webp?inline";
import chanTunFeng from "./pvpArt/mirror.webp?inline";
import mirrorMoon from "./pvpArt/mirror-moon.webp?inline";
import pingYueZuoHuoShan from "./pvpArt/summit.webp?inline";
import pingYueZuoHuoShanAlt from "./pvpArt/feather.webp?inline";
import sjsAwakeningWheel from "./pvpArt/sjs-awakening-wheel.webp?inline";
import spiritWine from "./pvpArt/spirit-wine.webp?inline";
import hjsCrimsonPlume from "./pvpArt/hjs-crimson-plume.webp?inline";
import silverPlume from "./pvpArt/silver-plume.webp?inline";
import goldFlame from "./pvpArt/gold-flame.webp?inline";
import scjGoldPetals from "./pvpArt/scj-gold-petals.webp?inline";
import moonGoldDisc from "./pvpArt/moon-gold-disc.webp?inline";
import dragonGoldEmblem from "./pvpArt/dragon-gold-emblem.webp?inline";
import masakadoSun from "./pvpArt/masakado-sun.webp?inline";
import moonCrystalArc from "./pvpArt/moon-crystal-arc.webp?inline";
import crimsonCord from "./pvpArt/crimson-cord.webp?inline";
import skeletonBoneFan from "./pvpArt/skeleton-bone-fan.webp?inline";
import eclipseCrimsonMoon from "./pvpArt/eclipse-crimson-moon.webp?inline";
import skeletonBronzeHook from "./pvpArt/skeleton-bronze-hook.webp?inline";
import skeletonRedRibbon from "./pvpArt/skeleton-red-ribbon.webp?inline";
import mirrorInk from "./pvpArt/mirror-ink.webp?inline";
import phoenixGoldFeather from "./pvpArt/phoenix-gold-feather.webp?inline";
import phoenixIndigoFeather from "./pvpArt/phoenix-indigo-feather.webp?inline";
import mountainCloudScroll from "./pvpArt/mountain-cloud-scroll.webp?inline";
import masakadoFlame from "./pvpArt/masakado-flame.webp?inline";
import fortuneWind from "./pvpArt/fortune-wind.webp?inline";
import judgeFlame from "./pvpArt/judge-flame.webp?inline";
import dreamFlight from "./pvpArt/dream-flight.webp?inline";
import dreamPetals from "./pvpArt/dream-petals.webp?inline";
import dreamBlossom from "./pvpArt/dream-blossom.webp?inline";
import dreamKey from "./pvpArt/dream-key.webp?inline";
import dreamFeather from "./pvpArt/dream-feather.webp?inline";
import dreamSpark from "./pvpArt/dream-spark.webp?inline";
import dreamCircle from "./pvpArt/dream-circle.webp?inline";
import dreamSigil from "./pvpArt/dream-sigil.webp?inline";
import dreamCrystal from "./pvpArt/dream-crystal.webp?inline";
import dreamWings from "./pvpArt/dream-wings.webp?inline";
import { kai, sans, serif } from "./originals/card";

// 风物志 40 · 樱缘际会、梦钥覆羽·华彩、点触和小纸人出场纹样。
const dreamPalette = {
  ink: "#31263F",
  accent: "#973F62",
  gold: "#B78245",
  tint: "#FAEAF1",
  marks: [dreamBlossom, dreamCircle, dreamSigil],
};

// The old green palette below is still needed to recognise unedited saved layers.
export const mirrorMoonArt = {
  art: mirrorMoon,
  ink: "#30202D",
  accent: "#63374F",
  gold: "#BC7D36",
  tint: "#F8EAE3",
  surface: "#FFFAF5",
};

// Rebuild the earlier illustration only as a merge baseline for saved drawings.
export const previousSiHuoShi = {
  art: siHuoShi,
  artName: "思金神·笼梦祸津神·石长姬",
  ink: "#311827",
  accent: "#8B2A44",
  tint: "#F7EBE9",
  surface: "#fdfaf9",
  font: kai,
  gold: "#C18644",
  folded: false,
  marks: [sjsAwakeningWheel, hjsCrimsonPlume, scjGoldPetals],
  titleMark: silverPlume,
  cornerMark: goldFlame,
};

export const pvpArt = {
  "pvp-si-tun-huo": {
    art: siTunHuo,
    artName: "思金神·鬼王酒吞童子·笼梦祸津神",
    ink: "#2D1A23",
    accent: "#973623",
    tint: "#FBEDE3",
    surface: "#fefaf7",
    font: sans,
    gold: "#CC803D",
    folded: false,
    marks: [sjsAwakeningWheel, spiritWine, hjsCrimsonPlume],
    titleMark: silverPlume,
    cornerMark: goldFlame,
  },
  "pvp-si-huo-shi": {
    art: snowLetter,
    artName: "思金神·笼梦祸津神·石长姬",
    ink: "#2F2029",
    accent: "#A13042",
    tint: "#FFF3EC",
    surface: "#FFFAF8",
    font: serif,
    gold: "#B58A54",
    folded: false,
    marks: [hjsCrimsonPlume, sjsAwakeningWheel, scjGoldPetals],
    titleMark: goldBranch,
    cornerMark: crimsonCord,
    sectionMark: stoneFlower,
    footMark: silverPlume,
  },
  "pvp-shen-long-ping": {
    art: shenLongPing,
    artName: "神无月·龙珏·平将门",
    ink: "#102833",
    accent: "#106560",
    tint: "#E3F2EF",
    surface: "#f7fbfb",
    font: sans,
    gold: "#B88D38",
    folded: true,
    marks: [moonGoldDisc, dragonGoldEmblem, masakadoSun],
    titleMark: moonCrystalArc,
    cornerMark: moonGoldDisc,
  },
  "pvp-huo-si-ku-xi": {
    art: huoSiKuXi,
    artName: "笼梦祸津神·思金神",
    ink: "#1C2434",
    accent: "#304A76",
    tint: "#ECEFF3",
    surface: "#fafbfc",
    font: serif,
    gold: "#B4603F",
    folded: false,
    marks: [hjsCrimsonPlume, sjsAwakeningWheel],
    titleMark: silverPlume,
    cornerMark: crimsonCord,
  },
  "pvp-huo-si-ku-xi-alt": {
    art: huoSiKuXiAlt,
    artName: "荒骷髅·蚀月吸血姬",
    ink: "#261625",
    accent: "#7D2451",
    tint: "#F8E9F1",
    surface: "#fdf9fb",
    font: kai,
    gold: "#AF775E",
    folded: true,
    marks: [skeletonBoneFan, eclipseCrimsonMoon],
    titleMark: skeletonBronzeHook,
    cornerMark: skeletonRedRibbon,
  },
  "pvp-chan-tun-feng": {
    art: chanTunFeng,
    artName: "禅心云外镜·鬼王酒吞童子·百羽凤凰火",
    ink: "#182E2F",
    accent: "#335A45",
    tint: "#EFF2E4",
    surface: "#fbfbf8",
    font: serif,
    gold: "#B57127",
    folded: false,
    marks: [mirrorInk, spiritWine, phoenixGoldFeather],
    titleMark: phoenixIndigoFeather,
    cornerMark: mirrorInk,
  },
  "pvp-ping-yue-zuo-huo-shan": {
    art: pingYueZuoHuoShan,
    artName: "平将门·云间不见岳",
    ink: "#3B1F19",
    accent: "#A0351B",
    tint: "#FAEDE4",
    surface: "#fefaf8",
    font: sans,
    gold: "#B07D36",
    folded: false,
    marks: [masakadoSun, mountainCloudScroll],
    titleMark: masakadoFlame,
    cornerMark: masakadoSun,
  },
  "pvp-ping-yue-zuo-huo-shan-alt": {
    art: pingYueZuoHuoShanAlt,
    artName: "福悦座敷童子·百羽凤凰火·大夜摩天阎魔",
    ink: "#272E36",
    accent: "#894614",
    tint: "#FEF2DB",
    surface: "#fffbf5",
    font: serif,
    gold: "#BD812E",
    folded: false,
    marks: [fortuneWind, phoenixGoldFeather, judgeFlame],
    titleMark: phoenixIndigoFeather,
    cornerMark: fortuneWind,
  },
  "pvp-fwz-40": {
    ...dreamPalette,
    art: dreamFlight,
    artName: "樱缘际会",
    surface: "#FFFBFC",
    font: serif,
    folded: false,
    titleMark: dreamKey,
    cornerMark: dreamCrystal,
    sectionMark: dreamBlossom,
    footMark: dreamWings,
  },
};

// Slot assignments from the original studio themes, independent of the local studio.
export interface StudioArt {
  name: string;
  ink: string;
  accent: string;
  gold: string;
  tint: string;
  titleFont: string;
  numeral: "heavy" | "italic" | "seal" | "classic";
  marks: readonly string[];
  cover: string;
  title: string;
  author: string;
  chapter: string;
  branch: string;
  notes: string;
  table: string;
  skills: string;
  foot: string;
}
export const studioArt: Partial<Record<keyof typeof pvpArt, StudioArt>> = {
  "pvp-si-tun-huo": {
    name: "焚夜醉歌",
    ink: "#2E1921",
    accent: "#9D361C",
    gold: "#D68838",
    tint: "#FDEDE0",
    titleFont: sans,
    numeral: "heavy",
    marks: [sjsAwakeningWheel, hjsCrimsonPlume],
    cover: goldFlame,
    title: crimsonCord,
    author: goldFlame,
    chapter: silverPlume,
    branch: stoneFlower,
    notes: dreamingRibbon,
    table: crimsonCord,
    skills: stoneFlower,
    foot: goldFlame,
  },
  "pvp-shen-long-ping": {
    name: "沧海月明",
    ink: "#0D2935",
    accent: "#086864",
    gold: "#BA9139",
    tint: "#E1F3F0",
    titleFont: serif,
    numeral: "italic",
    marks: [dragonGoldEmblem, masakadoSun, moonGoldDisc],
    cover: dragonTealWave,
    title: moonGoldDisc,
    author: masakadoSun,
    chapter: dragonGoldEmblem,
    branch: moonCrystalArc,
    notes: moonIceFlower,
    table: moonGoldDisc,
    skills: moonCrystalArc,
    foot: masakadoSun,
  },
  "pvp-huo-si-ku-xi": {
    name: "霜火相照",
    ink: "#192636",
    accent: "#284D7A",
    gold: "#AD4B39",
    tint: "#EAF0F5",
    titleFont: kai,
    numeral: "classic",
    marks: [sjsAwakeningWheel, hjsCrimsonPlume],
    cover: dreamingRibbon,
    title: goldFlame,
    author: goldFlame,
    chapter: crimsonCord,
    branch: dreamingRibbon,
    notes: silverPlume,
    table: goldFlame,
    skills: dreamingRibbon,
    foot: goldFlame,
  },
  "pvp-huo-si-ku-xi-alt": {
    name: "骨月夜行",
    ink: "#261625",
    accent: "#7D2451",
    gold: "#AF775E",
    tint: "#F8E9F1",
    titleFont: serif,
    numeral: "seal",
    marks: [skeletonBoneFan, eclipseCrimsonMoon],
    cover: eclipseWhiteFeather,
    title: eclipseCrimsonMoon,
    author: skeletonBoneFan,
    chapter: eclipseBat,
    branch: skeletonBronzeHook,
    notes: skeletonRedRibbon,
    table: eclipseCrimsonMoon,
    skills: skeletonBronzeHook,
    foot: skeletonBoneFan,
  },
  "pvp-chan-tun-feng": {
    name: "镜火禅心",
    ink: "#152F30",
    accent: "#285D4A",
    gold: "#A86624",
    tint: "#ECF2E6",
    titleFont: kai,
    numeral: "classic",
    marks: [phoenixGoldFeather],
    cover: phoenixGoldFeather,
    title: phoenixFiretip,
    author: phoenixIndigoFeather,
    chapter: phoenixIndigoFeather,
    branch: phoenixFiretip,
    notes: phoenixGoldFeather,
    table: phoenixFiretip,
    skills: phoenixFiretip,
    foot: phoenixIndigoFeather,
  },
  "pvp-ping-yue-zuo-huo-shan": {
    name: "山河落日",
    ink: "#3B1F19",
    accent: "#A0351B",
    gold: "#B07D36",
    tint: "#FAEDE4",
    titleFont: sans,
    numeral: "heavy",
    marks: [masakadoSun, mountainCloudScroll],
    cover: masakadoFlame,
    title: mountainPurplePeak,
    author: masakadoSword,
    chapter: masakadoSun,
    branch: mountainCloudScroll,
    notes: mountainFireFan,
    table: mountainPurplePeak,
    skills: mountainCloudScroll,
    foot: masakadoSword,
  },
  "pvp-ping-yue-zuo-huo-shan-alt": {
    name: "金羽迎福",
    ink: "#273037",
    accent: "#8A4811",
    gold: "#C08323",
    tint: "#FFF3D9",
    titleFont: kai,
    numeral: "classic",
    marks: [phoenixGoldFeather],
    cover: phoenixFiretip,
    title: phoenixGoldFeather,
    author: phoenixIndigoFeather,
    chapter: phoenixIndigoFeather,
    branch: phoenixGoldFeather,
    notes: phoenixFiretip,
    table: phoenixGoldFeather,
    skills: phoenixGoldFeather,
    foot: phoenixIndigoFeather,
  },
  "pvp-fwz-40": {
    ...dreamPalette,
    name: "倚梦飞行",
    titleFont: kai,
    numeral: "seal",
    cover: dreamPetals,
    title: dreamKey,
    author: dreamFeather,
    chapter: dreamSpark,
    branch: dreamBlossom,
    notes: dreamCrystal,
    table: dreamBlossom,
    skills: dreamCrystal,
    foot: dreamWings,
  },
};
