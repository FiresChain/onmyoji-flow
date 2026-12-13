import illustration from "./art/white.webp?inline";
import { card, field, sans } from "./card";

const black = "#111820";
const yellow = "#f9db34";
const punch = "#c53915";
const paper = "#fff";

// A compact print-style guide. Strong rules and photograph captions keep
// all columns aligned even if some of the gear fields are empty.
export function createWhite(slotCount: 6 | 7) {
  const c = card("builtin-white", "疾风速查", 1080, 1204, paper);
  c.box("标题顶线", [41, 35, 998, 6], black);
  c.illustration("金风与鹤", [42, 49, 345, 115], illustration, "white");
  c.text("阵容名称", [33, 147, 691, 150], "阵容名称", 70, black, {
    font: sans,
    line: 1.02,
    weight: 950,
    binding: { kind: "text", field: "teamName" },
  });
  c.qr([738, 53, 300, 300]);
  c.art(
    "码角标",
    [727, 50, 321, 306],
    '<path d="M2 30V2H30M291 2H319V30M2 276V304H30M291 304H319V276" stroke="#111820" stroke-width="4" fill="none"/>',
  );
  c.text(
    "二维码导入说明",
    [36, 292, 679, 64],
    "式神录  /  阵容助手  /  识别右侧阵容码 →",
    25,
    "#52606b",
    { weight: 620 },
  );
  c.box("行序底", [41, 369, 998, 110], "#fff6ae");
  c.box("行序强调", [41, 369, 133, 110], yellow);
  c.text("行序标记", [42, 373, 132, 102], "配速", 35, black, {
    align: "center",
    weight: 950,
  });
  c.text("配速链", [180, 370, 859, 108], "配速条件", 31, black, {
    weight: 790,
    line: 1.15,
    binding: field("speedChain"),
  });
  const pitch = 998 / (slotCount - 1);
  for (let i = 1; i < slotCount; i++) {
    const x = 41 + (i - 1) * pitch,
      mid = x + pitch / 2;
    const side = slotCount === 6 ? 128 : 115;
    const common = { align: "center" as const, weight: 770, line: 1.12 };
    c.member(i, [x, 501, pitch, 321], () => {
      c.portrait(i, [mid - side / 2, 510, side, side], {
        fill: "#f3f4f4",
        radius: 9,
      });
      c.text("式神名称", [x + 4, 633, pitch - 8, 60], "式神 " + i, 31, paper, {
        binding: field("name", i),
        ...common,
        fill: black,
      });
      c.text("御魂套装", [x + 2, 692, pitch - 4, 65], "御魂", 26, black, {
        ...common,
        binding: field("sets", i),
      });
      c.text("二四六号位", [x + 3, 752, pitch - 6, 73], "二四六", 25, punch, {
        ...common,
        binding: field("mainStats", i),
      });
    });
  }
  c.box("配置底线", [41, 830, 998, 4], black);
  c.member(0, [41, 846, 998, 100], () => {
    c.portrait(0, [48, 849, 88, 88], {
      radius: 44,
      fill: "#f3f4f4",
      stroke: black,
      strokeWidth: 2,
    });
    c.text("阴阳师名称", [149, 851, 231, 83], "阴阳师", 34, black, {
      binding: field("name", 0),
      weight: 885,
    });
    c.box("阴阳师分隔", [390, 864, 3, 60], "#ccd0d1");
    c.text("技能等级", [407, 850, 624, 86], "技能", 27, black, {
      binding: field("skills", 0),
      weight: 640,
      line: 1.12,
    });
  });
  c.box("要点横线", [41, 951, 998, 2], black);
  c.box("要点标识", [41, 972, 40, 40], yellow);
  c.text("要点", [94, 961, 296, 62], "面板要点", 31, black, { weight: 920 });
  c.text("全队要点", [36, 1022, 554, 164], "全队要求", 26, black, {
    binding: field("summary"),
    vertical: "top",
    weight: 670,
    line: 1.16,
  });
  c.box("备注竖线", [605, 974, 2, 205], "#dadcde");
  c.text("备注小题", [630, 961, 402, 62], "备注", 31, black, { weight: 920 });
  c.text("阵容说明", [630, 1020, 416, 171], "补充说明", 24, "#39454d", {
    vertical: "top",
    weight: 540,
    line: 1.18,
    binding: {
      kind: "text",
      field: "teamDescription",
      emptyText: "请先核对配速和面板要求。需要导入时，可保存原图再识别二维码。",
    },
  });
  return c.finish({
    mode: "suggested",
    names: "short",
    suits: "text",
    details: "team",
    speed: "chain",
    rules: { highlight: punch },
  });
}
