import type {
  GuideField,
  GuideMode,
  TeamTemplateData,
} from "@/types/teamTemplate";

import {
  guideEscape as escape,
  guideSuits,
  memberSpeedLabels,
  guideMetric,
  guideRanges,
  isCritLabel,
  guideStatsHtml,
  guideSpeedHtml,
} from "./guidePhrases";
const red = (content: string) =>
  `<span style="color:#c1202d">${content}</span>`;
const blue = (content: string) =>
  `<span style="color:#1859a2">${content}</span>`;
const measure = (text: string) =>
  Array.from(text).reduce(
    (width, char) => width + (/^[\x00-\x7f]$/.test(char) ? 0.59 : 1),
    0,
  );
const fit = (value: string, content: string, limit: number) => {
  const width = measure(value);
  return width > limit
    ? `<span style="font-size:${Math.floor((limit / width) * 100)}%">${content}</span>`
    : content;
};
const clean = (value: string) =>
  value
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, "")
    .trim();

const suitRows = (value = "", limit = 7.8) =>
  clean(value)
    .split("\n")
    .filter(Boolean)
    .flatMap((group) => {
      const rows: string[] = [];
      let row = "";
      // Keep the separating slash when alternatives occupy more than one line.
      for (const piece of group.match(/[^/]+\/?/g) || [group]) {
        if (row && measure(row + piece) > limit) {
          rows.push(row);
          row = "";
        }
        row += piece;
      }
      return [...rows, row];
    });

const mainStatRows = (value = "") => {
  // The compact projection encloses multi-choice 2/4 sets and places 6 last.
  const slots = value.match(
    /^([攻生防速X]|（[攻生防速/]+）)([攻生防命抗X]|（[攻生防命抗/]+）)((?:[攻生防暴X]|爆伤)(?:\/(?:[攻生防暴X]|爆伤))*)$/,
  );
  return slots
    ? [2, 4, 6].map(
        (position, index) =>
          `<span style="color:#695b41">${position}位</span> ` +
          escape(slots[index + 1].replace(/[（）]/g, "")),
      )
    : value
      ? [escape(value)]
      : [];
};

const plateText = (rows: string[]) => {
  if (!rows.length) return "";
  const padding = Math.max(0, (60 - rows.length * 20) / 2);
  return `<span style="display:block;padding-top:${padding}px">${rows.map(escape).join("<br>")}</span>`;
};

export const qilingTitle = (name: string) => {
  const title = clean(name).replace(/\s+/g, " ") || "阵容";
  const duration = title.match(
    /\d+(?:跳\d+)?(?:\.\d+)?s(?=$|[\s\p{P}\p{S}])/iu,
  );
  return fit(
    title,
    duration
      ? escape(title).replace(duration[0], red(duration[0]))
      : escape(title),
    10.8,
  );
};

export const createQilingContent = (
  data: TeamTemplateData,
  mode: GuideMode = "original",
  showPerMemberSpeed = true,
  alias?: (name: string) => string,
) => {
  const sevenSlots = data.members.length === 7;
  const compact = mode !== "original";
  const speedLabels = compact ? memberSpeedLabels(data, alias) : [];
  const speedLine =
    mode !== "original" ? guideSpeedHtml(data, mode, "#c1202d", alias) : "";
  const suitLimit = sevenSlots ? 6.7 : 7.8;
  return {
    render(field: GuideField, slot?: number, omitSets = false): string {
      const member = slot === undefined ? undefined : data.members[slot];
      const fields =
        member?.occupied && !member.yuhunDisabled ? member.fields : undefined;
      switch (field) {
        case "title":
          return qilingTitle(data.teamName);
        case "note": {
          const description = clean(data.teamDescription);
          if (!description) return "";
          const lines = description.split("\n");
          const widths = lines.map(measure);
          const content = lines.map(escape).join("<br>");
          // The text box fits four full-size lines and wraps on the same canvas.
          let size = 100;
          for (; size > 50; size -= 5) {
            const scale = size / 100;
            const rows = widths.reduce(
              (sum, width) =>
                sum + Math.max(1, Math.ceil((width * scale) / 34)),
              0,
            );
            if (rows * scale <= 4) break;
          }
          return size === 100
            ? content
            : `<span style="display:block;font-size:${size}%;line-height:1.2">${content}</span>`;
        }
        case "section":
          return data.teamQr ? "阵容码" : "";
        case "speed": {
          if (compact) return speedLine ? "配速：" + speedLine : "";
          const speeds = data.members.flatMap((item) => {
            if (!item.occupied || item.yuhunDisabled || !item.fields?.speed)
              return [];
            const label = item.main?.name || "";
            const value = item.fields.speed.replace(/^速度\s*/, "");
            return [
              `<span style="display:inline-block;white-space:nowrap">${escape(label)} ${red(escape(value))}</span>`,
            ];
          });
          return speeds.length ? "速度：" + speeds.join("　") : "";
        }
        case "action": {
          const highest = compact
            ? guideMetric(fields?.highestStat || "")
            : fields?.highestStat;
          return highest
            ? fit(highest, escape(highest), sevenSlots ? 5.8 : 6.7)
            : "";
        }
        case "build": {
          if (!member?.occupied) return "";
          if (member.yuhunDisabled)
            return plateText([compact ? "配装关闭" : "无御魂"]);
          if (!slot)
            return plateText(fields?.skills?.split("\n").filter(Boolean) || []);
          if (omitSets) return "";
          const sets = suitRows(
            compact ? guideSuits(fields?.sets || "") : fields?.sets,
            suitLimit,
          );
          if (sets.length > 3) return plateText(["御魂备选见下"]);
          if (sets.length) return plateText(sets);
          return fields?.mainStats ? plateText(["主属性见下"]) : "";
        }
        case "config": {
          const metric = compact
            ? guideMetric(fields?.metric || "")
            : fields?.metric || "";
          const [label, ...remaining] = metric.split(" ");
          const value = remaining.join(" ");
          return fit(
            metric,
            escape(label) + (value ? " " + blue(escape(value)) : ""),
            sevenSlots ? 6.6 : 7.7,
          );
        }
        case "limits": {
          const sets = suitRows(
            compact ? guideSuits(fields?.sets || "") : fields?.sets,
            suitLimit,
          );
          const stats =
            compact && fields?.mainStats
              ? [
                  guideStatsHtml(
                    fields.mainStats,
                    sevenSlots ? 136 : 166,
                    sevenSlots ? 14 : 16,
                  ),
                ]
              : mainStatRows(fields?.mainStats);
          const ranges = (
            compact
              ? guideRanges(fields?.ranges || "", mode, member?.main)
              : fields?.ranges || ""
          )
            .split("\n")
            .filter(Boolean)
            .map((range) => {
              if (compact && isCritLabel(range)) return red(range);
              const [label, ...remaining] = range.split(" ");
              const value = remaining.join(" ");
              if (compact && /^\d+(?:\.\d+)?–\d+(?:\.\d+)?%?$/.test(value)) {
                const [lo, hi] = value.split("–");
                return (
                  escape(label) +
                  " " +
                  blue(lo + (hi.endsWith("%") ? "%" : "")) +
                  '<span style="font-size:86%;color:#515a6e">–' +
                  hi +
                  "</span>"
                );
              }
              return escape(label) + (value ? " " + blue(escape(value)) : "");
            });
          return [
            ...(sets.length > 3 ? [sets.map(escape).join("<br>")] : []),
            stats.join("<br>"),
            compact && showPerMemberSpeed && slot !== undefined
              ? escape(speedLabels[slot])
              : "",
            ranges.join("<br>"),
            fields?.bonus
              ? escape(compact ? guideMetric(fields.bonus) : fields.bonus)
              : "",
          ]
            .filter(Boolean)
            .join('<span style="display:block;height:6px"></span>');
        }
        default:
          return "";
      }
    },
  };
};
