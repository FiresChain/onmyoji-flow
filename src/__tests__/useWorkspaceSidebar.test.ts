import { mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defineComponent, nextTick } from "vue";
import { useWorkspaceSidebar } from "@/components/composables/useWorkspaceSidebar";

const storageKey = "onmyoji-flow.workspace-sidebar.v1";
const cleanup: (() => void)[] = [];

function mountSidebar() {
  let sidebar!: ReturnType<typeof useWorkspaceSidebar>;
  const wrapper = mount(
    defineComponent({
      setup() {
        sidebar = useWorkspaceSidebar();
        return () => null;
      },
    }),
  );
  cleanup.push(() => wrapper.unmount());
  return sidebar;
}

async function resizeViewport(width: number) {
  vi.stubGlobal("innerWidth", width);
  window.dispatchEvent(new Event("resize"));
  await nextTick();
}

describe("useWorkspaceSidebar", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal("innerWidth", 1280);
  });

  afterEach(() => {
    cleanup.splice(0).forEach((unmount) => unmount());
    vi.unstubAllGlobals();
  });

  it("opens and closes each area independently while tools are mutually exclusive", () => {
    const sidebar = mountSidebar();
    expect(sidebar.shelf.value).toBe("teams");
    expect(sidebar.presets.value).toBe(false);

    sidebar.togglePresets();
    sidebar.toggleShelf("layers");
    expect(sidebar.shelf.value).toBe("layers");
    expect(sidebar.presets.value).toBe(true);

    sidebar.toggleShelf("layers");
    expect(sidebar.shelf.value).toBeNull();
    expect(sidebar.sidebarOpen.value).toBe(true);

    sidebar.togglePresets();
    expect(sidebar.sidebarOpen.value).toBe(false);

    sidebar.toggleShelf("components");
    expect(sidebar.shelf.value).toBe("components");
    expect(sidebar.presets.value).toBe(false);
  });

  it("restores a previously folded sidebar and saves the new desktop layout", async () => {
    localStorage.setItem(
      storageKey,
      JSON.stringify({ folded: true, width: 370 }),
    );
    const sidebar = mountSidebar();
    expect(sidebar.sidebarOpen.value).toBe(false);
    expect(sidebar.width.value).toBe(370);

    sidebar.toggleShelf("components");
    sidebar.togglePresets();
    sidebar.keyboardSplit(new KeyboardEvent("keydown", { key: "ArrowDown" }));
    await nextTick();

    const restored = mountSidebar();
    expect(restored.width.value).toBe(370);
    expect(restored.shelf.value).toBe("components");
    expect(restored.presets.value).toBe(true);
    expect(restored.split.value).toBe(55);

    restored.keyboard(new KeyboardEvent("keydown", { key: "Enter" }));
    expect(restored.sidebarOpen.value).toBe(false);
    expect(restored.width.value).toBe(370);
  });

  it("dismisses both mobile areas without replacing desktop preferences", async () => {
    const sidebar = mountSidebar();
    sidebar.toggleShelf("layers");
    sidebar.togglePresets();
    sidebar.keyboardSplit(new KeyboardEvent("keydown", { key: "Home" }));
    await resizeViewport(390);

    expect(sidebar.drawer.value).toBe(true);
    expect(sidebar.sidebarOpen.value).toBe(false);
    sidebar.togglePresets();
    sidebar.toggleShelf("components");
    sidebar.keyboardSplit(new KeyboardEvent("keydown", { key: "End" }));
    sidebar.closeDrawer();
    expect(sidebar.sidebarOpen.value).toBe(false);

    await resizeViewport(1280);
    expect(sidebar.shelf.value).toBe("layers");
    expect(sidebar.presets.value).toBe(true);
    expect(sidebar.split.value).toBe(sidebar.minSplit);
  });

  it("keeps the right inspector preference independent of desktop tools and mobile drawers", async () => {
    localStorage.setItem(
      storageKey,
      JSON.stringify({ shelf: "layers", presets: true }),
    );
    const sidebar = mountSidebar();
    expect(sidebar.propertiesCollapsed.value).toBe(false);
    sidebar.propertiesCollapsed.value = true;
    await nextTick();
    expect(sidebar.shelf.value).toBe("layers");
    expect(sidebar.presets.value).toBe(true);
    await resizeViewport(390);
    sidebar.toggleShelf("components");
    sidebar.closeDrawer();
    await resizeViewport(1280);
    const restored = mountSidebar();
    expect(restored.propertiesCollapsed.value).toBe(true);
    expect(restored.shelf.value).toBe("layers");
    restored.propertiesCollapsed.value = false;
    await nextTick();
    expect(mountSidebar().propertiesCollapsed.value).toBe(false);
  });

  it("bounds pointer resizing and restores the previous split on cancellation", () => {
    const sidebar = mountSidebar();
    const parent = document.createElement("aside");
    const handle = document.createElement("div");
    parent.append(handle);
    Object.defineProperty(handle, "offsetHeight", { value: 10 });
    vi.spyOn(parent, "getBoundingClientRect").mockReturnValue(
      new DOMRect(50, 48, 280, 410),
    );
    handle.setPointerCapture = vi.fn();
    handle.hasPointerCapture = vi.fn(() => true);
    const pointer = (type: string, clientY: number) =>
      ({
        type,
        clientY,
        button: 0,
        currentTarget: handle,
        isPrimary: true,
        pointerId: 1,
      }) as unknown as PointerEvent;

    sidebar.beginSplit(pointer("pointerdown", 253));
    sidebar.moveSplit(pointer("pointermove", 293));
    expect(sidebar.split.value).toBe(60);
    sidebar.finishSplit(pointer("pointercancel", 293));
    expect(sidebar.split.value).toBe(50);

    sidebar.beginSplit(pointer("pointerdown", 253));
    sidebar.finishSplit(pointer("pointerup", 900));
    expect(sidebar.split.value).toBe(sidebar.maxSplit);
    sidebar.resetSplit();
    expect(sidebar.split.value).toBe(50);
  });
});
