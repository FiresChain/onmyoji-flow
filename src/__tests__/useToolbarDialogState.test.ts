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

  it("showUpdateLog and showFeedbackForm keep toggle behavior", () => {
    const context = createContext();

    context.composable.showUpdateLog();
    context.composable.showFeedbackForm();
    expect(context.state.showUpdateLogDialog).toBe(true);
    expect(context.state.showFeedbackFormDialog).toBe(true);

    context.composable.showUpdateLog();
    context.composable.showFeedbackForm();
    expect(context.state.showUpdateLogDialog).toBe(false);
    expect(context.state.showFeedbackFormDialog).toBe(false);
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

  it("openPreferences and applyWatermarkSettings keep open-persist-close behavior", () => {
    const context = createContext();

    context.composable.openPreferences();
    expect(context.state.showPreferences).toBe(true);

    context.composable.watermark.text = "测试水印";
    context.composable.watermark.fontSize = 40;
    context.composable.watermark.color = "rgba(1, 2, 3, 0.4)";
    context.composable.watermark.angle = -12;
    context.composable.watermark.rows = 2;
    context.composable.watermark.cols = 3;

    context.composable.applyWatermarkSettings();

    expect(localStorage.getItem("watermark.text")).toBe("测试水印");
    expect(localStorage.getItem("watermark.fontSize")).toBe("40");
    expect(localStorage.getItem("watermark.color")).toBe("rgba(1, 2, 3, 0.4)");
    expect(localStorage.getItem("watermark.angle")).toBe("-12");
    expect(localStorage.getItem("watermark.rows")).toBe("2");
    expect(localStorage.getItem("watermark.cols")).toBe("3");
    expect(context.state.showPreferences).toBe(false);
  });

  it("preserves a horizontal watermark and ignores invalid grid sizes", () => {
    localStorage.setItem("watermark.angle", "0");
    localStorage.setItem("watermark.rows", "1000000");
    const { watermark } = createContext().composable;
    expect(watermark.angle).toBe(0);
    expect(watermark.rows).toBe(1);
  });

  it("watermark initialization keeps persisted values and numeric fallback behavior", () => {
    localStorage.setItem("watermark.text", "已持久化水印");
    localStorage.setItem("watermark.fontSize", "invalid");
    localStorage.setItem("watermark.color", "rgba(11, 22, 33, 0.4)");
    localStorage.setItem("watermark.angle", "-18");
    localStorage.setItem("watermark.rows", "NaN");
    localStorage.setItem("watermark.cols", "4");

    const context = createContext();

    expect(context.composable.watermark.text).toBe("已持久化水印");
    expect(context.composable.watermark.fontSize).toBe(30);
    expect(context.composable.watermark.color).toBe("rgba(11, 22, 33, 0.4)");
    expect(context.composable.watermark.angle).toBe(-18);
    expect(context.composable.watermark.rows).toBe(1);
    expect(context.composable.watermark.cols).toBe(4);
  });
});
