import {
  computed,
  onBeforeUnmount,
  onMounted,
  reactive,
  ref,
  watch,
} from "vue";

const storageKey = "onmyoji-flow.workspace-sidebar.v1";
const defaultWidth = 280;
const minWidth = 248;
const maxWidth = 440;
const defaultSplit = 50;
const minSplit = 20;
const maxSplit = 80;

type WorkspaceShelf = "teams" | "components" | "layers" | "ai";
interface SidebarLayout {
  shelf: WorkspaceShelf | null;
  presets: boolean;
  split: number;
}

function restore() {
  try {
    return JSON.parse(localStorage.getItem(storageKey) ?? "null");
  } catch {
    return null;
  }
}

/** Sidebar preferences belong to the browser, never to a shared drawing. */
export function useWorkspaceSidebar() {
  const saved = restore();
  const propertiesCollapsed = ref(saved?.propertiesCollapsed === true);
  const desktop = reactive<SidebarLayout>({
    shelf:
      saved?.shelf === null ||
      saved?.shelf === "components" ||
      saved?.shelf === "layers" ||
      saved?.shelf === "ai" ||
      saved?.shelf === "teams"
        ? saved.shelf
        : saved?.folded === true
          ? null
          : "teams",
    presets: saved?.presets === true,
    split: Number.isFinite(saved?.split)
      ? Math.min(maxSplit, Math.max(minSplit, Math.round(saved.split)))
      : defaultSplit,
  });
  const mobile = reactive<SidebarLayout>({
    shelf: null,
    presets: false,
    split: defaultSplit,
  });
  const preferred = ref<number>(
    Number.isFinite(saved?.width)
      ? Math.min(maxWidth, Math.max(minWidth, saved.width))
      : defaultWidth,
  );
  const viewport = ref(window.innerWidth);
  const drawer = computed(() => viewport.value < 720);
  const layout = computed(() => (drawer.value ? mobile : desktop));
  const shelf = computed(() => layout.value.shelf);
  const presets = computed(() => layout.value.presets);
  const split = computed(() => layout.value.split);
  const sidebarOpen = computed(() => shelf.value !== null || presets.value);
  const limit = computed(() => Math.min(maxWidth, viewport.value - 410));
  const width = computed(() =>
    drawer.value
      ? Math.min(320, viewport.value - 60)
      : Math.min(preferred.value, limit.value),
  );
  const dragging = ref(false);
  const splitting = ref(false);
  let start = 0;
  let left = 0;
  let splitDrag:
    | {
        layout: SidebarLayout;
        pointer: number;
        start: number;
        top: number;
        height: number;
      }
    | undefined;
  const measure = () => {
    viewport.value = window.innerWidth;
  };
  onMounted(() => window.addEventListener("resize", measure));
  onBeforeUnmount(() => window.removeEventListener("resize", measure));

  watch(drawer, () => {
    collapse(mobile);
    if (dragging.value) {
      preferred.value = start;
      dragging.value = false;
    }
    if (splitDrag) endSplit(false);
  });

  watch([preferred, desktop, propertiesCollapsed, dragging, splitting], () => {
    if (dragging.value || splitting.value) return;
    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify({
          width: preferred.value,
          propertiesCollapsed: propertiesCollapsed.value,
          ...desktop,
        }),
      );
    } catch {
      // Resizing still works when browser storage is unavailable.
    }
  });

  function collapse(target: SidebarLayout) {
    target.shelf = null;
    target.presets = false;
  }

  function resize(value: number) {
    preferred.value = Math.min(
      limit.value,
      Math.max(minWidth, Math.round(value)),
    );
  }
  function begin(event: PointerEvent) {
    if (event.button !== 0 || !event.isPrimary || drawer.value) return;
    const handle = event.currentTarget as HTMLElement;
    start = preferred.value;
    left = event.clientX - width.value;
    handle.setPointerCapture(event.pointerId);
    dragging.value = true;
  }
  function move(event: PointerEvent) {
    if (
      dragging.value &&
      (event.currentTarget as HTMLElement).hasPointerCapture(event.pointerId)
    )
      resize(event.clientX - left);
  }
  function finish(event: PointerEvent) {
    if (!dragging.value) return;
    dragging.value = false;
    if (event.type !== "pointerup" || event.clientX - left < minWidth / 2) {
      preferred.value = start;
      if (event.type === "pointerup") collapse(desktop);
    }
  }
  function keyboard(event: KeyboardEvent) {
    switch (event.key) {
      case "ArrowLeft":
        resize(width.value - 16);
        break;
      case "ArrowRight":
        resize(width.value + 16);
        break;
      case "Home":
        resize(minWidth);
        break;
      case "End":
        resize(limit.value);
        break;
      case "Enter":
        collapse(desktop);
        break;
      default:
        return;
    }
    event.preventDefault();
    event.stopPropagation();
  }

  function resizeSplit(target: SidebarLayout, value: number) {
    target.split = Math.min(maxSplit, Math.max(minSplit, Math.round(value)));
  }
  function beginSplit(event: PointerEvent) {
    if (splitDrag || event.button !== 0 || !event.isPrimary) return;
    const handle = event.currentTarget as HTMLElement;
    const bounds = handle.parentElement?.getBoundingClientRect();
    if (!bounds) return;
    const height = bounds.height - handle.offsetHeight;
    if (height <= 0) return;
    handle.setPointerCapture(event.pointerId);
    splitDrag = {
      layout: layout.value,
      pointer: event.pointerId,
      start: split.value,
      height,
      top: event.clientY - (height * split.value) / 100,
    };
    splitting.value = true;
  }
  function moveSplit(event: PointerEvent) {
    const handle = event.currentTarget as HTMLElement;
    if (!splitDrag || !handle.hasPointerCapture(event.pointerId)) return;
    const { layout, top, height } = splitDrag;
    resizeSplit(layout, ((event.clientY - top) / height) * 100);
  }
  function endSplit(commit: boolean) {
    if (!splitDrag) return;
    if (!commit) splitDrag.layout.split = splitDrag.start;
    splitDrag = undefined;
    splitting.value = false;
  }
  function finishSplit(event: PointerEvent) {
    if (splitDrag?.pointer !== event.pointerId) return;
    if (event.type === "pointerup") moveSplit(event);
    endSplit(event.type === "pointerup");
  }
  function keyboardSplit(event: KeyboardEvent) {
    switch (event.key) {
      case "ArrowUp":
        resizeSplit(layout.value, split.value - 5);
        break;
      case "ArrowDown":
        resizeSplit(layout.value, split.value + 5);
        break;
      case "Home":
        resizeSplit(layout.value, minSplit);
        break;
      case "End":
        resizeSplit(layout.value, maxSplit);
        break;
      default:
        return;
    }
    event.preventDefault();
    event.stopPropagation();
  }

  return {
    drawer,
    propertiesCollapsed,
    shelf,
    presets,
    sidebarOpen,
    width,
    minWidth,
    limit,
    dragging,
    begin,
    move,
    finish,
    keyboard,
    reset: () => resize(defaultWidth),
    selectShelf: (key: WorkspaceShelf) => (layout.value.shelf = key),
    toggleShelf: (key: WorkspaceShelf) => {
      layout.value.shelf = shelf.value === key ? null : key;
    },
    togglePresets: () => (layout.value.presets = !presets.value),
    closeDrawer: () => {
      if (drawer.value) collapse(mobile);
    },
    split,
    minSplit,
    maxSplit,
    splitting,
    beginSplit,
    moveSplit,
    finishSplit,
    keyboardSplit,
    resetSplit: () => resizeSplit(layout.value, defaultSplit),
  };
}
