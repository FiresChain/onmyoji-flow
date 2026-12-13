import illustration from "./art/palace.webp?inline";
import { card, field, kai, serif } from "./card";

const ivory = "#fff0c9";
const paleGold = "#f3cd88";
const antiqueGold = "#b8814d";
const ink = "#422526";
const cinnabar = "#ad482a";
const pearl = "#f4e3c1";

function cloud(
  x: number,
  y: number,
  scale: number,
  color: string,
  opacity = 1,
) {
  return `<g transform="translate(${x} ${y}) scale(${scale})" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" opacity="${opacity}">
    <path d="M2 19h74c11 0 15-14 4-17-6-2-12 1-13 6H52c-8 0-14 5-17 10"/>
    <path d="M20 25h107c16 0 14-14 5-14h-11c-7 0-11 2-13 7H91"/>
    <path d="M57 31h54m32-6h27M6 13h13"/>
  </g>`;
}

function star(x: number, y: number, size: number, color = paleGold) {
  return `<path d="M${x} ${y - size}l${size * 0.36} ${size * 0.64} ${size * 0.64} ${size * 0.36}-${size * 0.64} ${size * 0.36}-${size * 0.36} ${size * 0.64}-${size * 0.36}-${size * 0.64}-${size * 0.64}-${size * 0.36} ${size * 0.64}-${size * 0.36}z" fill="${color}"/>`;
}

function roofBorder(width: number, tone: string) {
  const repeats = Math.floor(width / 23);
  const waves = Array.from({ length: repeats }, (_, index) => {
    const x = 13 + index * 23;
    return `<path d="M${x - 9} 20q9-14 18 0m-14 0q5-8 10 0" />`;
  }).join("");
  return `<g fill="none" stroke="${tone}" stroke-width="1">${waves}<path d="M0 3H${width}M0 24H${width}"/></g>`;
}

function hanger(width: number) {
  const center = width / 2;
  return `<path d="M4 21 21 21 33 9h${width - 66}l12 12h17l-14 13H18Z" fill="#4b1726" stroke="#c88e55" stroke-width="1.35"/>
    <path d="M19 28h${width - 38}M${center - 25} 5h50" fill="none" stroke="#e2ad69" stroke-width="1.3" opacity=".75"/>
    ${star(center, 17, 5)}
    ${star(center - 15, 17, 2)}
    ${star(center + 15, 17, 2)}`;
}

function sectionRule(labelWidth: number, totalWidth: number) {
  return `<path d="M0 24 21 5h${labelWidth - 43}l22 19-22 19H21Z" fill="#6b2830" stroke="#ca9059" stroke-width="1.5"/>
    <path d="M8 24 24 11h${labelWidth - 48}l16 13-16 13H24Z" fill="none" stroke="#e9ba73" opacity=".56"/>
    <path d="M${labelWidth + 8} 24H${totalWidth - 9}m-${totalWidth - labelWidth - 17} 3h${totalWidth - labelWidth - 33}" stroke="#b78256" stroke-width="1" opacity=".72"/>
    ${star(totalWidth - 8, 24, 4, antiqueGold)}`;
}

export function createPalace(slotCount: 6 | 7) {
  const c = card("builtin-palace", "朱阙华灯", 1080, 1496, pearl);

  c.illustration("绯月灯市", [0, 0, 1080, 359], illustration, "palace");
  c.frame(
    c.box("外金框", [20, 19, 1040, 1458], "transparent", {
      stroke: "#9b603e",
      strokeWidth: 2,
    }),
  );
  c.frame(
    c.box("内金框", [28, 26, 1024, 1444], "transparent", {
      stroke: "#c39463",
      strokeWidth: 1,
    }),
  );
  c.frame(
    c.art(
      "漆框四角纹",
      [29, 27, 1022, 1442],
      `<g stroke="#ce9b60" stroke-width="1.2" fill="none">
      <path d="M0 67V30h11V11h27V0h65M7 62V36h11V18h27V7h55"/>
      <path d="M1022 67V30h-11V11h-27V0h-65m96 62V36h-11V18h-27V7h-55"/>
      <path d="M0 1375v37h11v19h27v11h65m-96-62v26h11v18h27v11h55"/>
      <path d="M1022 1375v37h-11v19h-27v11h-65m96-62v26h-11v18h-27v11h-55"/>
    </g>`,
      -2,
    ),
  );
  c.art(
    "题签金箔与如意云",
    [48, 28, 523, 305],
    `<path d="M27 75h238m-210 3h160M17 257h419m-386 5h346" stroke="#b5804f" stroke-width="1" opacity=".7" fill="none"/>
    ${star(22, 75, 5)}
    ${star(264, 75, 3)}
    ${star(436, 257, 5)}
    ${cloud(20, 16, 0.8, "#a86e45", 0.57)}
    ${cloud(390, 27, 0.61, "#b47f49", 0.56)}
    ${cloud(10, 274, 1, "#bf8450", 0.53)}
    ${cloud(368, 273, 0.79, "#d69b5d", 0.68)}`,
  );
  c.art("屋瓦金线", [29, 329, 1022, 26], roofBorder(1022, "#b77b4c"), -3);
  c.text("原码队名", [67, 110, 495, 166], "阵容名称", 59, ivory, {
    binding: { kind: "text", field: "teamName" },
    font: serif,
    weight: 800,
    line: 1.1,
  });

  c.art(
    "纸面细织",
    [30, 359, 1020, 775],
    `<path d="M17 0v775M1003 0v775M0 401h1020M0 772h1020" fill="none" stroke="#c2976a" opacity=".58"/>
    ${cloud(760, 11, 1.3, "#b98056", 0.34)}
    ${cloud(70, 702, 1.5, "#b98056", 0.28)}
    ${cloud(744, 595, 1.2, "#b98056", 0.29)}
    ${cloud(784, 654, 1.05, "#b98056", 0.25)}`,
    -9,
  );
  c.art("阵容签框", [55, 372, 970, 47], sectionRule(183, 970));
  c.text("阵容栏目", [60, 369, 173, 53], "阵容配装", 28, ivory, {
    font: serif,
    align: "center",
    weight: 750,
  });

  const gap = 9;
  const width = (972 - gap * (slotCount - 1)) / slotCount;
  for (let slot = 0; slot < slotCount; slot++) {
    const x = 54 + slot * (width + gap);
    const portraitSize = Math.min(width - 28, 96);
    const px = x + (width - portraitSize) / 2;
    const onmyoji = slot === 0;
    c.member(slot, [x, 422, width, 324], () => {
      c.box(
        "槛窗",
        [x + 3, 456, width - 6, 290],
        onmyoji
          ? "linear-gradient(165deg, #40212b, #652a2f)"
          : "linear-gradient(165deg, #5e242a, #8e3e34)",
        { stroke: antiqueGold, strokeWidth: 1.4, radius: 7 },
      );
      c.art("小檐金钿", [x, 425, width, 35], hanger(width), -1);
      c.box(
        "暖纸配装笺",
        [x + 6, 601, width - 12, 143],
        onmyoji
          ? "linear-gradient(170deg, #e8ca95, #f3dfb9)"
          : "linear-gradient(170deg, #f7eacb, #e8cca1)",
        { stroke: "#c89764", strokeWidth: 1, radius: 4 },
      );
      c.box(
        "头像金座",
        [px - 4, 457, portraitSize + 8, portraitSize + 8],
        "#4b242a",
        {
          stroke: "#e9b96e",
          strokeWidth: 1.6,
          radius: (portraitSize + 8) / 2,
        },
      );
      c.portrait(slot, [px, 461, portraitSize, portraitSize], {
        stroke: "#ad7746",
        strokeWidth: 1,
      });
      c.text("成员名称", [x + 3, 552, width - 6, 51], "成员名称", 27, ivory, {
        binding: field("name", slot),
        align: "center",
        font: serif,
        weight: 800,
      });

      if (onmyoji) {
        c.text(
          "阴阳师技能标签",
          [x + 6, 607, width - 12, 46],
          "技能",
          23,
          cinnabar,
          {
            align: "center",
            font: kai,
            weight: 750,
          },
        );
        c.text(
          "阴阳师技能",
          [x + 6, 643, width - 12, 83],
          "技能选择",
          23,
          ink,
          {
            binding: field("skills", slot),
            align: "center",
            weight: 670,
            line: 1.14,
          },
        );
      } else {
        const iconSize = 27;
        const iconGap = 5;
        const start = x + (width - 3 * iconSize - 2 * iconGap) / 2;
        for (let index = 0; index < 3; index++) {
          c.soul(
            slot,
            index,
            [start + index * (iconSize + iconGap), 605, iconSize, iconSize],
            {
              fill: "#f2d8ab",
              stroke: "#b67b4d",
              strokeWidth: 1,
              radius: 5,
            },
          );
        }
        c.text("御魂套装", [x + 4, 626, width - 8, 55], "御魂套装", 22, ink, {
          binding: field("sets", slot),
          align: "center",
          weight: 710,
          line: 1.08,
        });
        c.box("御魂与属性分界", [x + 16, 678, width - 32, 1], "#bd8b5b", {
          opacity: 0.68,
        });
        c.text("主属性", [x + 4, 676, width - 8, 70], "主属性", 24, cinnabar, {
          binding: field("mainStats", slot),
          align: "center",
          weight: 670,
          line: 1.1,
        });
      }
    });
  }

  c.box("配速纸笺", [54, 778, 972, 105], "#ffeed0", {
    stroke: "#c69a65",
    strokeWidth: 1.2,
    radius: 6,
  });
  c.art("配速签框", [55, 749, 970, 47], sectionRule(123, 970));
  c.text("配速栏目", [60, 746, 113, 53], "配速", 27, ivory, {
    font: serif,
    align: "center",
  });
  c.text("实际配速", [70, 797, 940, 81], "配速链", 28, ink, {
    binding: { ...field("speedChain"), emptyText: "原码未列配速" },
    line: 1.21,
  });

  c.box("面板纸笺", [54, 913, 972, 199], "#ffeed0", {
    stroke: "#c69a65",
    strokeWidth: 1.2,
    radius: 6,
  });
  c.art("面板签框", [55, 885, 970, 47], sectionRule(178, 970));
  c.text("面板栏目", [60, 882, 168, 53], "面板要点", 27, ivory, {
    font: serif,
    align: "center",
  });
  c.text("计算条件和加成", [70, 936, 940, 161], "全队面板要点", 25, ink, {
    binding: { ...field("summary"), emptyText: "原码未列面板条件" },
    vertical: "top",
    weight: 560,
    line: 1.23,
  });

  c.box(
    "阵容码漆座",
    [30, 1132, 1020, 336],
    "linear-gradient(122deg, #321521 3%, #591f2b 73%, #401822 100%)",
  );
  c.art(
    "底栏金框与浮云",
    [32, 1134, 1016, 332],
    `<path d="M16 24 37 6h944l18 18v281l-18 18H37l-21-18Z" fill="none" stroke="#b17b4f" stroke-width="1.3"/>
    <path d="M24 28 41 12h936l14 16v273l-14 15H41l-17-15Z" fill="none" stroke="#b17b4f" stroke-width=".8" opacity=".57"/>
    <path d="M660 31v267m7-253v239" fill="none" stroke="#bb8051" stroke-width="1" opacity=".66"/>
    ${star(660, 31, 4)}
    ${star(660, 298, 4)}
    ${cloud(455, 20, 1.05, "#c28d58", 0.49)}
    ${cloud(52, 276, 1.52, "#d29860", 0.53)}`,
  );
  c.art(
    "底栏金扇",
    [251, 1298, 414, 154],
    `<g opacity=".33" fill="none" stroke="#da9c61" stroke-width="1.2">
      <path d="M16 83Q92 3 204 6 322 5 397 84L207 148Z" fill="#874531" fill-opacity=".18"/>
      <path d="M27 87Q103 15 204 18q105-1 183 70M54 94q65-55 150-56 85 0 154 57"/>
      <path d="M207 148 62 46m145 102L113 20m94 128L169 9m38 139L226 7m-19 141L283 19m-76 129L344 43"/>
      <path d="M144 128q64-27 124 0" />
      <circle cx="207" cy="148" r="3" fill="#da9c61"/>
    </g>
    ${cloud(30, 79, 0.72, "#daa05f", 0.21)}
    ${cloud(254, 64, 0.63, "#daa05f", 0.2)}`,
  );
  c.text("说明栏目", [68, 1152, 475, 60], "原码说明", 34, paleGold, {
    font: serif,
    weight: 780,
  });
  c.text("原码说明", [68, 1215, 597, 198], "原码说明", 29, ivory, {
    binding: {
      kind: "text",
      field: "teamDescription",
      emptyText: "无附加说明",
    },
    vertical: "top",
    weight: 560,
    line: 1.27,
  });
  c.qr([713, 1151, 300, 300]);

  return c.finish({
    mode: "suggested",
    names: "short",
    suits: "both",
    details: "team",
    speed: "chain",
    rules: { highlight: "#a53623" },
  });
}
