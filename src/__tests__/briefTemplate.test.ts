import { describe, expect, it } from "vitest";
import { createLegacyTemplates } from "./fixtures/legacyTemplates";
import {
  instantiateTeamTemplate,
  validateTeamTemplate,
  captureTeamTemplate,
} from "@/utils/teamTemplate";
import { guideCapabilities } from "@/utils/guidePresentation";
import type { TeamTemplateData } from "@/types/teamTemplate";

const brief = () =>
  createLegacyTemplates().find((t) => t.id === "builtin-brief")!;
const sample = (): TeamTemplateData => ({
  teamCode: "#TA#example",
  teamName: "阵容 <测试>",
  teamQr: "data:image/png;base64,TEST",
  teamDescription: "保留作者原文",
  members: ["晴明", "须佐之男", "山兔", "山兔", "食灵", "卑弥呼"].map(
    (name, slot) => ({
      occupied: true,
      main: {
        name,
        library: slot ? "shikigami" : "onmyoji",
        assetId: String(slot),
      },
      skill: [],
      yuhun:
        slot === 1
          ? ["海月火玉", "荒骷髅"].map((name, index) => ({
              name,
              library: "yuhun",
              assetId: String(index),
              avatar: "local.png",
            }))
          : [],
      fields: !slot
        ? { skills: "星" }
        : slot === 1
          ? {
              sets: "海月火玉\n荒骷髅",
              metric: "伤害输出 ≥21800",
              bonus: "计算加成　暴击伤害 +120%",
              highestStat: "攻击最高",
              ranges: "暴击 100–220%",
              mainStats: "攻攻暴",
              speed: "速度 160–226",
            }
          : { speed: "速度 115–128", metric: "生命" },
    }),
  ),
});
describe("阵容速览", () => {
  it("changes only the requested projections and keeps the real original QR", () => {
    const template = brief(),
      data = sample(),
      before = JSON.stringify({ template, data });
    const run = (suits: "text" | "icons" | "both") => {
      const { graph } = instantiateTeamTemplate(template, data, "suggested", {
        suits,
        details: "team",
        speed: "chain",
      });
      const shown = graph.nodes.filter(
        (n) => n.properties.meta?.visible !== false,
      );
      const text = shown.map((n) => n.properties.text?.content).join("");
      expect(shown.some((n) => n.properties.image?.url === data.teamQr)).toBe(
        true,
      );
      expect(text).toContain("须佐");
      expect(text).toContain("山兔①");
      expect(text).toContain("≥2.18w");
      expect(text).toContain("计算加成　暴伤 +120%");
      expect(text.match(/满暴/g)).toHaveLength(1);
      expect(text).not.toContain("速度 115");
      expect(text).toContain("建议");
      expect(text.includes("海荒")).toBe(suits !== "icons");
      expect(
        shown.filter((n) => n.properties.assetLibrary === "yuhun"),
      ).toHaveLength(suits === "text" ? 0 : 2);
    };
    run("text");
    run("icons");
    run("both");
    expect(JSON.stringify({ template, data })).toBe(before);
  });
  it("never drops a written choice when an icon is missing or unbound", () => {
    const data = sample(),
      design = brief();
    data.members[1].yuhun[1].avatar = "";
    const out = instantiateTeamTemplate(design, data, "original", {
      suits: "icons",
    });
    expect(
      out.graph.nodes.some(
        (n) => n.properties.text?.content === "海月火玉\n荒骷髅",
      ),
    ).toBe(true);
    const summary = design.graph.nodes.find(
      (n) =>
        n.properties.templateBinding?.kind === "guide" &&
        n.properties.templateBinding.field === "summary",
    )!;
    summary.properties.templateBinding = { kind: "hidden" };
    expect(guideCapabilities(design.graph).details).toBe(false);
    const { graph } = instantiateTeamTemplate(design, data, "exact", {
      details: "team",
    });
    expect(
      graph.nodes.some((n) => n.properties.text?.content === "暴击 100–220%"),
    ).toBe(true);
  });
  it("retains group alignment for six and seven slots and removes unusable header rows", () => {
    const d = sample();
    d.members.forEach((m) => {
      delete m.fields!.speed;
    });
    d.members.push({ ...d.members[5], yuhunDisabled: true });
    const tpl = brief();
    const { graph } = instantiateTeamTemplate(tpl, d, "exact", {
      details: "team",
    });
    const rows = graph.nodes.filter(
      (n) => n.properties.templateBinding?.kind === "member",
    );
    expect(rows).toHaveLength(7);
    expect(new Set(rows.map((n) => n.y)).size).toBe(7);
    const get = (name: string) =>
      graph.nodes.find((n) => n.properties.meta?.name === name)!;
    expect(get("配速底色").properties.meta?.visible).toBe(false);
    expect(get("全队要点内容").properties.text?.content).toContain("配装关闭");
    expect(get("全队要点内容").y).toBeGreaterThan(
      Math.max(...rows.map((n) => n.y!)),
    );
    expect(get("阵容原码").y).toBeGreaterThan(get("全队要点内容").y!);
    const captured = captureTeamTemplate("来自成图", graph, [], "captured");
    expect(JSON.stringify(captured)).not.toContain(d.teamQr);
    const round = instantiateTeamTemplate(captured, sample(), "suggested");
    expect(
      round.graph.nodes.filter(
        (n) =>
          n.properties.templateBinding?.kind === "member" &&
          n.properties.meta?.visible !== false,
      ),
    ).toHaveLength(6);
    expect(
      round.graph.nodes.some(
        (n) =>
          n.properties.meta?.name === "配速底色" && n.properties.meta.visible,
      ),
    ).toBe(true);
  });
  it("uses the original speed source after promoting a highest stat, and keeps bonuses beside their member", () => {
    const tpl = brief(),
      data = sample();
    data.members[1].fields!.highestStat = "速度最高";
    const { graph } = instantiateTeamTemplate(tpl, data, "suggested", {
      details: "focus",
      focus: ["crit", "highestStat"],
    });
    const summary = graph.nodes.find(
      (n) => n.properties.meta?.name === "全队要点内容",
    )!;
    const first = graph.nodes.find(
      (n) => n.properties.templateBinding?.kind === "member",
    )!;
    expect(summary.y).toBeLessThan(first.y!);
    expect(summary.properties.text?.content).toMatch(/满暴.*速度最高/);
    const visible = graph.nodes.filter(
      (n) => n.properties.meta?.visible !== false,
    );
    const text = visible.map((n) => n.properties.text?.content).join(" ");
    expect(text).toContain("115≤速<须佐");
    expect(text).toContain("计算加成　暴伤 +120%");
    expect(text).toContain("输出 ≥2.18w");
    expect(text.match(/满暴/g)).toHaveLength(1);
    expect(text.match(/速度最高/g)).toHaveLength(1);
    expect(data.members[1].fields?.highestStat).toBe("速度最高");
    expect(tpl.presentation?.details).toBe("member");
  });
  it("keeps focus and repeated names consistent on a saved copy, even when no name preference was set", () => {
    const tpl = brief();
    tpl.presentation = { details: "focus", focus: ["highestStat"] };
    const data = sample();
    data.members[2].fields!.highestStat = "生命最高";
    const { graph } = instantiateTeamTemplate(tpl, data);
    const text = graph.nodes
      .filter((n) => n.properties.meta?.visible !== false)
      .map((n) => n.properties.text?.content)
      .join(" ");
    expect(text.match(/山兔①/g)?.length).toBeGreaterThanOrEqual(2);
    expect(text).toContain("山兔②");
    const shown = instantiateTeamTemplate(tpl, data, "exact", { focus: [] })
      .graph.nodes;
    expect(
      shown.find((n) => n.properties.meta?.name === "全队要点标题")!.properties
        .meta?.visible,
    ).toBe(false);
    expect(
      shown.find((n) => n.properties.text?.content === "生命最高")?.properties
        .meta?.visible,
    ).toBe(true);
    const missing = tpl.graph.nodes.find(
      (n) => n.properties.meta?.name === "全队要点内容",
    )!;
    missing.properties.templateBinding = { kind: "hidden" };
    expect(guideCapabilities(tpl.graph).focus).toBe(false);
    expect(
      instantiateTeamTemplate(tpl, data).graph.nodes.some(
        (n) =>
          n.properties.text?.content === "生命最高" &&
          n.properties.meta?.visible,
      ),
    ).toBe(true);
  });
  it.each([["ranges", "ranges"], ["typo"], "crit", null])(
    "rejects a malformed focus order: %s",
    (...args) => {
      const focus = args.length > 1 ? args : args[0];
      expect(() =>
        validateTeamTemplate({
          ...brief(),
          presentation: { details: "focus", focus },
        }),
      ).toThrow("重点");
    },
  );
  it("rejects invalid options instead of silently hiding the constraints", () => {
    expect(() =>
      validateTeamTemplate({ ...brief(), presentation: { suits: "never" } }),
    ).toThrow("展示设置");
  });
});
