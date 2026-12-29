import { computed, onBeforeUnmount, ref, shallowRef, watch } from "vue";

const storageKey = "onmyoji-flow.problems-height.v1";

export function useProblemPanelSize(standalone: () => boolean) {
  const dock = ref<HTMLElement>();
  const status = ref<HTMLElement>();
  const available = ref(0);
  const preferred = ref<number>();
  const drag = shallowRef<{
    handle: HTMLElement;
    pointer: number;
    startY: number;
    startHeight: number;
  }>();
  const preview = ref<number>();

  watch(
    [dock, standalone],
    ([element, persist], _, cleanup) => {
      const workspace = element?.parentElement;
      if (!workspace) return;
      if (persist) {
        try {
          const saved = Number(localStorage.getItem(storageKey));
          if (Number.isFinite(saved) && saved > 0) preferred.value = saved;
        } catch {
          // Storage is optional. Embedded editors keep an instance-local size.
        }
      }
      const measure = () => {
        available.value = Math.max(
          0,
          workspace.clientHeight -
            (persist ? 0 : (status.value?.offsetHeight ?? 0)),
        );
      };
      measure();
      if (typeof ResizeObserver === "undefined") return;
      const observer = new ResizeObserver(measure);
      observer.observe(workspace);
      if (!persist && status.value) observer.observe(status.value);
      cleanup(() => observer.disconnect());
    },
    { flush: "post" },
  );

  // Clamp the displayed height only. A short window or keyboard must not
  // overwrite a preference saved in a taller workspace.
  const max = computed(() => {
    const space = available.value;
    const reserved = Math.min(160, Math.ceil(space / 2));
    return Math.min(Math.floor(space * 0.7), space - reserved);
  });
  const min = computed(() => Math.min(112, max.value));
  const clamp = (size: number) =>
    Math.max(min.value, Math.min(max.value, Math.round(size)));
  const height = computed(() =>
    clamp(
      preview.value ??
        preferred.value ??
        Math.min(260, Math.max(144, available.value * 0.28)),
    ),
  );

  function save(value?: number) {
    preferred.value = value;
    if (!standalone()) return;
    try {
      if (value === undefined) localStorage.removeItem(storageKey);
      else localStorage.setItem(storageKey, String(value));
    } catch {
      // Keep the current size even if the browser rejects the write.
    }
  }

  function start(event: PointerEvent) {
    if (drag.value || event.button !== 0 || !event.isPrimary) return;
    const handle = event.currentTarget as HTMLElement;
    handle.focus({ preventScroll: true });
    handle.setPointerCapture(event.pointerId);
    window.addEventListener("blur", cancel);
    drag.value = {
      handle,
      pointer: event.pointerId,
      startY: event.clientY,
      startHeight: height.value,
    };
  }
  function move(event: PointerEvent) {
    const active = drag.value;
    if (active?.pointer !== event.pointerId) return;
    preview.value = clamp(active.startHeight + active.startY - event.clientY);
  }
  function cancel() {
    const active = drag.value;
    if (!active) return;
    window.removeEventListener("blur", cancel);
    drag.value = undefined;
    preview.value = undefined;
    if (active.handle.hasPointerCapture(active.pointer))
      active.handle.releasePointerCapture(active.pointer);
  }
  onBeforeUnmount(cancel);
  function finish(event: PointerEvent) {
    if (drag.value?.pointer !== event.pointerId) return;
    if (event.type === "pointerup" && event.clientY !== drag.value.startY) {
      move(event);
      save(height.value);
    }
    cancel();
  }
  function keyboard(event: KeyboardEvent) {
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    const sizes: Record<string, number> = {
      ArrowUp: height.value + 16,
      ArrowDown: height.value - 16,
      Home: min.value,
      End: max.value,
    };
    if (typeof sizes[event.key] !== "number" || drag.value) return;
    event.preventDefault();
    save(clamp(sizes[event.key]));
  }
  return {
    dock,
    status,
    height,
    min,
    max,
    drag,
    start,
    move,
    finish,
    cancel,
    keyboard,
    reset: () => save(),
  };
}
