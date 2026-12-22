import { reactive, ref } from "vue";
import type { GuideSettingsTarget } from "@/utils/guideLab/credentials";

export type WatermarkSource = "custom" | "author";

interface ToolbarDialogStateLike {
  showPreferences: boolean;
  showUpdateLogDialog: boolean;
  showFeedbackFormDialog: boolean;
}

interface UseToolbarDialogStateOptions {
  state: ToolbarDialogStateLike;
}

export function useToolbarDialogState(options: UseToolbarDialogStateOptions) {
  const { state } = options;

  function readNumber(key: string, fallback: number, min: number, max: number) {
    const raw = localStorage.getItem("watermark." + key);
    const value = Number(raw);
    return raw?.trim() && Number.isFinite(value) && value >= min && value <= max
      ? Math.round(value)
      : fallback;
  }

  const source: WatermarkSource =
    localStorage.getItem("watermark.source") === "author" ? "author" : "custom";
  const watermark = reactive({
    source,
    text: localStorage.getItem("watermark.text") ?? "",
    fontSize: readNumber("fontSize", 30, 10, 100),
    color:
      localStorage.getItem("watermark.color") || "rgba(184, 184, 184, 0.3)",
    angle: readNumber("angle", -20, -90, 90),
    rows: readNumber("rows", 1, 1, 10),
    cols: readNumber("cols", 1, 1, 10),
  });

  const showUpdateLog = () => {
    state.showUpdateLogDialog = !state.showUpdateLogDialog;
  };

  const showFeedbackForm = () => {
    state.showFeedbackFormDialog = !state.showFeedbackFormDialog;
  };

  const aiSettingsTarget = ref<GuideSettingsTarget>();
  const openAISettings = (target: GuideSettingsTarget) => {
    aiSettingsTarget.value = target;
    state.showPreferences = true;
  };

  const openPreferences = () => {
    aiSettingsTarget.value = undefined;
    state.showPreferences = true;
  };

  const applyWatermarkSettings = () => {
    localStorage.setItem("watermark.source", watermark.source);
    localStorage.setItem("watermark.text", watermark.text);
    localStorage.setItem("watermark.fontSize", String(watermark.fontSize));
    localStorage.setItem("watermark.color", watermark.color);
    localStorage.setItem("watermark.angle", String(watermark.angle));
    localStorage.setItem("watermark.rows", String(watermark.rows));
    localStorage.setItem("watermark.cols", String(watermark.cols));
    state.showPreferences = false;
  };

  return {
    watermark,
    showUpdateLog,
    showFeedbackForm,
    openPreferences,
    aiSettingsTarget,
    openAISettings,
    applyWatermarkSettings,
  };
}
