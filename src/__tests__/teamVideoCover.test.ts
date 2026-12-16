import { describe, expect, it } from "vitest";
import type { TeamTemplateData } from "@/types/teamTemplate";
import { validateTemplateGraph } from "@/utils/teamTemplate";
import { createTeamVideoCover } from "@/utils/teamVideoCover";

const formation = (slots: number): TeamTemplateData => ({
  teamName: "雨女竞速",
  teamDescription: "阵容说明",
  teamCode: "#TA#EXAMPLE",
  teamQr: "data:image/png;base64,EXAMPLE",
  members: Array.from({ length: slots }, (_, slot) => ({
    occupied: true,
    main: {
      assetId: `member-${slot}`,
      name: slot ? `式神${slot}` : "晴明",
      library: slot ? "shikigami" : "onmyoji",
      avatar: `/avatar-${slot}.webp`,
    },
    yuhun: [],
    skill: [],
  })),
});

describe("视频封面", () => {
  it.each([6, 7])("keeps %i bound portraits on one 16:9 canvas", (slots) => {
    const data = formation(slots);
    data.members[slots - 1].main!.name = "龙吟铃鹿御前";
    const cover = createTeamVideoCover(data, { theme: "builtin-moon" });
    expect(() =>
      validateTemplateGraph(cover, {
        requiredMainSlots: data.members.map((_, index) => index),
      }),
    ).not.toThrow();
    const paper = cover.nodes[0];
    expect(paper.id).toMatch(/^videoCover_/);
    expect(paper).toMatchObject({ x: 640, y: 360, width: 1280, height: 720 });
    for (const node of cover.nodes) {
      const { width, height } = node.properties.style;
      expect(node).toMatchObject({
        width,
        height,
        properties: { width, height },
      });
    }
    const portraits = cover.nodes.filter(
      (node) => node.type === "assetSelector",
    );
    expect(portraits).toHaveLength(slots);
    expect(new Set(portraits.map((node) => node.y)).size).toBe(1);
    portraits.forEach((node, slot) => {
      expect(node.properties.selectedAsset).toEqual(data.members[slot].main);
      expect(node.properties.templateBinding).toEqual({
        kind: "asset",
        slot,
        role: "main",
        index: 0,
      });
      const label = cover.nodes.find(
        (item) => item.id === node.properties.assetName?.labelNodeId,
      );
      expect(label?.properties.text?.content).toBe(
        data.members[slot].main?.name,
      );
      expect((label?.y ?? 0) + (label?.height ?? 0) / 2).toBeLessThan(640);
    });
    expect(
      cover.nodes.filter((node) => node.type === "imageNode"),
    ).toHaveLength(1);
    expect(JSON.stringify(cover)).not.toContain(data.teamCode);
  });

  it("falls back to the team name and fits long editable plain-text titles", () => {
    const data = formation(6);
    const options = { theme: "builtin-sakura", title: " \u0016 " };
    const boundTitle = (value: string) =>
      createTeamVideoCover(data, {
        ...options,
        title: value,
      }).nodes.find((node) => node.properties.templateBinding?.kind === "text");
    const fallback = boundTitle(options.title);
    expect(fallback?.properties.templateBinding).toEqual({
      kind: "text",
      field: "teamName",
    });
    expect(fallback?.properties.text).toEqual({
      content: data.teamName,
      rich: false,
    });
    const long = boundTitle(`<起>\u202e${"超长编队标题阵容记录".repeat(7)}`);
    const content = long?.properties.text?.content || "";
    expect(content).toMatch(/^<起>.+\n.+…$/);
    expect(content).not.toContain("\u202e");
    expect(long?.properties.text?.rich).toBe(false);
    expect(long?.properties.style.textStyle?.fontSize).toBeGreaterThanOrEqual(
      76,
    );
    expect(long?.properties.style.textStyle?.fontSize).toBeLessThan(
      fallback?.properties.style.textStyle?.fontSize ?? 0,
    );
  });
});
