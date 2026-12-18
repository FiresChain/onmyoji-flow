import { describe, expect, it } from "vitest";
import { emptyDojo } from "@/utils/dojoProject";
import { planTeamTransfer } from "@/utils/teamTransfer";
import type { DojoEntry, TeamTransfer } from "@/types/dojo";

function row(
  id: string,
  role: "config" | "battle",
  enabled = role === "config",
): DojoEntry {
  return {
    id,
    title: id,
    role,
    source: {
      formation: {
        members: [{ index: 1, kind: "shikigami", occupied: true, id: 389 }],
      },
      entities: [
        {
          index: 1,
          kind: "shikigami",
          occupied: true,
          shikigamiId: 389,
          yuhunConfigEnabled: enabled,
        },
      ],
    },
  };
}
const dojo = {
  ...emptyDojo(),
  entries: [
    row("甲", "config"),
    row("乙", "battle"),
    row("丙", "config"),
    row("丁", "battle"),
  ],
};
const move: TeamTransfer = { fromRoot: "a", toRoot: "a", entryId: "甲" };
describe("阵容树拖放顺序", () => {
  it("跨组插入后保留原来源并保持两组各自顺序", () => {
    const result = planTeamTransfer(dojo, dojo, {
      ...move,
      role: "battle",
      anchorId: "乙",
      side: "after",
    })!;
    const list = result.destination.entries;
    expect(list.filter((e) => e.role === "battle").map((e) => e.id)).toEqual([
      "乙",
      "甲",
      "丁",
    ]);
    expect(list.filter((e) => e.role === "config").map((e) => e.id)).toEqual([
      "丙",
    ]);
    expect(result.moving.source).toBe(dojo.entries[0].source);
    expect(dojo.entries[0].role).toBe("config");
  });
  it("同组支持双向排序，放到原位不重排", () => {
    expect(
      planTeamTransfer(dojo, dojo, { ...move, anchorId: "丙", side: "before" }),
    ).toBeUndefined();
    expect(
      planTeamTransfer(dojo, dojo, { ...move, anchorId: "甲", side: "after" }),
    ).toBeUndefined();
    const last = planTeamTransfer(dojo, dojo, move)!.destination;
    expect(
      last.entries.filter((e) => e.role === "config").map((e) => e.id),
    ).toEqual(["丙", "甲"]);
    const first = planTeamTransfer(last, last, {
      ...move,
      anchorId: "丙",
      side: "before",
    })!.destination;
    expect(
      first.entries.filter((e) => e.role === "config").map((e) => e.id),
    ).toEqual(["甲", "丙"]);
  });
  it("拒绝无配装条目、过期锚点和不一致的目标", () => {
    expect(() =>
      planTeamTransfer(dojo, dojo, { ...move, entryId: "乙", role: "config" }),
    ).toThrow("配装");
    expect(() =>
      planTeamTransfer(dojo, dojo, { ...move, anchorId: "不存在" }),
    ).toThrow("位置");
    expect(() =>
      planTeamTransfer(dojo, dojo, { ...move, role: "config", anchorId: "乙" }),
    ).toThrow("分组");
  });
  it("落到道馆根时按配装自动归类，保留目标风格并隔离相同 ID", () => {
    const regular = {
      ...emptyDojo(),
      layout: "portrait" as const,
      theme: "builtin-ink",
      entries: [row("甲", "battle", true)],
    };
    const result = planTeamTransfer(regular, dojo, { ...move, toRoot: "b" })!;
    expect(result.destination.theme).toBe(dojo.theme);
    expect(result.moving.id).not.toBe("甲");
    expect(result.moving.role).toBe("config");
    expect(result.source.entries).toEqual([]);
    expect(regular.entries).toHaveLength(1);
  });

  it("跨画布移入翻牌时，原配装引用不会指向复制画布的同 ID 配置", () => {
    const config = row("config", "config");
    const ref = { entryId: config.id, slot: 1 };
    const battle = { ...row("battle", "battle"), buildRefs: { "1": ref } };
    const source = { ...emptyDojo(), entries: [config, battle] };
    const target = { ...emptyDojo(), entries: [{ ...config }] };
    const plan = planTeamTransfer(source, target, {
      fromRoot: "source",
      toRoot: "target",
      entryId: battle.id,
    })!;
    const movedRef = plan.moving.buildRefs?.["1"];
    expect(movedRef).toBeDefined();
    expect(movedRef?.entryId).not.toBe(config.id);
    expect(battle.buildRefs["1"]).toEqual(ref);
    expect(plan.source.entries).toEqual([config]);
  });

  it("跨画布移入配置时，目标的悬空配装引用不会自动接到同 ID 的配置", () => {
    const config = row("config", "config");
    const ref = { entryId: config.id, slot: 1 };
    const battle = { ...row("battle", "battle"), buildRefs: { "1": ref } };
    const source = { ...emptyDojo(), entries: [config] };
    const target = { ...emptyDojo(), entries: [battle] };
    const plan = planTeamTransfer(source, target, {
      fromRoot: "source",
      toRoot: "target",
      entryId: config.id,
    })!;
    expect(plan.moving.id).not.toBe(config.id);
    expect(plan.destination.entries[0]).toBe(battle);
  });
});
