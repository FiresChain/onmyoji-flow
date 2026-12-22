import {
  getAssetDataSource,
  isAssetCatalogLoaded,
  type DisplayAssetRecord,
} from "@/configs/assetCatalog";
import { effectIdFor } from "./formationDictionary";
import { effectAsset } from "./yuhunEffects";
import { resolveAssetUrl } from "./assetUrl";
import type { GraphNode } from "@/ts/schema";
import type { LinkedMember } from "./linkedTeams";

type Soul = Extract<DisplayAssetRecord, { library: "yuhun" }>;
type Skill = Extract<DisplayAssetRecord, { library: "onmyojiSkill" }>;

const keyOf = (value: string) => value.normalize("NFKC").trim().toLowerCase();

let soulCatalog: Soul[] | undefined;
let skillCatalog: Skill[] | undefined;

function assetIcon(avatar: string | undefined): string | undefined {
  return avatar ? (resolveAssetUrl(avatar) as string) : undefined;
}

/** Match only named sets. A stat denotes an effect only in a two-piece slot. */
export function soulAsset(sets: string, pair = false, legacy = false) {
  const value = sets.trim().replace(/\s*(?:两件套|二件套|2\s*件套?)\s*$/u, "");
  if (pair && !legacy) {
    const id = effectIdFor(value);
    if (id !== undefined) return effectAsset(id);
  }
  if (!isAssetCatalogLoaded()) return;
  soulCatalog ??= getAssetDataSource("yuhun", "zh") as Soul[];
  const match = findSuit(value, soulCatalog, !legacy && !pair);
  if (!match?.avatar) return;
  return { ...match, library: "yuhun" as const, assetId: "yuhun:" + match.id };
}

const looseNames = ["散件", "不限套装", "不限", "随意", "任意"];

function findSuit<T extends DisplayAssetRecord>(
  value: string,
  catalog: T[],
  allowLoose: boolean,
) {
  const name = keyOf(value);
  if (!name || looseNames.includes(name))
    return allowLoose
      ? catalog.find((item) => item.id === "300000")
      : undefined;
  const exact = catalog.filter(
    (item) => item.id !== "300000" && keyOf(item.name) === name,
  );
  const matches = exact.length
    ? exact
    : catalog.filter(
        (item) =>
          "shortName" in item &&
          item.id !== "300000" &&
          keyOf(item.shortName ?? "") === name,
      );
  return matches.length === 1 ? matches[0] : undefined;
}

export function suitThumbnails(
  label: string,
  catalog: DisplayAssetRecord[],
  pair = false,
) {
  const parts = (label.trim() || "散件").split(/([/／、>＞\n]|或)/u);
  return parts.flatMap((part, index) => {
    const name = part.trim();
    if (index % 2 || !name) return [];
    const effectId = pair ? effectIdFor(name) : undefined;
    const suitName = pair
      ? name.replace(/\s*(?:两件套|二件套|2\s*件套?)\s*$/u, "")
      : name;
    return [
      {
        name,
        avatar:
          effectId === undefined
            ? findSuit(suitName, catalog, !pair)?.avatar
            : effectAsset(effectId)?.avatar,
        separator: /[>＞]/u.test(parts[index - 1] ?? "")
          ? (">" as const)
          : ("/" as const),
      },
    ];
  });
}

// An inline caption may represent several sets. Only replace the exact
// original term at this position; leave the author's free text alone.
export function changedSoulCaption(
  text: GraphNode["properties"]["text"],
  tokenIndex: number,
  oldAsset: Record<string, unknown> | null,
  name: string,
) {
  if (!text?.content || text.rich || !name || !oldAsset) return;
  const parts = text.content.split(/([/／+＋、>＞]|或)/u);
  const term = parts[tokenIndex];
  if (!term) return;
  const oldName = term.trim().replace(/\s*(?:2件|两件套|二件套)$/u, "");
  if (
    !oldName ||
    (oldName !== oldAsset.name &&
      oldName !== oldAsset.shortName &&
      !(oldAsset.id === "300000" && looseNames.includes(oldName)))
  )
    return;
  parts[tokenIndex] = term.replace(oldName, () => name);
  return { ...text, content: parts.join("") };
}

export type InlineSkill = {
  key: string;
  name: string;
  icon?: string;
  level?: number;
};

function skillLabel(value: string) {
  const [, name, level] = /^(.*?)\s+Lv\.?\s*(\d+)$/i.exec(value) ?? [];
  return {
    name: (name ?? value).trim(),
    level: level && Number(level) > 0 ? Number(level) : undefined,
  };
}

const shortSkillName = (name: string) => name.replace(/^[^·・]+[·・]/u, "");

function textSkill(name: string, member: LinkedMember) {
  if (!member.asset.id || !isAssetCatalogLoaded()) return;
  skillCatalog ??= getAssetDataSource("onmyojiSkill", "zh") as Skill[];
  const available = skillCatalog.filter(
    ({ id, onmyojiId }) => (onmyojiId || id.split(":")[0]) === member.asset.id,
  );
  const exact = available.filter((skill) => keyOf(skill.name) === keyOf(name));
  const matches = exact.length
    ? exact
    : available.filter(
        (skill) => keyOf(shortSkillName(skill.name)) === keyOf(name),
      );
  if (matches.length === 1) return matches[0];
}

export function inlineSkills(member: LinkedMember): InlineSkill[] {
  if (member.skillAssets?.length) {
    return member.skillAssets.map(({ id, name: label, avatar }) => {
      const { name, level } = skillLabel(label);
      return { key: id, name, level, icon: assetIcon(avatar) };
    });
  }
  const labels = member.skillLabels ?? member.skills.split(/\r?\n|[+＋]/u);
  return labels.flatMap((label) => {
    const { name, level } = skillLabel(label);
    if (!name) return [];
    const asset = textSkill(name, member);
    return [
      {
        key: asset?.id ?? keyOf(name),
        name,
        level,
        icon: assetIcon(asset?.avatar),
      },
    ];
  });
}
