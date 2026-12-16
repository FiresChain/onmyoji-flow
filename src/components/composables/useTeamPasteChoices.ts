import { reactive, shallowRef, watch } from "vue";

export type TeamPasteAction =
  | "convert"
  | "image"
  | "skip"
  | "restore"
  | "cancel";
export interface TeamPastePrompt {
  count: number;
  duplicates: number;
  hasImage: boolean;
  batch: boolean;
  title?: string;
  missing: number;
}

const storageKey = "onmyoji-flow.team-paste.v1";
function preferences() {
  let stored;
  try {
    stored = JSON.parse(localStorage.getItem(storageKey) ?? "null");
  } catch {
    /* Storage may be unavailable. */
  }
  return reactive<{
    mode: "auto" | "ask" | "image";
    repeat: "ask" | "convert" | "image";
  }>({
    mode:
      stored?.mode === "ask" || stored?.mode === "image" ? stored.mode : "auto",
    repeat:
      stored?.repeat === "convert" || stored?.repeat === "image"
        ? stored.repeat
        : "ask",
  });
}

export function useTeamPasteChoices() {
  const settings = preferences();
  const prompt = shallowRef<TeamPastePrompt>();
  let complete: ((action: TeamPasteAction) => void) | undefined;
  watch(settings, () => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(settings));
    } catch {
      /* Keep session preferences. */
    }
  });

  function answer(action: TeamPasteAction, remember = false) {
    const current = prompt.value;
    if (!current || !complete) return;
    if (
      remember &&
      !current.batch &&
      (action === "convert" || action === "image")
    ) {
      if (current.duplicates) settings.repeat = action;
      else settings.mode = action === "convert" ? "auto" : "image";
    }
    complete(action);
  }

  function choose(
    info: TeamPastePrompt,
    clipboard: boolean,
    signal: AbortSignal,
  ): Promise<TeamPasteAction> {
    if (signal.aborted) return Promise.resolve("cancel");
    const { duplicates, batch, hasImage } = info;
    if (!duplicates && (!clipboard || settings.mode !== "ask"))
      return Promise.resolve("convert");
    if (duplicates && !batch && !info.missing) {
      if (settings.repeat === "convert") return Promise.resolve("convert");
      if (settings.repeat === "image" && hasImage)
        return Promise.resolve("image");
    }
    return new Promise((resolve) => {
      const abort = () => answer("cancel");
      complete = (action) => {
        signal.removeEventListener("abort", abort);
        prompt.value = undefined;
        complete = undefined;
        resolve(action);
      };
      signal.addEventListener("abort", abort, { once: true });
      prompt.value = info;
    });
  }
  return { settings, prompt, answer, choose };
}

export type TeamPasteChoices = ReturnType<typeof useTeamPasteChoices>;
