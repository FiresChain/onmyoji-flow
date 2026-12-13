import { afterEach, expect, it, vi } from "vitest";
import { loadAssetCatalog } from "@/configs/assetCatalog";
import { validateRootDocumentV1 } from "@/ts/schema";
import { convertTeamCodeToRootDocument } from "@/utils/teamCodeService";
import { projectTeamCodeFormation } from "@/utils/teamCodeProjection";
import { adaptTeamCodeDocument } from "@/utils/teamTemplateImport";

afterEach(() => vi.unstubAllGlobals());

it("uses decoded IDs and the R2 catalog to render repeated shikigami", async () => {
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
      ],
      hunling: [],
    },
  };
  const empty = (index: number) => ({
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
      teamDescription: "两个招福达摩\r\n这是第二行\u0016",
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
        empty(1),
        empty(2),
        empty(3),
        ...[4, 5].map((index) => ({
          index,
          kind: "shikigami",
          occupied: true,
          id: 410,
          skills: [],
          yuhunSetGroups: [],
          twoPieceEffectIds: [],
        })),
      ],
    },
  };
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => catalog })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ ok: true, data: decoded }),
      }),
  );

  await loadAssetCatalog("https://assets.example/assets/catalog.json");
  const root = await convertTeamCodeToRootDocument("#TA#CODE", {
    serviceUrl: "https://api.example/decode",
    formationValidation: true,
  });
  expect(validateRootDocumentV1(root).valid).toBe(true);
  const nodes = (root.fileList as any[])[0].graphRawData.nodes;
  expect(nodes[1].properties.text.content).toBe("两个招福达摩\n这是第二行");
  const shikigami = nodes.filter(
    (node: any) => node.properties.assetLibrary === "shikigami",
  );
  expect(
    shikigami.map((node: any) => node.properties.selectedAsset.name),
  ).toEqual(["招福达摩", "招福达摩"]);
  expect(
    shikigami.map((node: any) => node.properties.selectedAsset.avatar),
  ).toEqual([
    "/assets/Shikigami/material/410.png",
    "/assets/Shikigami/material/410.png",
  ]);
  expect(
    nodes.filter((node: any) => node.type === "dynamic-group"),
  ).toHaveLength(4);
  expect(
    nodes.find((node: any) => node.properties.assetLibrary === "onmyojiSkill")
      .properties.selectedAsset.name,
  ).toBe("言灵·星 Lv5");
});

it("accepts complete seven-slot API data for template and original canvas paths", () => {
  const members = Array.from({ length: 7 }, (_, index) => ({
    index,
    kind: index === 0 ? ("onmyoji" as const) : ("shikigami" as const),
    occupied: true,
    id: index === 0 ? 10 : 410,
    skills: index === 0 ? [{ id: 8, level: 5 }] : [],
    yuhunSetGroups: index === 0 ? [] : [[48]],
    twoPieceEffectIds: [],
  }));
  const decoded = {
    slotCount: 7,
    teamName: "七槽阵容",
    formation: { version: 1, teamDescription: "说明", members },
  };
  const adapted = adaptTeamCodeDocument(decoded, "#TA#SEVEN");
  expect(adapted.data.members).toHaveLength(7);
  expect(adapted.data.members[6].main?.assetId).toBe("shikigami:410");

  const root = projectTeamCodeFormation(decoded, { formationValidation: true });
  expect(validateRootDocumentV1(root).valid).toBe(true);
  const nodes = (root.fileList as any[])[0].graphRawData.nodes;
  const main = nodes.filter(
    (node: any) =>
      node.type === "assetSelector" &&
      ["onmyoji", "shikigami"].includes(node.properties.assetLibrary || ""),
  );
  const groups = nodes.filter(
    (node: any) =>
      node.type === "dynamic-group" &&
      node.properties.groupMeta?.groupKind === "shikigami",
  );
  expect(main).toHaveLength(7);
  expect(groups).toHaveLength(7);
  for (let index = 1; index < groups.length; index++) {
    const left = groups[index - 1];
    const right = groups[index];
    expect(left.x! + left.properties.style.width / 2).toBeLessThan(
      right.x! - right.properties.style.width / 2,
    );
  }
  const description = nodes.find(
    (node: any) =>
      node.type === "textNode" && node.properties.text.content === "说明",
  )!;
  expect(
    description.y! - description.properties.style.height / 2,
  ).toBeGreaterThan(
    Math.max(
      ...groups.map(
        (group: any) => group.y! + group.properties.style.height / 2,
      ),
    ),
  );
});

it("rejects incomplete seven-slot formation data", () => {
  const incomplete = {
    slotCount: 7,
    teamName: "不完整",
    formation: {
      version: 1,
      teamDescription: "",
      members: Array.from({ length: 6 }, (_, index) => ({
        index,
        kind: index === 0 ? "onmyoji" : "shikigami",
        occupied: false,
        id: null,
      })),
    },
  };
  expect(() => adaptTeamCodeDocument(incomplete, "#TA#BAD")).toThrow(
    "完整的六槽位或七槽位数据",
  );
  expect(() => projectTeamCodeFormation(incomplete)).toThrow(
    "完整的六槽位或七槽位数据",
  );
});

it("adapts a complete seven-slot legacy projection and rejects a missing member", () => {
  const members = Array.from({ length: 7 }, (_, index) => ({
    index,
    kind: index === 0 ? ("onmyoji" as const) : ("shikigami" as const),
    occupied: true,
    id: index === 0 ? 10 : 410,
    skills: [],
    yuhunSetGroups: [],
    twoPieceEffectIds: [],
  }));
  const root = projectTeamCodeFormation({
    slotCount: 7,
    teamName: "旧版七槽",
    formation: { version: 1, teamDescription: "", members },
  });
  const legacy = {
    ...root,
    slotCount: 7,
    entities: members.map(({ index, kind }) => ({
      index,
      kind,
      occupied: true,
    })),
  };
  expect(adaptTeamCodeDocument(legacy, "#TA#OLD").data.members).toHaveLength(7);
  const incomplete = structuredClone(legacy);
  (incomplete.fileList as any[])[0].graphRawData.nodes = (
    incomplete.fileList as any[]
  )[0].graphRawData.nodes.filter(
    (node: any) =>
      node.properties.assetLibrary !== "shikigami" || node.x !== 1880,
  );
  expect(() => adaptTeamCodeDocument(incomplete, "#TA#OLD")).toThrow(
    "画布缺少成员",
  );
});
