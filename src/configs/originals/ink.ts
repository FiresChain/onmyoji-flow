import illustration from "./art/ink.webp?inline";
import { card, field, kai, serif } from "./card";

const paper = "#F3ECDA";
const ink = "#232E2A";
const pine = "#32413B";
const fadedInk = "#5D6153";
const cinnabar = "#8A372D";

const splashedBorder = `
  <path fill="#35473E" d="M14 10c94-6 173-3 239-3 236 1 333 3 469 0 112-2 177 3 245 2l19 4-10 2 20 4-15 4 10 3-18 3 10 5-17 2 11 4-10 5 8 5-26 1 11 4c-134-1-246 2-394 0-194-3-352 1-527 0l-16-2 12-3-18-4 14-4-10-3 12-5-17-5 9-2-10-4 14-3-22-3 15-4Z"/>
  <g fill="none" stroke="#38483C" stroke-width="1.2" opacity=".58">
    <path d="M16 5q211-4 298-2m43 0 167 2m155-1 123-1m46 2h101M6 61l85-2m8 1 247-1m69 1 282 0m28 1 98-1m21 0 112-1"/>
  </g>
`;

const seal = `
  <path fill="#8A372D" d="m3 2 32 1 2 33-33 1L2 22Z"/>
  <path fill="none" stroke="#F3EBD9" stroke-width="1.15" d="m7 7 23-1 2 24-24 2Z"/>
  <path fill="none" stroke="#F3EBD9" stroke-width="1.9" d="m10 24 7-9 4 4 3-9 4 13m-16 4 10-3 7 2"/>
  <circle cx="13" cy="12" r="1.7" fill="#F3EBD9"/>
`;

const sprig = `
  <g fill="none" stroke="#777E63" stroke-linecap="round" opacity=".61">
    <path stroke-width="2" d="M12 103Q45 85 65 33L74 7"/>
    <path stroke-width="1.2" d="M25 96Q54 61 29 31M40 83Q69 64 93 37M59 48Q53 32 42 21M65 37 83 22M34 89Q58 91 89 71"/>
    <path stroke-width="1.3" d="m44 31-13-7m16 12-8-12m13 15-4-12m-12 19-14-11m15 15-6-15m8 21-16-12m57 4 13-3m-19 11 13-2m-18 8 16-3m-18-3 9-12m-15 19 7-14m-6 32 12-10m-7 10 14-1m-13-58 11-1m-16 5 11-1m-3-16 7-4"/>
  </g>
`;

function paperFibers() {
  return `<g fill="none" stroke-linecap="round" stroke-width=".8">
    ${["#8F7956", "#FFFCED", "#667768"]
      .map((color, layer) => {
        const d = Array.from({ length: 178 }, (_, index) => {
          const seed = 1 + index + 179 * layer;
          const x = 24 + ((seed * 9377 + seed * seed * 17) % 1029);
          const y = 18 + ((seed * 4967 + seed * seed * 13) % 1568);
          const dx = 1 + ((seed * 11) % 7);
          const dy = ((seed * 13) % 5) - 2;
          return `M${x} ${y}q${dx} ${dy} ${dx * 2} ${dy}`;
        }).join("");
        return `<path stroke="${color}" opacity="${layer === 1 ? ".48" : ".15"}" d="${d}"/>`;
      })
      .join("")}
  </g>`;
}

export function createInk(slotCount: 6 | 7) {
  const c = card("builtin-ink", "云岫墨卷", 1080, 1610, paper);
  c.box(
    "纸色水渍",
    [0, 0, 1080, 1610],
    "linear-gradient(132deg, #E6DBC1 0%, #F7F0DE 35%, #F5EFDF 68%, #E4D7BD 100%)",
    { z: -29 },
  );
  c.art("纸面纤维", [0, 0, 1080, 1610], paperFibers(), -25);
  c.illustration("云山松鹤", [0, 0, 1080, 439], illustration, "ink", -23);
  c.box(
    "题字留白",
    [0, 0, 755, 436],
    "linear-gradient(90deg,rgba(248,239,215,0) 25%,rgba(248,239,215,.6) 72%,rgba(248,239,215,0) 100%)",
    { z: -22 },
  );
  c.frame(
    c.box("外卷边", [19, 19, 1042, 1572], "transparent", {
      stroke: "#8D846C",
      strokeWidth: 1.5,
      z: -19,
    }),
  );
  c.frame(
    c.box("内卷边", [27, 27, 1026, 1556], "transparent", {
      stroke: "#C1B397",
      strokeWidth: 1,
      z: -18,
    }),
  );
  c.art("朱砂山印", [462, 277, 39, 39], seal);
  c.text("阵容原名", [63, 84, 633, 196], "阵容名称", 72, ink, {
    binding: { kind: "text", field: "teamName" },
    font: kai,
    weight: 720,
    line: 1.03,
  });
  c.art(
    "题款墨迹",
    [72, 279, 389, 34],
    `
    <path fill="#596347" opacity=".71" d="M0 11c23-6 79-6 121-6S206 2 241 3l-7 2 55 1-27 3 16 2-46 1 25 2-47 1-114 7-47 4 32-6-66 4 26-5-27 1 24-5L4 16l21-4Z"/>
    <path fill="#8B916E" opacity=".44" d="M9 16c38-6 114-4 163-8s90-6 138-2l-7 2c-56-3-95-1-132 1L78 20l-41 6 8-3-19 2 6-3-18 2Z"/>
    <g fill="none" stroke="#596347" stroke-linecap="round">
      <path d="M3 28q31-9 73-9m12-1q55-8 109-8m8 2 70-3m6-3 52-1m-21 3 34 1m-68 6 53-1m13 0 27 1m-165 5 25-3m-120 7 53-3m1-17 34-3m-88 7 19-3m195 14 13-1m8-8 17 1" opacity=".52" stroke-width="1.05"/>
      <path d="M11 31q64-6 102-6m-63 5 14-1m47-19 30-1m76-3 25-2m-17 16 45-5m-7 4 13-1m48 2 17-3m11-4 12-1m8 1 6 1" opacity=".42" stroke-width=".7"/>
    </g>
    <path fill="#596347" opacity=".37" d="M1 22l4-1 3 1-6 2Zm17 6 8-2-4 3Zm169-7 5-1 2 1-6 1Zm135-18 8-1-3 2Zm61 11 5 1-4 1Z"/>
  `,
  );

  c.art("队伍序幕墨条", [42, 431, 996, 63], splashedBorder);
  c.text("阴阳师列标题", [62, 436, 139, 52], "阴阳师", 27, "#F6EFDD", {
    font: serif,
    align: "center",
  });
  c.text("式神列标题", [223, 436, 218, 52], "式神阵容", 27, "#F6EFDD", {
    font: serif,
  });
  c.art(
    "墨条上的残金",
    [201, 452, 805, 28],
    `
    <path d="M5 0v21m245-10 326-2m-182 4 359-2m-22-5 59 4m-8-7 19 5-23 6" stroke="#C4B68E" opacity=".56" fill="none" stroke-width="1.3"/>
  `,
    -4,
  );

  const onmyoji: [number, number, number, number] = [61, 501, 140, 305];
  c.member(0, onmyoji, () => {
    c.box("阴阳师墨笺", onmyoji, "#E2DDCA", {
      stroke: "#C3B79B",
      strokeWidth: 1,
      z: -12,
    });
    c.box("阴阳师头像晕边", [74, 520, 114, 114], "#EEE7D4", {
      stroke: "#7A836A",
      strokeWidth: 1.5,
      radius: 57,
    });
    c.portrait(0, [80, 526, 102, 102], {
      fill: "#D6D7C1",
      stroke: "#454D39",
      strokeWidth: 1.5,
    });
    c.text("阴阳师名", [61, 639, 140, 61], "阴阳师", 34, ink, {
      align: "center",
      font: serif,
      binding: field("name", 0),
    });
    c.text("阴阳师技能", [61, 703, 140, 98], "技能名称", 24, fadedInk, {
      align: "center",
      vertical: "top",
      line: 1.18,
      binding: field("skills", 0),
    });
  });

  c.box("主属性纸槽", [61, 817, 958, 97], "#E2E2CF", { z: -13 });
  c.box("主属性分界", [61, 817, 958, 1], "#B8B79D", { z: -11 });
  c.box("面板分界", [61, 914, 958, 1], "#C8BDA2", { z: -11 });
  c.text("主属性行名", [66, 839, 130, 48], "主属性", 25, pine, {
    font: serif,
    align: "center",
  });
  c.text("计算行名", [66, 925, 130, 49], "面 板", 25, pine, {
    font: serif,
    align: "center",
  });
  c.art(
    "阴阳师分隔",
    [207, 505, 11, 547],
    `
    <path d="M6 0Q9 110 6 246T6 547" stroke="#B8AB8D" stroke-width="1.15" fill="none"/>
    <path d="M3 16v147m0 338v19" stroke="#CCC0A2" stroke-width=".6" fill="none"/>
  `,
  );

  const count = slotCount - 1;
  const pitch = 804 / count;
  for (let slot = 1; slot <= count; slot++) {
    const x = 217 + (slot - 1) * pitch;
    const center = x + pitch / 2;
    const width = pitch - 4;
    const diameter = count === 6 ? 96 : 108;
    const top = 576 - diameter / 2;
    c.member(slot, [x, 501, pitch, 563], () => {
      c.box("式神列尾笔", [x + pitch - 1.5, 508, 1.2, 548], "#C9BEA3", {
        opacity: 0.66,
      });
      c.box(
        "式神头像纸晕",
        [center - diameter / 2 - 5, top - 5, diameter + 10, diameter + 10],
        "#F4EDD9",
        {
          stroke: "#7A836A",
          strokeWidth: 1.25,
          radius: diameter / 2 + 5,
        },
      );
      c.portrait(slot, [center - diameter / 2, top, diameter, diameter], {
        fill: "#D6D7C1",
        stroke: "#454D39",
        strokeWidth: 1.5,
      });
      c.text("式神名", [x + 2, 639, width, 66], "式神名称", 34, ink, {
        font: serif,
        align: "center",
        binding: field("name", slot),
        line: 1.08,
      });
      c.soul(slot, 0, [center - 33, 713, 30, 30], {
        fill: "#E2D9C3",
        stroke: "#B9AD8E",
        strokeWidth: 1,
      });
      c.soul(slot, 1, [center + 3, 713, 30, 30], {
        fill: "#E2D9C3",
        stroke: "#B9AD8E",
        strokeWidth: 1,
      });
      c.soul(slot, 2, [center + 36, 713, 30, 30], {
        fill: "#E2D9C3",
        stroke: "#B9AD8E",
        strokeWidth: 1,
      });
      c.text("御魂套装", [x + 2, 751, width, 65], "御魂套装", 25, "#584631", {
        align: "center",
        binding: field("sets", slot),
        line: 1.11,
      });
      c.text("御魂主属性", [x + 2, 818, width, 94], "主属性", 27, pine, {
        align: "center",
        binding: field("mainStats", slot),
        line: 1.13,
      });
      c.text("计算指标", [x + 2, 915, width, 68], "计算指标", 26, ink, {
        align: "center",
        binding: field("metric", slot),
        line: 1.11,
      });
      c.text("额外加成", [x + 2, 981, width, 83], "额外加成", 24, cinnabar, {
        align: "center",
        binding: field("bonus", slot),
        line: 1.11,
      });
    });
  }

  c.art(
    "下卷淡墨水纹",
    [29, 1281, 1022, 300],
    `
    <path fill="#8C9C80" opacity=".15" d="M596 214c43-25 73-18 116-38 105-49 160-87 310-102v226H116c163-23 310-22 480-86Z"/>
    <path fill="#F5EEDD" opacity=".73" d="M568 230c99-39 177-25 241-60s109-31 213-44v27c-92 0-133 15-196 42s-184 20-258 35Z"/>
    <path fill="#A7AE92" opacity=".24" d="M0 234c118-31 251 25 388 17 106-5 180-32 299-62 103-26 198-40 335-44v155H0Z"/>
    <path fill="#8F9983" opacity=".16" d="M0 264c135-9 238-22 340-17 143 7 258-34 394-31 91 2 186-29 288-55v139H0Z"/>
    <path fill="#DFD4B8" opacity=".49" d="M0 272c149-29 245 12 385 4 228-13 304-50 488-39l149-16v79H0Z"/>
    <g stroke="#7D886E" fill="none" stroke-linecap="round" opacity=".39">
      <path d="M388 280c43-1 69-8 108-10m-84 8 39-1m90-12 54-8m-47 14 17-1m89-15 39-4m-13 4 56-5m-31 10 37-5m150 11 74-16M88 278l33-4m2 1 28-2m-9 11 55-2m116-4 27 2M606 216l36-7m-16 2 43-9m-98 27 24-6m19 0 29-4m27-7 18-2"/>
    </g>
  `,
    -16,
  );
  c.box("配速浅墨笺", [62, 1079, 957, 118], "#DFE2D1", {
    stroke: "#B6BEA5",
    strokeWidth: 1,
    z: -11,
  });
  c.box("配速笺首", [62, 1079, 128, 118], "#384A40", { z: -10 });
  c.text("配速笺标题", [69, 1098, 114, 77], "配 速", 31, "#F4EDD9", {
    font: serif,
    align: "center",
  });
  c.text("配速链", [202, 1083, 804, 108], "配速建议", 30, ink, {
    binding: { ...field("speedChain"), emptyText: "此阵容码未提供配速信息" },
    line: 1.22,
  });

  c.box("下卷分隔", [696, 1233, 1.5, 318], "#B9AF92", { z: -11 });
  c.box("重点细朱线", [67, 1224, 3, 32], cinnabar);
  c.text("要点标题", [82, 1213, 535, 54], "阵容要点", 30, ink, {
    font: serif,
    weight: 800,
  });
  c.text("全队重点", [82, 1268, 590, 136], "阵容要点", 27, ink, {
    binding: { ...field("summary"), emptyText: "此阵容码未提供额外面板约束" },
    vertical: "top",
    line: 1.23,
  });
  c.box("备注细朱线", [67, 1421, 3, 30], cinnabar);
  c.text("备注标题", [82, 1408, 530, 54], "备注", 30, ink, {
    font: serif,
    weight: 800,
  });
  c.text("阵容原备注", [82, 1464, 575, 110], "阵容备注", 25, fadedInk, {
    binding: { kind: "text", field: "teamDescription", emptyText: "无备注" },
    vertical: "top",
    line: 1.21,
  });
  c.art("下卷小松", [622, 1469, 96, 110], sprig, -6);
  c.box("导入白纸净边", [712, 1225, 314, 314], "#FBF8EF", {
    stroke: "#B7A98B",
    strokeWidth: 1.5,
    z: -9,
  });
  c.qr([725, 1238, 288, 288]);
  c.text("扫码说明", [714, 1539, 310, 44], "游戏内扫码导入阵容", 22, pine, {
    font: serif,
    align: "center",
  });

  return c.finish({
    mode: "suggested",
    names: "short",
    suits: "both",
    details: "focus",
    focus: ["highestStat", "ranges", "crit"],
    speed: "chain",
    rules: { highlight: cinnabar },
  });
}
