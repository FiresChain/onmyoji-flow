import { ref, watch, type Ref } from "vue";
import { useLogicFlowScope, type LogicFlowScope } from "@/ts/useLogicFlow";

type CanvasSettingsState = {
  selectionEnabled: Ref<boolean>;
  snapGridEnabled: Ref<boolean>;
  snaplineEnabled: Ref<boolean>;
};

const canvasSettingsByScope = new Map<LogicFlowScope, CanvasSettingsState>();

const createCanvasSettingsState = (): CanvasSettingsState => ({
  selectionEnabled: ref(true),
  snapGridEnabled: ref(true),
  snaplineEnabled: ref(true),
});

const resolveScope = (scope?: LogicFlowScope): LogicFlowScope =>
  scope ?? useLogicFlowScope();

export function useCanvasSettings(scope?: LogicFlowScope) {
  const resolvedScope = resolveScope(scope);
  let state = canvasSettingsByScope.get(resolvedScope);
  if (!state) {
    state = createCanvasSettingsState();
    canvasSettingsByScope.set(resolvedScope, state);
  }
  return state;
}

export function destroyCanvasSettingsScope(scope?: LogicFlowScope) {
  canvasSettingsByScope.delete(resolveScope(scope));
}

// Invoked only from the standalone app after the editor has applied its defaults.
export function rememberCanvasSettings(scope: LogicFlowScope) {
  const key = "onmyoji-flow.canvas-settings.v1";
  const settings = useCanvasSettings(scope);
  const names = Object.keys(settings) as (keyof CanvasSettingsState)[];
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? "{}");
    for (const name of names)
      if (typeof saved?.[name] === "boolean")
        settings[name].value = saved[name];
  } catch {
    // Keep the live configuration when storage is unavailable or malformed.
  }
  return watch(
    () => Object.fromEntries(names.map((name) => [name, settings[name].value])),
    (value) => {
      try {
        localStorage.setItem(key, JSON.stringify(value));
      } catch {
        /* In-memory controls still work in private browsing. */
      }
    },
  );
}
