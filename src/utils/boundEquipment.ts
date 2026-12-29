import {
  getAssetDataSource,
  type DisplayAssetRecord,
} from "@/configs/assetCatalog";
import type { GraphNode } from "@/ts/schema";
import type { DojoProject } from "@/types/dojo";
import type { GameLineupView, GameTarget } from "@/types/gameWorkspace";
import {
  getGameEquipment,
  updateCodeEquipment,
  updateSharedBuild,
} from "./gameEquipment";
import {
  createTeamEntryDraft,
  entryTarget,
  setTeamEntrySuits,
  teamEntrySuitGroups,
} from "./teamEntryEdit";
import { soulAsset } from "./guideInlineAssets";
import { effectAsset, twoPieceAssets } from "./yuhunEffects";

type Choice = Extract<DisplayAssetRecord, { library: "yuhun" }>;
type Change = (selection: Choice) => DojoProject;
export type BoundSuitPicker = {
  items: Choice[];
  change: Change;
};

// Resolve the slot from the generated layer. A local image in an old drawing
// can differ from the source. Never infer its owner from the visible name.
export function boundSuitPicker(
  project: DojoProject,
  target: GameTarget,
  view: GameLineupView,
  generated: GraphNode,
): BoundSuitPicker | undefined {
  const original = generated.properties.selectedAsset;
  if (
    original?.library !== "yuhun" ||
    !target.slot ||
    (target.field !== "gear" && target.field !== "build")
  )
    return;
  const setup = getGameEquipment(project, target, view);
  if (!setup) return;
  const id = String(original.id ?? original.assetId?.replace(/^yuhun:/, ""));
  const effect = twoPieceAssets.some((item) => item.id === id);
  const choices: Choice[] = effect
    ? [...twoPieceAssets]
    : getAssetDataSource("yuhun", "zh").filter(
        (item): item is Choice =>
          item.library === "yuhun" && Number(item.id) > 300000,
      );
  function picker(
    count: 2 | 4,
    change: Change,
    exclude: string[] = [],
  ): BoundSuitPicker {
    // Apply the same rule as the full formation editor: boss sets are two-piece only.
    const items = choices.filter(
      (item) =>
        (count === 2 || item.type !== "PVE") &&
        (item.id === id || !exclude.includes(item.id)),
    );
    return {
      items,
      change(item) {
        const selected = items.find(
          (option) => option.id === item.id && item.library === "yuhun",
        );
        if (!selected) throw Error("请选择有效的御魂素材。");
        return selected.id === id ? project : change(selected);
      },
    };
  }
  const source = setup.source;
  if (source?.kind === "text") {
    // Preserve alternatives and priority separators in the original wording.
    const terms: {
      key: "sets" | "twoPiece";
      parts: string[];
      offset: number;
      id: string;
    }[] = [];
    for (const key of ["sets", "twoPiece"] as const) {
      const parts = (source.build[key] ?? "").split(/([/／+＋、>＞\n]|或)/u);
      for (let offset = 0; offset < parts.length; offset += 2) {
        const asset = soulAsset(parts[offset], key === "twoPiece");
        if (asset) terms.push({ key, parts, offset, id: String(asset.id) });
      }
    }
    const role = /_twoPiece_icon_/.test(generated.id)
      ? "twoPiece"
      : /_sets_icon_/.test(generated.id)
        ? "sets"
        : undefined;
    const matches = terms.filter(
      (term) => term.id === id && (!role || term.key === role),
    );
    if (matches.length !== 1) return;
    const { key, parts, offset } = matches[0];
    return picker(
      key === "twoPiece" ? 2 : 4,
      (item) => {
        const next = parts.slice();
        next[offset] = parts[offset].replace(
          /^(\s*).*?(\s*(?:两件套|二件套|2\s*件套?)?\s*)$/u,
          (_, left, right) => left + item.name + right,
        );
        return updateSharedBuild(project, source.id, {
          ...source.build,
          [key]: next.join(""),
        });
      },
      terms.map((t) => t.id),
    );
  }
  const owner =
    source?.kind === "code"
      ? source
      : setup.ownBuild && setup.code
        ? { entry: setup.code.entry, slot: setup.scope.slot }
        : undefined;
  if (!owner) return;
  const { entry, slot } = owner;
  const originalDraft = createTeamEntryDraft(entry);
  if (!entryTarget(originalDraft.source, slot)) return;
  const groups = teamEntrySuitGroups(originalDraft.source, slot);
  const effects =
    originalDraft.source.formation.members[slot].twoPieceEffectIds ?? [];
  const suitNames = new Map(
    getAssetDataSource("yuhun", "zh").map((s) => [Number(s.id), s.name]),
  );
  function commit(next: typeof groups, pair: number[]) {
    const draft = createTeamEntryDraft(entry);
    setTeamEntrySuits(draft.source, slot, next, pair, suitNames);
    return updateCodeEquipment(project, entry, slot, draft);
  }
  if (effect) {
    const ids = effects.map((n) => effectAsset(n)?.id);
    const index = ids.indexOf(id);
    if (index < 0 || index !== ids.lastIndexOf(id)) return;
    return picker(
      2,
      (item) => {
        const next = effects.slice();
        next[index] = Number(
          item.id.slice("team-code-two-piece-effect-".length),
        );
        return commit(groups, next);
      },
      ids.filter(Boolean) as string[],
    );
  }
  if (id === "300000" && !groups.length)
    return picker(4, (item) =>
      commit([{ count: 4, ids: [Number(item.id)] }], effects),
    );
  const matches = groups.flatMap((g, group) =>
    g.ids.flatMap((suit, index) =>
      String(suit) === id ? [{ group, index }] : [],
    ),
  );
  if (matches.length !== 1) return;
  const { group, index } = matches[0];
  return picker(
    groups[group].count,
    (item) => {
      const next = groups.map((g) => ({ ...g, ids: g.ids.slice() }));
      next[group].ids[index] = Number(item.id);
      return commit(next, effects);
    },
    groups.flatMap((g) => g.ids.map(String)),
  );
}
