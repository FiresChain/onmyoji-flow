import { describe, expect, it } from "vitest";
import {
  DEFAULT_TEAM_TEMPLATE_ID,
  createBuiltinTeamTemplates,
  isBuiltinTeamTemplate,
} from "@/configs/teamTemplates";
import {
  createOriginalBundle,
  readTeamTemplateLibrary,
  TEAM_TEMPLATE_STORAGE_KEY,
} from "@/utils/teamTemplateStorage";
import {
  instantiateTeamTemplate,
  parseTemplateBundle,
} from "@/utils/teamTemplate";
import type { TeamTemplateData } from "@/types/teamTemplate";

function formation(count: number): TeamTemplateData {
  return {
    teamName: "重新试排",
    teamDescription: "编队备注",
    teamCode: "#TA#EXAMPLE",
    teamQr: "data:image/png;base64,EXAMPLE",
    members: Array.from({ length: count }, (_, slot) => ({
      occupied: true,
      main: {
        assetId: "member-" + slot,
        name: "名字" + slot,
        library: slot ? "shikigami" : "onmyoji",
        avatar: "/avatar-" + slot + ".png",
      },
      yuhun: [],
      skill: [],
    })),
  };
}

describe("原创阵容模板", () => {
  it("falls back to 月下神社 for a retired default without changing a saved custom design or an explicit opt-out", () => {
    const template = createOriginalBundle().templates[0];
    for (const [defaultId, expected] of [
      ["builtin-classic", "builtin-moon"],
      ["builtin-matrix", "builtin-moon"],
      ["", ""],
      [template.id, template.id],
      ["builtin-sakura", "builtin-sakura"],
    ]) {
      const value = JSON.stringify({
        version: 1,
        templates: [template],
        defaultId,
      });
      localStorage.setItem(TEAM_TEMPLATE_STORAGE_KEY, value);
      try {
        const library = readTeamTemplateLibrary();
        expect(library.defaultId).toBe(expected);
        expect(library.templates.map((t) => t.name)).toEqual([template.name]);
        expect(localStorage.getItem(TEAM_TEMPLATE_STORAGE_KEY)).toBe(value);
      } finally {
        localStorage.removeItem(TEAM_TEMPLATE_STORAGE_KEY);
      }
    }
  });

  it("exports an independent, design-only bundle with no flattened cards or sample codes", () => {
    const pack = createOriginalBundle();
    expect(pack.templates).toHaveLength(6);
    expect(new Set(pack.templates.map((t) => t.id)).size).toBe(
      pack.templates.length,
    );
    expect(JSON.stringify(pack)).not.toMatch(
      /#TA#|data:image\/png|矩阵博士|查查尔|妹酱/,
    );
    for (const template of parseTemplateBundle(
      JSON.parse(JSON.stringify(pack)),
    )) {
      expect(isBuiltinTeamTemplate(template.id)).toBe(false);
      const headers = template.graph.nodes.filter(
        (n) =>
          n.type === "imageNode" &&
          n.properties.templateBinding?.kind === "fixed",
      );
      expect(headers).toHaveLength(1);
      const { image, style } = headers[0].properties;
      expect(image?.effect).toBe(template.id.slice("flow-original-".length));
      expect(image?.url.startsWith("data:image/webp;base64,")).toBe(true);
      expect(style.height).toBeLessThan(450);
      expect(style.width).toBeLessThanOrEqual(1080);
      for (const { properties: p, type } of template.graph.nodes) {
        if (type === "vectorNode")
          expect(p.vector?.svgContent || "").not.toMatch(
            /<(?:text|image|script|foreignObject|use)\b|\bhref=/i,
          );
        if (type === "imageNode" && p !== headers[0].properties) {
          expect(p.templateBinding?.kind).toBe("teamQr");
          expect(p.image?.url).toBe("");
          expect(p.image?.effect).toBeUndefined();
        }
        expect(p.selectedAsset).toBeFalsy();
      }
    }
  });

  it.each([6, 7] as const)(
    "binds all %i slots, title and QR in both built-ins and saved copies",
    (count) => {
      const originals = createBuiltinTeamTemplates(count);
      expect(originals.map((t) => t.name)).toEqual([
        "月下神社",
        "花见春笺",
        "云岫墨卷",
        "朱阙华灯",
        "疾风速查",
        "星轨阵列",
      ]);
      expect(originals[0].id).toBe(DEFAULT_TEAM_TEMPLATE_ID);
      expect(originals.every((t) => isBuiltinTeamTemplate(t.id))).toBe(true);
      const saved = parseTemplateBundle(
        JSON.parse(JSON.stringify(createOriginalBundle())),
      );
      const input = formation(count);
      for (const t of [...originals, ...saved]) {
        const { graph } = instantiateTeamTemplate(t, input);
        const header = (nodes: typeof graph.nodes) =>
          nodes.find((n) => n.properties.image?.effect)?.properties.image;
        expect(header(graph.nodes)).toEqual(header(t.graph.nodes));
        const visible = graph.nodes.filter(
          (n) => n.properties.meta?.visible !== false,
        );
        const images = visible.filter(
          ({ properties: p }) =>
            p.templateBinding?.kind === "asset" &&
            p.templateBinding.role === "main",
        );
        expect(
          images.map((n) => n.properties.selectedAsset?.assetId).sort(),
          t.name,
        ).toEqual(input.members.map((m) => m.main?.assetId));
        expect(
          visible
            .filter((n) => n.properties.templateBinding?.kind === "teamQr")
            .map((n) => n.properties.image?.url),
          t.name,
        ).toEqual([input.teamQr]);
        expect(
          visible.some((n) => n.properties.text?.content === input.teamName),
          t.name,
        ).toBe(true);
        expect(JSON.stringify(t)).not.toContain(input.teamCode);
      }
    },
  );
});
