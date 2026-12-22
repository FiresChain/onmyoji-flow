import { beforeEach, describe, expect, it } from "vitest";
import { useToolbarDialogState } from "@/components/composables/useToolbarDialogState";

interface ToolbarDialogStateTestContext {
  state: {
    showPreferences: boolean;
    showUpdateLogDialog: boolean;
    showFeedbackFormDialog: boolean;
  };
  composable: ReturnType<typeof useToolbarDialogState>;
}

const createContext = (): ToolbarDialogStateTestContext => {
  const state = {
    showPreferences: false,
    showUpdateLogDialog: false,
    showFeedbackFormDialog: false,
  };

  const composable = useToolbarDialogState({ state });

  return {
    state,
    composable,
  };
};

describe("useToolbarDialogState", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("opens the requested service without changing the normal settings entry", () => {
    const { state, composable } = createContext();
    composable.openAISettings("custom-sample");
    expect(state.showPreferences).toBe(true);
    expect(composable.aiSettingsTarget.value).toBe("custom-sample");
    state.showPreferences = false;
    composable.openPreferences();
    expect(composable.aiSettingsTarget.value).toBeUndefined();
  });

  it("restores saved watermark preferences when the editor reopens", () => {
    const { state, composable } = createContext();
    const saved = {
      source: "author",
      text: "测试水印",
      fontSize: 40,
      color: "rgba(1, 2, 3, 0.4)",
      angle: 0,
      rows: 2,
      cols: 3,
    };

    composable.openPreferences();
    Object.assign(composable.watermark, saved);
    composable.applyWatermarkSettings();

    expect(state.showPreferences).toBe(false);
    expect(createContext().composable.watermark).toEqual(saved);

    composable.watermark.source = "custom";
    composable.applyWatermarkSettings();
    expect(createContext().composable.watermark).toEqual({
      ...saved,
      source: "custom",
    });
  });

  it("watermark initialization keeps persisted values and numeric fallback behavior", () => {
    localStorage.setItem("watermark.text", "已持久化水印");
    localStorage.setItem("watermark.fontSize", "invalid");
    localStorage.setItem("watermark.color", "rgba(11, 22, 33, 0.4)");
    localStorage.setItem("watermark.angle", "-18");
    localStorage.setItem("watermark.rows", "1000000");
    localStorage.setItem("watermark.cols", "4");

    const context = createContext();

    expect(context.composable.watermark.source).toBe("custom");
    expect(context.composable.watermark.text).toBe("已持久化水印");
    expect(context.composable.watermark.fontSize).toBe(30);
    expect(context.composable.watermark.color).toBe("rgba(11, 22, 33, 0.4)");
    expect(context.composable.watermark.angle).toBe(-18);
    expect(context.composable.watermark.rows).toBe(1);
    expect(context.composable.watermark.cols).toBe(4);
  });
});
