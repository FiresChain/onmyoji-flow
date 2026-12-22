import { describe, expect, it } from "vitest";
import { guideProjectionTemplate } from "./fixtures/guideBindings";
import type { TeamTemplateData } from "@/types/teamTemplate";
import {
  captureTeamTemplate,
  instantiateTeamTemplate,
  validateTeamTemplate,
} from "@/utils/teamTemplate";

const template = (slots = 6) => guideProjectionTemplate(slots, "qiling");

function renderedText(html: string) {
  const template = document.createElement("template");
  template.innerHTML = html;
  for (const br of template.content.querySelectorAll("br"))
    br.replaceWith("\n");
  return template.content.textContent ?? "";
}

const formation = (): TeamTemplateData => ({
  teamName: "青行灯竞速 10s",
  teamDescription: "第一行\r\n第二行 <img src=x>\u0016",
  teamCode: "#TA#first",
  teamQr: "data:image/png;base64,first",
  members: ["晴明", "天照", "伊邪那美", "龙吟铃鹿御前", "食灵", "寻香行"].map(
    (name, slot) => ({
      occupied: true,
      main: {
        assetId: String(slot + 100),
        library: slot ? "shikigami" : "onmyoji",
        name,
      },
      yuhun: [],
      skill: [],
      fields: slot
        ? {
            sets: "片叶之苇\n荒骷髅",
            mainStats: "攻攻暴/爆伤",
            metric: `伤害输出 ≥${23000 + slot}`,
            speed: `速度 ${150 + slot}–200`,
            highestStat: slot === 3 ? "攻击最高" : undefined,
            ranges: `暴击 80–100%\n攻击 ${3000 + slot}–9000`,
          }
        : { skills: "言灵·星\n符咒·灭" },
    }),
  ),
});

describe("per-member guide bindings", () => {
  it("renders seven bound members and the last member's speed", () => {
    const source = template(7);
    const data = formation();
    data.members.push({
      occupied: true,
      main: {
        assetId: "106",
        library: "shikigami",
        name: "第六式神",
      },
      yuhun: [],
      skill: [],
      fields: {
        sets: "招财猫",
        mainStats: "攻攻暴",
        metric: "伤害输出 ≥25000",
        speed: "速度 190–220",
        ranges: "暴击 80–100%",
      },
    });
    const { graph } = instantiateTeamTemplate(source, data);
    const portraits = graph.nodes.filter(
      (node) => node.properties.templateBinding?.kind === "asset",
    );
    expect(portraits).toHaveLength(7);
    expect(portraits[6].properties.selectedAsset?.name).toBe("第六式神");
    expect(
      graph.nodes.map((node) => node.properties.text?.content).join(""),
    ).toContain("190–220");
  });
  it("renders the title, description, source slot order and complete per-member constraints", () => {
    const data = formation();
    const source = template();
    expect(() => validateTeamTemplate(source)).not.toThrow();
    const { graph } = instantiateTeamTemplate(source, data);
    const portraits = graph.nodes.filter(
      (node) => node.properties.templateBinding?.kind === "asset",
    );
    expect(
      portraits.map((node) => node.properties.selectedAsset?.name),
    ).toEqual(data.members.map((member) => member.main?.name));
    const html = graph.nodes
      .filter((node) => node.properties.meta?.visible !== false)
      .map((node) => node.properties.text?.content)
      .join("");
    const visibleText = renderedText(html);
    expect(visibleText).toContain("青行灯竞速");
    expect(visibleText).toContain("10s");
    expect(visibleText).toContain("第一行\n第二行 <img src=x>");
    expect(html).not.toContain("<img");
    expect(visibleText).toContain("言灵·星\n符咒·灭");
    expect(visibleText).toContain("片叶之苇\n荒骷髅");
    expect(visibleText).toContain("2位 攻");
    expect(visibleText).toContain("4位 攻");
    expect(visibleText).toContain("6位 暴/爆伤");
    expect(visibleText).toContain("攻击最高");
    expect(visibleText.match(/暴击/g)).toHaveLength(5);
    for (let slot = 1; slot < 6; slot++) {
      expect(visibleText).toContain(`≥${23000 + slot}`);
      expect(visibleText).toContain(`${150 + slot}–200`);
      expect(visibleText).toContain(`${3000 + slot}–9000`);
    }
    const qr = graph.nodes.find(
      (node) => node.properties.templateBinding?.kind === "teamQr",
    );
    expect(qr?.properties.image?.url).toBe(data.teamQr);
  });

  it("keeps the bindings upon capture and discards source-only values", () => {
    const data = formation();
    const rendered = instantiateTeamTemplate(template(), data).graph;
    const saved = captureTeamTemplate("测试阵容", rendered);
    expect(JSON.stringify(saved)).not.toContain(data.teamQr);
    expect(JSON.stringify(saved)).not.toContain(data.teamCode);
    const next = formation();
    next.teamName = "全新阵容";
    next.teamDescription = "";
    next.teamQr = undefined;
    next.members[1].yuhunDisabled = true;
    next.members[2].occupied = false;
    next.members[3].fields = undefined;
    const { graph } = instantiateTeamTemplate(saved, next);
    const visible = graph.nodes.filter(
      (node) => node.properties.meta?.visible !== false,
    );
    const visibleText = visible
      .map((node) => node.properties.text?.content)
      .join("");
    expect(visibleText).toContain("全新阵容");
    expect(visibleText).toContain("无御魂");
    expect(visibleText).toContain("≥23004");
    expect(visibleText).not.toMatch(
      /第一行|阵容码|青行灯竞速|伊邪那美|2300[123]|30[0][123]–9000|攻击最高/,
    );
    expect(
      visible.some(
        (node) => node.properties.templateBinding?.kind === "teamQr",
      ),
    ).toBe(false);
  });

  it("keeps line breaks in long descriptions", () => {
    const data = formation();
    const lines = [
      "请先打开阵容助手，按导入结果核对阴阳师和首位式神。",
      "不要替换备注中指定的御魂。",
      "两组速度都需要以实际数值为准。",
      "面板指标请查看各式神头像下的对应区域。",
      "第五行仍然保留换行。",
      "最后一行。",
    ];
    data.teamDescription = lines.join("\n");
    const { graph } = instantiateTeamTemplate(template(), data);
    const note = graph.nodes.find((node) => {
      const binding = node.properties.templateBinding;
      return (
        binding?.kind === "guide" &&
        binding.field === "note" &&
        !binding.decoration
      );
    });
    expect(renderedText(note?.properties.text?.content ?? "")).toContain(
      lines.join("\n"),
    );
  });

  it("shows the full stat choices by position when the build has no sets", () => {
    const data = formation();
    data.teamName = "探查|8s·示例";
    const second = data.members[2].fields!;
    second.sets = undefined;
    second.mainStats = "速（生/防/命/抗）生/防";
    data.members[3].fields!.mainStats = "（生/防）（生/防/命/抗）爆伤";
    const { graph } = instantiateTeamTemplate(template(), data);
    const visible = graph.nodes.filter(
      (node) => node.properties.meta?.visible !== false,
    );
    const text = renderedText(
      visible.map((node) => node.properties.text?.content).join(""),
    );
    expect(text).toContain("8s·示例");
    expect(text).toContain("主属性见下");
    expect(text).toContain("2位 速");
    expect(text).toContain("2位 生/防");
    expect(text).toContain("4位 生/防/命/抗");
    expect(text).toContain("6位 生/防");
    expect(text).toContain("6位 爆伤");
    expect(text).not.toContain("（生/防/命/抗）");
  });
});
