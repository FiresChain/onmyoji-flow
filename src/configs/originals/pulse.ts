import illustration from "./art/pulse.webp?inline";
import { card, field } from "./card";

const white = "#f5f4ff";
const mint = "#71fbe2";
const muted = "#c5c4ed";
const lavender = "#c9acff";
const bg = "#0c0c22";

// Folded planes of a fox mask. All facets share a single axis through
// the forehead, muzzle and chin. The second side catches violet light.
function mask() {
  function half(lit: boolean) {
    const colors = lit
      ? [
          "#8ec5ff",
          "#effffb",
          "#ceeaff",
          "#738aec",
          "#5058b7",
          "#27295c",
          "#61ffe2",
        ]
      : [
          "#9174ce",
          "#f4e8ff",
          "#c2a7f8",
          "#8970d8",
          "#543ea3",
          "#33226b",
          "#c58cff",
        ];
    return [
      ["M0 51L47 58L114 0L98 91L86 128L40 169L0 212Z", 0],
      ["M114 0L94 94L74 69Z", 1],
      ["M114 0L52 53L74 69Z", 2],
      ["M104 19L68 57L79 69Z", 4],
      ["M100 27L74 57L80 58Z", 6],
      ["M0 51L47 58L64 92L0 76Z", 1],
      ["M0 76L64 92L0 148Z", 2],
      ["M48 58L88 74L95 101L64 92Z", 3],
      ["M0 147L57 96L38 143L0 190Z", 1],
      ["M93 84L78 104L27 121L32 134L58 129L87 111Z", 5],
      ["M76 109L48 124L35 125L42 119Z", 6],
      ["M91 106L83 132L29 165L49 135Z", 2],
      ["M78 134L47 165L0 212L24 165Z", 3],
      ["M65 138L33 152L39 145Z", 4],
      ["M0 156L28 169L0 196Z", 2],
      ["M0 174L15 179L0 193Z", 5],
      ["M0 193L15 190L0 212Z", 4],
      ["M12 86L24 105L39 97L22 115Z", 3],
    ]
      .map(([d, i]) => `<path fill="${colors[Number(i)]}" d="${d}"/>`)
      .join("");
  }
  return `<g transform="translate(114 0)"><g transform="scale(-1 1)">${half(true)}</g>${half(false)}
    <path fill="#211e58" d="M0 23L21 66L0 110L-21 66Z"/>
    <path fill="#62ffe9" d="M0 33L13 66L0 90L-13 66Z"/>
    <path fill="#fff" d="M0 33L13 66H0Z"/>
    <path stroke="#171544" stroke-width="3" d="M-12 194L0 198L12 194" fill="none"/></g>`;
}

function plate() {
  return `<path d="M1 1H458L490 33V185H23L1 162Z" fill="#1d1c43" stroke="#5a518a" stroke-width="1.6"/>
  <path d="M1 1H128L110 184H23L1 162Z" fill="#292858"/>
  <path d="M462 10L480 28M470 10L484 24" fill="none" stroke="#ad8bf9" stroke-width="2"/>
  <path d="M8 7H59M7 8V32" stroke="#7dfce6" stroke-width="3"/>
  <path d="M164 111H466" stroke="#524974"/>`;
}
export function createPulse(_slotCount: 6 | 7) {
  const c = card("builtin-pulse", "星轨阵列", 1080, 1670, bg);
  c.illustration("星宿与狐面", [0, 0, 1080, 330], illustration, "pulse");
  c.box(
    "星云暗角",
    [0, 0, 740, 330],
    "linear-gradient(90deg,rgba(11,11,36,.28) 40%,rgba(11,11,36,.64) 72%,rgba(11,11,36,0))",
    { z: -20 },
  );
  c.text("阵容标题", [32, 28, 626, 187], "阵容名称", 66, white, {
    weight: 920,
    line: 1.13,
    binding: { kind: "text", field: "teamName" },
  });
  c.member(0, [39, 225, 613, 91], () => {
    c.portrait(0, [41, 231, 78, 78], {
      radius: 12,
      fill: "#d5dafa",
      stroke: mint,
      strokeWidth: 2,
    });
    c.text("阴阳师名", [126, 229, 204, 82], "阴阳师", 32, white, {
      binding: field("name", 0),
      weight: 740,
    });
    c.text("技能设定", [333, 228, 317, 86], "技能", 25, lavender, {
      binding: field("skills", 0),
      line: 1.13,
    });
  });
  c.art(
    "行动条",
    [40, 342, 1000, 112],
    `<path d="M1 1H979L999 21V111H22L1 90Z" stroke="#388697" stroke-width="2" fill="#0f2e42"/><path d="M1 1H152L128 111H22L1 90Z" fill="#204958"/><path d="M139 110L163 2" stroke="${mint}" stroke-width="3"/>`,
  );
  c.text("配速小题", [46, 357, 124, 81], "配速", 32, mint, {
    align: "center",
    weight: 850,
  });
  c.text("行动顺序", [214, 348, 801, 100], "配速条件", 30, white, {
    binding: field("speedChain"),
    line: 1.14,
    weight: 740,
  });
  // The sixth slot covers the constellation in a full party. Five-member
  // formations retain this illustration, with no invented substitute.
  c.art(
    "阵心星印",
    [565, 893, 450, 159],
    `<g opacity=".38" stroke="#8079cb" fill="none">
 <path d="M0 79H115L151 43H301L337 79H450M0 89H106L146 129H304L345 89H450"/>
 <path d="M225 4L355 79L225 154L95 79Z"/><circle cx="225" cy="79" r="71"/>
 <circle cx="225" cy="79" r="63" stroke-dasharray="26 10"/>
 <path d="M122 79L75 79M333 79L393 79" stroke-width="6"/>
 </g><g opacity=".51" transform="translate(171 29) scale(.47)">${mask()}</g>`,
    -12,
  );
  for (let i = 1; i <= 6; i++) {
    const x = i % 2 ? 40 : 548,
      y = 480 + Math.floor((i - 1) / 2) * 202;
    c.member(i, [x, y, 492, 186], () => {
      c.art("晶体护框", [x, y, 492, 186], plate());
      c.portrait(i, [x + 18, y + 20, 113, 113], {
        fill: "#d7daf7",
        radius: 18,
        stroke: "#949ae4",
        strokeWidth: 2,
      });
      c.text("角色名称", [x + 147, y + 7, 313, 62], "式神 " + i, 36, white, {
        weight: 850,
        binding: field("name", i),
      });
      c.text("御魂搭配", [x + 147, y + 59, 317, 54], "套装", 24, muted, {
        binding: field("sets", i),
        line: 1.04,
      });
      for (let j = 0; j < 3; j++)
        c.soul(i, j, [x + 20 + 38 * j, y + 139, 34, 34], {
          fill: "#d7daf7",
          stroke: "#d0b8ff",
          strokeWidth: 1.5,
        });
      c.text("主属性", [x + 147, y + 113, 332, 73], "二四六", 29, mint, {
        weight: 740,
        binding: field("mainStats", i),
        line: 1.09,
      });
    });
  }
  c.box("面板条件底色", [40, 1093, 1000, 189], "#191836", {
    stroke: "#41416b",
    strokeWidth: 1,
  });
  c.box("面板条件荧光标", [40, 1093, 7, 189], lavender);
  c.text("面板条件", [68, 1094, 949, 186], "全队面板", 28, white, {
    binding: field("summary"),
    line: 1.16,
  });
  c.text("备注标题", [35, 1315, 260, 65], "作战说明", 33, lavender, {
    weight: 830,
  });
  c.art(
    "识别讯号",
    [247, 1339, 425, 20],
    '<path d="M0 10H378M390 2L380 18M405 2L395 18M420 2L410 18" stroke="#8774c7" stroke-width="2"/>',
  );
  c.text("原码说明", [35, 1386, 637, 194], "阵容备注", 25, muted, {
    binding: {
      kind: "text",
      field: "teamDescription",
      emptyText:
        "保存原图，打开式神录左上角的阵容助手，选择「阵容码」即可识别导入。",
    },
    line: 1.24,
    vertical: "top",
    weight: 540,
  });
  c.text(
    "导入入口",
    [34, 1589, 634, 58],
    "阵容助手    /    识别阵容码    →",
    25,
    mint,
    { weight: 740 },
  );
  c.box("原码辉光", [702, 1303, 338, 338], "#544781", {
    stroke: lavender,
    strokeWidth: 2,
    radius: 6,
  });
  c.qr([714, 1315, 314, 314]);
  return c.finish({
    mode: "suggested",
    names: "short",
    suits: "both",
    details: "team",
    speed: "chain",
    rules: { highlight: mint },
  });
}
