import illustration from "./art/moon.webp?inline";
import { card, field, serif } from "./card";

const gold = "#f3d395";
const white = "#fff7e6";
const pale = "#bfdeeb";
const ink = "#0c1d35";

export function createMoon(_slotCount: 6 | 7) {
  // Each row paints its own background, including the optional final row.
  // The base paper finishes above it, so shorter teams have no empty footer.
  const c = card("builtin-moon", "月下神社", 1080, 962, ink);
  c.illustration("月下鸟居与灯影", [0, 0, 1080, 345], illustration, "moon");
  c.box(
    "月夜衬色",
    [0, 0, 735, 345],
    "linear-gradient(90deg,rgba(6,21,41,.28) 0%,rgba(5,22,39,.61) 69%,rgba(6,21,41,0) 100%)",
    { z: -18 },
  );
  c.frame(
    c.art(
      "上弦金线",
      [20, 17, 1040, 312],
      '<path fill="none" stroke="#eace98" stroke-opacity=".58" stroke-width="1.4" d="M0 311V17L17 0H1023L1040 17V311H0M8 65V20L20 8H80M960 8H1020L1032 20V65"/><path d="M9 11L17 3L25 11L17 19Z M1031 11L1023 3L1015 11L1023 19Z" fill="#ffda94"/>',
    ),
  );
  c.text("阵容名称", [46, 42, 632, 172], "阵容名称", 66, white, {
    font: serif,
    line: 1.07,
    weight: 850,
    binding: { kind: "text", field: "teamName" },
  });
  c.member(0, [48, 217, 586, 98], () => {
    c.portrait(0, [56, 221, 84, 84], { stroke: gold, strokeWidth: 2 });
    c.text("阴阳师名", [151, 227, 185, 70], "阴阳师", 32, white, {
      binding: field("name", 0),
      weight: 750,
    });
    c.text("阴阳师技能", [334, 219, 294, 89], "技能", 24, pale, {
      binding: field("skills", 0),
      line: 1.16,
    });
  });
  c.box("海蓝配速栏", [48, 367, 625, 111], "#163450", {
    radius: 10,
    stroke: "#35526d",
    strokeWidth: 1,
  });
  c.text("配速链", [61, 370, 600, 104], "配速", 30, white, {
    line: 1.16,
    binding: field("speedChain", undefined, "配速　"),
  });
  c.text("面板题签", [51, 490, 220, 52], "面板要点", 27, gold, {
    font: serif,
    weight: 800,
  });
  c.art(
    "星轨题线",
    [198, 502, 463, 30],
    '<path d="M6 14h450" stroke="#426580"/><path d="M0 14l8-4 8 4-8 4ZM447 14l8-4 8 4-8 4Z" fill="#d9ae72"/>',
  );
  c.text("全队要点", [51, 536, 625, 199], "面板要点", 28, pale, {
    binding: field("summary"),
    line: 1.18,
    vertical: "top",
  });
  c.box("二维码托座", [697, 364, 334, 366], "#102943", {
    stroke: gold,
    strokeWidth: 1.5,
    radius: 10,
  });
  c.qr([713, 380, 302, 302]);
  c.text("导入方法", [700, 683, 328, 46], "阵容助手 · 扫码导入", 22, gold, {
    weight: 700,
    align: "center",
  });
  c.art(
    "注释分隔",
    [50, 746, 980, 15],
    '<path d="M0 7h464m52 0H980" stroke="#55758b"/><path d="M478 7l12-6 12 6-12 6Z" fill="#dfbb81"/>',
  );
  c.text("阵容说明", [51, 757, 976, 136], "阵容说明", 25, "#d4e6ef", {
    line: 1.28,
    weight: 520,
    binding: {
      kind: "text",
      field: "teamDescription",
      emptyText: "保存原图，在式神录中打开阵容助手，选择「阵容码」识别本图。",
    },
  });
  c.box("列头", [0, 899, 1080, 63], "#214361");
  for (const [x, w, label] of [
    [49, 307, "式神"],
    [377, 328, "御魂搭配"],
    [733, 305, "二四六号位"],
  ] as const)
    c.text(label + "列名", [x, 904, w, 53], label, 25, gold, {
      align: "center",
    });
  for (let slot = 1; slot <= 6; slot++) {
    const y = 962 + (slot - 1) * 118;
    c.member(slot, [0, y, 1080, 118], () => {
      c.box("成员夜色", [0, y, 1080, 118], slot % 2 ? "#102842" : "#0d223b", {
        z: -21,
      });
      c.box("金缕", [33, y, 2, 118], "#77694f");
      c.box("双线", [1045, y, 2, 118], "#77694f");
      c.box("海面细线", [51, y + 116, 978, 1], "#38536c");
      c.portrait(slot, [65, y + 13, 92, 92], { stroke: gold, strokeWidth: 2 });
      c.text("式神名", [166, y + 24, 193, 70], "式神 " + slot, 33, white, {
        binding: field("name", slot),
        weight: 780,
      });
      for (let j = 0; j < 3; j++)
        c.soul(slot, j, [375 + 48 * j, y + 37, 44, 44], {
          stroke: "#c3b383",
          strokeWidth: 1,
        });
      c.text("御魂套装", [520, y + 6, 199, 105], "御魂", 28, pale, {
        binding: field("sets", slot),
        line: 1.12,
      });
      c.text("主属性", [714, y + 11, 323, 95], "主属性", 29, "#ffe1a9", {
        binding: field("mainStats", slot),
        align: "center",
        line: 1.15,
      });
    });
  }
  return c.finish({
    mode: "suggested",
    names: "short",
    suits: "both",
    details: "team",
    speed: "chain",
    rules: { highlight: "#ffca79" },
  });
}
