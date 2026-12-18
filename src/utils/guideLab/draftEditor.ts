import {
  getAssetDataSource,
  isAssetCatalogLoaded,
  type DisplayAssetRecord,
} from "@/configs/assetCatalog";
import { parseGuideDraft, type GuideDraft } from "./draft";
import { guidePortraitName } from "./guidePortraits";

export type GuideDraftItem = {
  kind: "matchup" | "build" | "onmyoji";
  index: number;
};
export type GuideMatchup = GuideDraft["matchups"][number];
export type GuideBuildChoice = import("../buildChoices").BuildChoice & {
  build: GuideBuild;
};
export type GuideBuild = GuideDraft["builds"][number];
export type GuideOnmyoji = GuideDraft["onmyoji"][number];
export type DraftOption = DisplayAssetRecord;

export const emptyPicks = () => Array.from({ length: 5 }, () => [] as string[]);
export const blankBase = (): GuideMatchup["base"][number] => ({
  picks: emptyPicks(),
  onmyoji: [],
});
export const blankMatchup = (): GuideMatchup => ({
  condition: "",
  base: [blankBase()],
  changes: [],
  operations: [],
});
export const blankBuild = (): GuideBuild => ({
  hero: "",
  sets: "",
  twoPiece: null,
  main246: [null, null, null],
  metric: null,
  requirements: [],
  notes: [],
});
export const blankOnmyoji = (): GuideOnmyoji => ({
  name: "",
  skills: [],
  when: "",
});

export function validateDraftEdit(draft: GuideDraft) {
  return parseGuideDraft(JSON.stringify(draft));
}

export function guideEditorAssets() {
  if (!isAssetCatalogLoaded())
    return { heroes: [], masters: [], suits: [], skills: [] };
  return {
    heroes: getAssetDataSource("shikigami", "zh").filter(({ name }) => name),
    masters: getAssetDataSource("onmyoji", "zh").filter(({ name }) => name),
    suits: getAssetDataSource("yuhun", "zh").filter(({ name }) => name),
    skills: getAssetDataSource("onmyojiSkill", "zh").filter(
      (
        asset,
      ): asset is Extract<DisplayAssetRecord, { library: "onmyojiSkill" }> =>
        asset.library === "onmyojiSkill" && Boolean(asset.name),
    ),
  };
}

const searchable = (value: string) =>
  value.toLowerCase().replace(/\s/g, "").trim();

export function guideEditorPortrait(name: string, options: DraftOption[]) {
  const key = searchable(guidePortraitName(name));
  const matches = options.filter((option) => searchable(option.name) === key);
  return matches.length === 1 ? matches[0].avatar : undefined;
}

export { selectGuideExcerpt } from "./sourceExcerpt";

type GuideLineup =
  | GuideMatchup["base"][number]
  | GuideMatchup["changes"][number];
export function setGuideBuildRefs(
  row: GuideLineup,
  slot: number,
  refs: (string | null)[],
) {
  if (refs.some(Boolean)) (row.buildRefs ??= {})[slot] = refs;
  else if (row.buildRefs) {
    delete row.buildRefs[slot];
    if (!Object.keys(row.buildRefs).length) delete row.buildRefs;
  }
}

// A changed or deleted build must never redirect a pick to another copy.
export function unlinkGuideBuild(draft: GuideDraft, id: string) {
  for (const matchup of draft.matchups) {
    for (const row of [...matchup.base, ...matchup.changes]) {
      for (const [slot, refs] of Object.entries(row.buildRefs ?? {})) {
        if (refs.includes(id))
          setGuideBuildRefs(
            row,
            Number(slot),
            refs.map((ref) => (ref === id ? null : ref)),
          );
      }
    }
  }
}
