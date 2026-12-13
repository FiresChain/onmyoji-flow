import illustration from "./art/sakura.webp?inline";
import { card, field, kai, serif } from "./card";

const paper = "#fff9f1";
const ink = "#482639";
const berry = "#762a51";
const blossomInk = "#904063";

const petalPath =
  "M0 3C-10-5-26-19-24-34C-23-44-12-51-4-46L1-40L6-47C16-48 25-39 24-28C23-14 9-2 0 3Z";
const petalColors = [
  ["#f5bccb", "#ef9eb4", "#ffe1df", "#ffd1d9", "#ed9bb4"],
  ["#ffe9da", "#ffd6d5", "#fff2e2", "#ffe4d8", "#ffd3d2"],
  ["#ed94b4", "#dd719e", "#ffc3cc", "#f39db7", "#df79a2"],
] as const;

function blossom(
  x: number,
  y: number,
  size: number,
  angle: number,
  tint: 0 | 1 | 2,
) {
  const petals = petalColors[tint]
    .map(
      (fill, index) =>
        `<path transform="rotate(${index * 72})" d="${petalPath}" fill="${fill}" stroke="#cb7494" stroke-opacity=".38" stroke-width="1.1"/>`,
    )
    .join("");
  return `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${size / 48})">${petals}
    <path d="M0 3L-13-17M0 1L-4-23M0 0L11-17M0 1L19-5M0 1L17 10M0 0L6 19M0 0L-9 17M0 0L-16 9M0 0L-21-5" fill="none" stroke="#a34a75" stroke-width="1.1" stroke-linecap="round" opacity=".62"/>
    <path d="M-13-17h.1M-4-23h.1M11-17h.1M19-5h.1M17 10h.1M6 19h.1M-9 17h.1M-16 9h.1M-21-5h.1" fill="none" stroke="#af5674" stroke-width="3.8" stroke-linecap="round" opacity=".82"/>
    <circle r="4.2" fill="#c66b7f"/><circle cx="-1" cy="-1" r="1.7" fill="#ffe8b1"/>
  </g>`;
}

function loosePetal(
  x: number,
  y: number,
  size: number,
  angle: number,
  fill = "#efb2bd",
) {
  return `<path transform="translate(${x} ${y}) rotate(${angle}) scale(${size / 16})" d="M0 9C-7 5-11-2-10-8C-10-13-4-15-1-12L1-9L4-13C8-13 13-9 11-3C9 2 5 6 0 9Z" fill="${fill}"/>`;
}

function paperFibres() {
  return Array.from({ length: 128 }, (_, i) => {
    const x = 30 + ((i * 1247) % 1018);
    const y = 30 + ((i * 1033) % 1527);
    const length = 2 + ((i * 41) % 12);
    const endY = (i % 7) - 3;
    return `<path d="M${x} ${y}q${length / 2} -2 ${length} ${endY}" fill="none" stroke="${i % 3 ? "#bd887d" : "#c18d51"}" stroke-width=".85" opacity=".22"/>`;
  }).join("");
}

export function createSakura(slotCount: 6 | 7) {
  const c = card("builtin-sakura", "花见春笺", 1080, 1580, paper);
  c.box(
    "桃白渐染",
    [0, 0, 1080, 1580],
    "linear-gradient(157deg,#f7d9d8 0%,#fffaf0 22%,#fff7ee 73%,#f6d7d7 100%)",
    { z: -29 },
  );
  c.art("和纸纤维", [0, 0, 1080, 1580], paperFibres(), -27);
  c.frame(
    c.art(
      "纸缘描金",
      [18, 18, 1044, 1544],
      `
    <path d="M1 1412V46Q.5 33 15 32Q32 29 32 15Q32 1 46 1H998Q1012 1 1012 15Q1012 29 1029 32Q1043 33 1043 46V1498Q1043 1512 1029 1512Q1012 1514 1012 1529Q1012 1543 998 1543H46Q32 1543 32 1529Q32 1515 15 1512Q1 1512 1 1498Z" stroke="#bd8979" stroke-opacity=".58" stroke-width="1.5" fill="none"/>
    <path d="M10 165V48Q10 42 18 41Q39 39 41 18Q42 10 48 10H315M1034 1357V1495Q1034 1502 1026 1503Q1005 1505 1003 1525Q1002 1534 994 1534H840" stroke="#cb9c74" stroke-opacity=".5" fill="none"/>
    <path d="M35 59L43 52L51 59L43 66ZM993 1492L1001 1485L1009 1492L1001 1499Z" fill="#bd8979" opacity=".73"/>
  `,
      -24,
    ),
  );

  c.illustration("春枝与绯伞", [0, 0, 1080, 356], illustration, "sakura", -26);
  c.box(
    "笺尾晕染",
    [0, 292, 1080, 68],
    "linear-gradient(180deg,rgba(255,248,236,0),#fff8ed)",
    { z: -25 },
  );
  c.text("阵容名称", [65, 64, 623, 202], "阵容名称", 70, ink, {
    binding: { kind: "text", field: "teamName" },
    font: serif,
    weight: 800,
    line: 1.05,
  });
  c.art(
    "题笺金线",
    [74, 267, 447, 15],
    `
    <path d="M1 7H430M1 10H133" stroke="#bc8b74" opacity=".65" fill="none"/>
    <circle cx="8" cy="7" r="3.5" fill="#bd6d82"/>
    ${loosePetal(441, 7, 11, 57, "#c47b91")}
  `,
    -5,
  );

  c.box(
    "配速笺纸",
    [65, 361, 950, 98],
    "linear-gradient(92deg,#f4d3d7 0%,#fae5e1 21%,#fff4ea 100%)",
    {
      stroke: "#d5a3a3",
      strokeWidth: 1.3,
      radius: 16,
    },
  );
  c.art(
    "配速缎带",
    [65, 377, 141, 65],
    `
    <path d="M0 2H127L140 32L127 63H0Z" fill="#934161"/>
    <path d="M0 6H123L135 32L123 59H0" fill="none" stroke="#f4c3c0" stroke-width="1.2" opacity=".74"/>
  `,
    -5,
  );
  c.text("配速标题", [70, 381, 114, 57], "配速", 31, "#fff6e5", {
    font: kai,
    align: "center",
  });
  c.text("配速链", [214, 362, 791, 95], "阵容配速", 28, ink, {
    binding: field("speedChain"),
    line: 1.17,
  });

  c.text("出阵标题", [67, 456, 153, 66], "出阵", 38, berry, {
    font: kai,
    weight: 750,
  });
  c.art(
    "出阵花线",
    [167, 471, 848, 38],
    `
    <path d="M0 20H839M507 24H839" fill="none" stroke="#c59580" stroke-opacity=".65" stroke-width="1.2"/>
    ${blossom(827, 20, 17, 19, 0)}${loosePetal(846, 13, 7, 76, "#cb8298")}
  `,
    -5,
  );
  c.box("成员联笺", [57, 540, 966, 325], "#fff9f0", {
    stroke: "#e8c5ba",
    strokeWidth: 1.1,
    radius: 22,
    z: -21,
  });
  c.art(
    "成员联笺压边",
    [68, 620, 944, 245],
    `
    <path d="M0 63H944M0 163H944" fill="none" stroke="#e0b6ac" stroke-width="1" stroke-dasharray="2 5" opacity=".78"/>
    <path d="M0 235H944" fill="none" stroke="#e7c4bb" stroke-width="1"/>
  `,
    -18,
  );

  const spacing = 960 / slotCount;
  const w = spacing - 9;
  const avatar = slotCount === 7 ? 92 : 106;
  for (let slot = 0; slot < slotCount; slot++) {
    const x = 60 + spacing * slot + (spacing - w) / 2;
    const mid = x + w / 2;
    const accent =
      slot === 0
        ? "#ac745c"
        : ["#ab5d79", "#98597b", "#ad6078"][(slot - 1) % 3];
    c.member(slot, [x, 516, w, 340], () => {
      c.box(
        "成员笺签",
        [x, 550, w, 306],
        slot === 0 ? "#fff1dd" : slot % 2 ? "#fbedec" : "#f8eef1",
        {
          radius: 14,
          z: -15,
          opacity: 0.77,
        },
      );
      c.art(
        "樱纹头像托",
        [mid - 63, 516, 126, 126],
        `
        <circle cx="63" cy="63" r="59" fill="#fff7ed" stroke="${accent}" stroke-opacity=".47" stroke-width="1.6"/>
        <circle cx="63" cy="63" r="55" fill="#efced5" stroke="#fff9ee" stroke-width="2.1"/>
        ${blossom(108, 104, 15, 18, slot === 0 ? 1 : 0)}
        ${loosePetal(106, 115, 7, 81, "#ca7899")}
        ${loosePetal(20, 20, 10, -61, "#bd708b")}
      `,
        -5,
      );
      c.portrait(slot, [mid - avatar / 2, 579 - avatar / 2, avatar, avatar], {
        fill: "#f3d9db",
        stroke: "#fff7eb",
        strokeWidth: 2.5,
      });
      c.text(
        "成员名称",
        [x, 636, w, 53],
        slot === 0 ? "阴阳师" : "式神名称",
        29,
        berry,
        {
          binding: field("name", slot),
          align: "center",
          weight: 760,
        },
      );
      if (slot === 0) {
        c.text("阴阳师标识", [x, 689, w, 45], "阴阳师", 22, "#895655", {
          align: "center",
          font: kai,
        });
        c.text("阴阳师技能", [x, 731, w, 98], "技能等级", 24, ink, {
          binding: field("skills", slot),
          align: "center",
          line: 1.16,
          vertical: "top",
        });
      } else {
        c.soul(slot, 0, [mid - 39, 693, 34, 34], {
          fill: "#fff9ef",
          stroke: "#d6a8ad",
          strokeWidth: 1.4,
        });
        c.soul(slot, 1, [mid + 5, 693, 34, 34], {
          fill: "#fff9ef",
          stroke: "#d6a8ad",
          strokeWidth: 1.4,
        });
        c.text("御魂套装", [x, 728, w, 54], "御魂套装", 25, ink, {
          binding: field("sets", slot),
          align: "center",
          line: 1.12,
        });
        c.text("主属性", [x, 782, w, 72], "主属性", 22, blossomInk, {
          binding: field("mainStats", slot),
          align: "center",
          line: 1.1,
        });
      }
    });
  }

  c.box(
    "要点笺纸",
    [59, 878, 962, 265],
    "linear-gradient(115deg,#fff9ee 0%,#fdf2ea 65%,#f7e0e3 100%)",
    {
      stroke: "#e6bcb4",
      strokeWidth: 1.3,
      radius: 16,
    },
  );
  c.art(
    "樱花要点签",
    [74, 867, 174, 46],
    `
    <path d="M0 7Q0 0 7 0H174L161 23L174 46H7Q0 46 0 39Z" fill="#9b496a"/>
    <path d="M4 4H164M4 42H164" fill="none" stroke="#e6a8ac" stroke-width=".8"/>
    ${blossom(23, 23, 14, 14, 1)}
  `,
    -5,
  );
  c.text("全队要点标题", [116, 863, 122, 55], "全队要点", 25, "#fff6e9", {
    font: kai,
  });
  c.text("全队要点", [68, 914, 947, 226], "全队要点", 28, ink, {
    binding: field("summary"),
    vertical: "top",
    line: 1.18,
    weight: 550,
  });
  c.art(
    "札记花瓣",
    [917, 864, 91, 52],
    `
    ${loosePetal(36, 26, 23, -44, "#e1a1b2")}
    ${loosePetal(60, 16, 14, 65, "#eab0b9")}
    ${loosePetal(78, 31, 13, 19, "#d593ad")}
  `,
    -5,
  );

  c.box(
    "阵容明信片",
    [61, 1164, 958, 386],
    "linear-gradient(105deg,#fff4e7 0%,#fff7ed 77%,#f9e1e2 100%)",
    { stroke: "#d4a297", strokeWidth: 1, radius: 12 },
  );
  c.art(
    "明信片压花与折扇",
    [62, 1165, 956, 384],
    `
    <path d="M18 17H548M18 371H548M548 17V371" fill="none" stroke="#c69987" stroke-width="1.1" opacity=".62"/>
    <path d="M553 24h8m-8 8h9m-9 8h8M926 339h13m-18 7h18m-13 7h13" stroke="#b48175" stroke-width="1.4" stroke-linecap="round" opacity=".53"/>
    <g transform="translate(233 360) rotate(17)" opacity=".31">
      <path d="M0 13L-195-41Q-173-95-129-121Q-81-153-28-154Q29-159 82-140Z" fill="#efbec1" stroke="#bb7c83" stroke-width="1.3"/>
      <path d="M0 13L-195-41Q-184-65-170-83ZM0 13L-146-112Q-128-130-98-141ZM0 13L-67-151Q-40-159-10-154ZM0 13L27-154Q55-151 82-140Z" fill="#fadad1"/>
      <path d="M-195-41Q-110-191 82-140M-190-48Q-102-179 78-133" fill="none" stroke="#bc7a87" stroke-width="2.1"/>
      <path d="M0 13L-170-83M0 13L-146-112M0 13L-98-141M0 13L-67-151M0 13L-10-154M0 13L27-154M0 13L82-140" fill="none" stroke="#b87c81" stroke-width=".8"/>
      ${blossom(-100, -84, 27, 20, 0)}
      ${blossom(-65, -96, 19, -1, 1)}
      ${loosePetal(-41, -78, 13, 45, "#d77f9d")}
      ${loosePetal(-140, -72, 10, -45, "#c96e90")}
    </g>
  `,
    -5,
  );
  c.art(
    "折扇穗与邮戳",
    [627, 1172, 390, 358],
    `
    <g transform="translate(110 18) scale(.8)">
      <path d="M325 42c-17-10-32-24-28-33q7-12 23 19q21-35 29-23q7 10-24 38q13 15 9 46q-3 26-14 57" fill="none" stroke="#ae657c" stroke-width="2.8" stroke-linecap="round"/>
      <path d="M320 146q-8 7-6 14h11q5-7-3-14Z" fill="#ad5e77"/>
      <path d="M314 157l-14 34q13 8 26 5l-1-36Z" fill="#d68c9d" stroke="#b26782" stroke-width=".9"/>
      <path d="M318 158l-11 36m14-35l-7 37m8-37l-1 37" fill="none" stroke="#aa5c78" stroke-width=".8"/>
    </g>
    <rect x="1.5" y="1.5" width="355" height="355" rx="12" fill="#fff9ed" stroke="#be887e" stroke-width="2.5" stroke-dasharray="2 5" stroke-linecap="round"/>
  `,
    -4,
  );
  c.text("阵容说明标题", [82, 1184, 400, 59], "阵容说明", 32, berry, {
    font: kai,
    weight: 700,
  });
  c.text("阵容说明", [83, 1244, 515, 281], "阵容说明", 27, ink, {
    binding: {
      kind: "text",
      field: "teamDescription",
      emptyText: "保存本图，在游戏内打开阵容码导入，识别右侧二维码。",
    },
    vertical: "top",
    weight: 550,
    line: 1.24,
  });
  c.qr([635, 1179, 342, 342]);
  c.text("二维码说明", [418, 1190, 185, 46], "扫码导入 →", 22, berry, {
    font: kai,
    align: "right",
  });

  return c.finish({
    mode: "suggested",
    names: "short",
    suits: "both",
    details: "team",
    speed: "chain",
    rules: { highlight: "#892664" },
  });
}
