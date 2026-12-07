import { afterEach, expect, it, vi } from "vitest";
import { loadAssetCatalog } from "@/configs/assetCatalog";
import { createBuiltinTeamTemplates } from "@/configs/teamTemplates";
import { fetchTeamCodeImportSource } from "@/utils/teamCodeService";
import { adaptTeamCodeDocument } from "@/utils/teamTemplateImport";
import { instantiateTeamTemplate } from "@/utils/teamTemplate";

afterEach(() => vi.unstubAllGlobals());

it("builds two 410 shikigami from decoded IDs and the R2 catalog", async () => {
  const catalog = {
    schemaVersion: 1,
    catalogVersion: "1.0.3",
    generatedAt: "2026-09-23T00:00:00Z",
    libraries: {
      shikigami: [
        {
          id: "410",
          names: { zh: "招福达摩" },
          avatar: "/assets/Shikigami/material/410.png",
          rarity: "素材",
        },
      ],
      onmyoji: [
        {
          id: "10",
          names: { zh: "晴明" },
          avatar: "/assets/Onmyoji/hero_10_10.png",
        },
      ],
      onmyojiSkill: [
        {
          id: "10:1008",
          onmyojiId: "10",
          skillId: "1008",
          names: { zh: "言灵·星" },
          avatar: "/assets/OnmyojiSkill/1008.png",
        },
      ],
      yuhun: [
        {
          id: "300000",
          names: { zh: "散件" },
          avatar: "/assets/Yuhun/300000.png",
        },
        {
          id: "300048",
          names: { zh: "海月火玉" },
          avatar: "/assets/Yuhun/300048.png",
        },
      ],
      hunling: [],
    },
  };
  const blank = (index: number) => ({
    index,
    kind: "shikigami",
    occupied: false,
    id: null,
    skills: [],
    yuhunSetGroups: [],
    twoPieceEffectIds: [],
  });
  const decoded = {
    slotCount: 6,
    teamName: "达摩阵容",
    formation: {
      version: 1,
      teamDescription: "双招福达摩",
      members: [
        {
          index: 0,
          kind: "onmyoji",
          occupied: true,
          id: 10,
          skills: [{ id: 8, level: 5 }],
          yuhunSetGroups: [],
          twoPieceEffectIds: [],
        },
        ...[1, 2].map((index) => ({
          index,
          kind: "shikigami",
          occupied: true,
          id: 410,
          skills: [],
          yuhunSetGroups: [[48]],
          twoPieceEffectIds: [],
        })),
        blank(3),
        blank(4),
        blank(5),
      ],
    },
  };
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce({ ok: true, json: async () => catalog })
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({ ok: true, data: decoded }),
    });
  vi.stubGlobal("fetch", fetchMock);

  await loadAssetCatalog("https://assets.example/assets/catalog.json");
  const response = await fetchTeamCodeImportSource("#TA#CODE", {
    serviceUrl: "https://api.example/decode",
  });
  expect(response).toEqual(decoded);
  const adapted = adaptTeamCodeDocument(response, "#TA#CODE");
  const { graph } = instantiateTeamTemplate(
    createBuiltinTeamTemplates()[0],
    adapted.data,
  );
  const shikigami = graph.nodes.filter(
    (node) =>
      node.type === "assetSelector" &&
      node.properties.assetLibrary === "shikigami" &&
      node.properties.meta?.visible !== false,
  );

  expect(shikigami).toHaveLength(2);
  expect(shikigami.map((node) => node.properties.selectedAsset?.name)).toEqual([
    "招福达摩",
    "招福达摩",
  ]);
  expect(
    shikigami.map((node) => node.properties.selectedAsset?.avatar),
  ).toEqual([
    "/assets/Shikigami/material/410.png",
    "/assets/Shikigami/material/410.png",
  ]);
  expect(adapted.data.members[0].skill[0].name).toBe("言灵·星 Lv5");
  expect(adapted.data.members[1].yuhun[0].name).toBe("海月火玉");
});
