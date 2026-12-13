import type { AssetLibraryId } from "@/types/assets";
import {
  DISPLAY_FIELDS,
  type DisplayBinding,
  type DisplayField,
  type TemplateBinding,
} from "@/types/teamTemplate";

export interface TemplateField {
  id: string;
  label: string;
  sample: string;
  binding: TemplateBinding;
  type: "textNode" | "imageNode" | "assetSelector";
  library?: AssetLibraryId;
}

// The picker and property inspector use exactly the same field definitions.
// Samples are placeholders for the design only, never fallback game data.
const labels: Record<DisplayField, [string, string]> = {
  name: ["名称", "须佐"],
  sets: ["御魂套装", "狂荒"],
  mainStats: ["二四六号位", "攻/攻/暴伤"],
  speed: ["个人速度", "速度 ≥152"],
  highestStat: ["最高属性", "攻击最高"],
  metric: ["计算指标", "输出 ≥2.1w"],
  ranges: ["属性范围", "攻击 ≥9600"],
  crit: ["暴击要求", "满暴"],
  bonus: ["计算加成", "计算加成　暴伤 +120%"],
  skills: ["技能等级", "言灵·星 Lv5"],
  speedChain: ["配速链", "天照 > 152 > 须佐 > 148"],
  summary: ["全队要点", "天照　攻击最高 · 满暴"],
};

export function templateFields(slot: number | null): TemplateField[] {
  const display = (field: DisplayField): TemplateField => {
    const [label, sample] = labels[field];
    return {
      id: field,
      label,
      sample: field === "name" && slot === 0 ? "晴明" : sample,
      type: "textNode",
      binding: { kind: "display", field, ...(slot === null ? {} : { slot }) },
    };
  };
  if (slot === null)
    return [
      {
        id: "teamName",
        label: "阵容名称",
        sample: "阵容名称",
        type: "textNode",
        binding: { kind: "text", field: "teamName" },
      },
      display("speedChain"),
      display("summary"),
      {
        id: "teamDescription",
        label: "阵容说明",
        sample: "阵容说明",
        type: "textNode",
        binding: { kind: "text", field: "teamDescription" },
      },
      {
        id: "teamQr",
        label: "阵容二维码",
        sample: "阵容二维码",
        type: "imageNode",
        binding: { kind: "teamQr" },
      },
    ];
  if (!Number.isInteger(slot) || slot < 0 || slot > 6) return [];
  const asset = (
    role: "main" | "yuhun" | "skill",
    index = 0,
  ): TemplateField => {
    const main = role === "main";
    const label = main
      ? "头像"
      : (slot ? "御魂图标 " : "技能图标 ") + (index + 1);
    return {
      id: main ? "main" : role + "-" + index,
      label,
      sample: label,
      type: "assetSelector",
      library: main
        ? slot
          ? "shikigami"
          : "onmyoji"
        : slot
          ? "yuhun"
          : "onmyojiSkill",
      binding: { kind: "asset", slot, index, role },
    };
  };
  const basic = [asset("main"), display("name")];
  return slot === 0
    ? [...basic, asset("skill"), asset("skill", 1), display("skills")]
    : [
        ...basic,
        asset("yuhun"),
        asset("yuhun", 1),
        display("sets"),
        display("mainStats"),
        display("speed"),
        display("metric"),
        display("highestStat"),
        display("ranges"),
        display("crit"),
        display("bonus"),
      ];
}

export function validOptionalText(input: unknown, limit = 120) {
  return (
    input === undefined ||
    (typeof input === "string" &&
      Array.from(input).length <= limit &&
      !/\p{Cc}/u.test(input.replace(/\r?\n/g, "")))
  );
}

export function isDisplayBindingValid(b: DisplayBinding): boolean {
  if (!DISPLAY_FIELDS.includes(b.field)) return false;
  const team = b.field === "speedChain" || b.field === "summary";
  if (
    team
      ? b.slot !== undefined
      : typeof b.slot !== "number" ||
        !Number.isInteger(b.slot) ||
        b.slot < 0 ||
        b.slot > 6 ||
        (b.field === "skills"
          ? b.slot !== 0
          : b.slot === 0 && b.field !== "name")
  )
    return false;
  if (
    b.format !== undefined &&
    !["original", "exact", "suggested"].includes(b.format)
  )
    return false;
  return (
    validOptionalText(b.prefix, 24) &&
    validOptionalText(b.suffix, 24) &&
    validOptionalText(b.emptyText)
  );
}
