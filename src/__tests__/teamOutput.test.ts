import { describe, expect, it } from "vitest";
import { ref, effectScope } from "vue";
import { useTeamOutput } from "@/components/composables/useTeamOutput";
import { hasLinkedPair } from "@/utils/linkedTeams";
import { sheetRects } from "@/utils/linkedPageExport";

function source(id: number, enabled: boolean | null) {
  return {
    formation: {
      members: [{ kind: "shikigami", index: 1, id, occupied: true }],
    },
    entities: [
      {
        kind: "shikigami",
        index: 1,
        shikigamiId: id,
        occupied: true,
        yuhunConfigEnabled: enabled,
      },
    ],
    editableTargets: [
      { entityIndex: 1, shikigamiId: id, yuhunConfigEnabled: enabled },
    ],
  };
}

describe("阵容码出图的布局选择", () => {
  it("only suggests dojo for confirmed disabled positions matching a full build", () => {
    const config = source(7, true);
    const battle = source(7, false);
    expect(hasLinkedPair([battle, config])).toBe(true);
    expect(hasLinkedPair([config, source(8, false)])).toBe(false);
    expect(hasLinkedPair([config, source(7, null)])).toBe(false);
    expect(hasLinkedPair([config, source(7, true)])).toBe(false);
    expect(hasLinkedPair([{ ...config, editableTargets: [] }, battle])).toBe(
      false,
    );
  });
  it("respects manual choices and resets draft titles after closing", () => {
    const active = ref(true),
      scope = effectScope();
    try {
      const output = scope.run(() => useTeamOutput(() => active.value))!;
      expect(output.layout.value).toBe("portrait");
      output.suggestDojo();
      expect(output.dojo.value).toBe(true);
      output.choose("portrait");
      output.suggestDojo();
      expect(output.layout.value).toBe("portrait");
      output.choose("cover");
      output.coverTitle.value = "测试";
      output.choose("dojo");
      output.choose("cover");
      expect(output.coverTitle.value).toBe("测试");
      active.value = false;
      expect(output.coverTitle.value).toBe("");
      expect(output.layout.value).toBe("portrait");
    } finally {
      scope.stop();
    }
  });
  it("can export individual 16:9 covers in a batch without their canvas gap", () => {
    const first = {
      id: "videoCover_a",
      type: "vectorNode",
      x: 640,
      y: 360,
      width: 1280,
      height: 720,
    };
    const second = { ...first, id: "videoCover_b", y: 1104 };
    const sheets = sheetRects([second, first], {
      x: 0,
      y: 0,
      width: 1280,
      height: 1464,
    });
    expect(sheets).toEqual([
      { left: 0, top: 0, right: 1, bottom: 720 / 1464 },
      { left: 0, top: 744 / 1464, right: 1, bottom: 1 },
    ]);
  });
});
