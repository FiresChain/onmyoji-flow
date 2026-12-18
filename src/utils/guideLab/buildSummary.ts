import type { GuideDraft } from "./draft";
import { readGuideMetricFloor, readGuideRange } from "./buildFields";

type Build = GuideDraft["builds"][number];

// Only absolute requirements can be used to distinguish two copies at a glance.
// A suggested speed, an upper bound or a speed relative to a teammate is not a floor.
function speedFloor(text: string, speedMetric: boolean) {
  const value = text.trim().replace(/\s/g, "");
  const match =
    /^(总速度|总速|速度|速)?(?:下限)?(不低于|不少于|至少|最低|大于等于|>=|≥|大于|超过|>|为|=|[:：])?(\d+(?:\.\d+)?)(\+|＋|以上|起|速|速度|[-~–—至]\d+(?:\.\d+)?)?$/.exec(
      value,
    );
  if (
    !match ||
    (!match[1] && !speedMetric && !["速", "速度"].includes(match[4]))
  )
    return;
  const min = Number(match[3]);
  if (!Number.isFinite(min) || min <= 0) return;
  return { min, strict: ["大于", "超过", ">"].includes(match[2]) };
}

export function guideBuildSpeed(build: Build): string {
  const speedMetric = /^(速度|总速|速)$/.test(build.metric?.trim() || "");
  const floors = [
    speedFloor(build.metric || "", false),
    ...build.requirements
      .filter(({ kind }) => !kind || kind === "hard")
      .map(({ value }) => {
        const metricFloor = speedMetric ? readGuideMetricFloor(value) : null;
        const range = readGuideRange(value);
        const min = metricFloor ?? (range?.stat === "speed" ? range.min : "");
        return typeof min === "number" && min > 0
          ? { min, strict: false }
          : speedFloor(value, speedMetric);
      }),
  ];
  const floor = floors.reduce(
    (best, item) =>
      item &&
      (!best || item.min > best.min || (item.min === best.min && item.strict))
        ? item
        : best,
    undefined,
  );
  return floor ? `速度 ${floor.strict ? ">" : "≥"}${floor.min}` : "";
}

export function guideBuildSummary(build: Build): string {
  return [guideBuildSpeed(build), build.sets.trim() || build.twoPiece?.trim()]
    .filter(Boolean)
    .join(" · ");
}
