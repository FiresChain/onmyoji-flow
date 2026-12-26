import { onBeforeUnmount, onMounted, reactive, shallowRef, ref } from "vue";
import type {
  ContentKind,
  ContentLibrary,
  LongContent,
} from "@/types/longContent";
import type { DojoProject } from "@/types/dojo";
import { useGlobalMessage } from "@/ts/useGlobalMessage";
import { currentLongContent, withContentDefaults } from "@/utils/longContent";
import {
  readContentLibrary,
  saveContentLibrary,
  sameLibrary,
  matchesCanvasContent,
} from "@/utils/longContentLibrary";

export function useLongContent(
  readCurrent: () => ReturnType<typeof currentLongContent>,
  applyToCanvas: (items: LongContent[]) => void,
  canvasId: () => string | undefined,
) {
  const { showMessage } = useGlobalMessage();
  const library = shallowRef<ContentLibrary>({ items: [], defaults: {} });
  const current = shallowRef<ReturnType<typeof currentLongContent>>();
  const busy = ref(false);
  let request = 0;

  async function refresh() {
    if (busy.value) return;
    const id = ++request;
    try {
      const data = await readContentLibrary();
      if (id === request) library.value = data;
    } catch {
      // Keep the last good library. Saving still checks the stored version.
    }
  }
  const refreshOnFocus = () => void refresh();
  onMounted(() => {
    refreshOnFocus();
    window.addEventListener("focus", refreshOnFocus);
  });
  onBeforeUnmount(() => window.removeEventListener("focus", refreshOnFocus));

  function apply(...items: LongContent[]) {
    try {
      applyToCanvas(items);
      current.value = readCurrent();
      return true;
    } catch (error) {
      showMessage(
        "error",
        error instanceof Error ? error.message : "应用常用内容失败",
      );
      return false;
    }
  }

  function open() {
    current.value = canvasId() ? readCurrent() : undefined;
  }

  async function edit() {
    const target = canvasId();
    open();
    const live = current.value;
    await refresh();
    const original = library.value;
    const draft = reactive({
      library: {
        items: original.items.map((item) => ({ ...item })),
        defaults: { ...original.defaults },
      },
      current: live,
      selected: {} as Partial<Record<ContentKind, string>>,
      apply: { author: false, cover: false },
      uploading: false,
      local: {} as Partial<Record<ContentKind, LongContent & { id: string }>>,
    });
    for (const kind of ["author", "cover"] as const) {
      const item = live?.[kind];
      const match =
        item &&
        original.items.find((saved) => matchesCanvasContent(saved, item));
      if (
        kind === "cover" &&
        (live?.followTheme || (!live && !original.defaults.cover))
      )
        continue;
      if (item && !match) {
        draft.local[kind] = { ...item, id: "canvas" };
        draft.selected[kind] = "canvas";
      } else {
        draft.selected[kind] =
          match?.id ??
          original.defaults[kind] ??
          original.items.find((saved) => saved.kind === kind)?.id;
      }
    }
    function chosen(kind: ContentKind) {
      if (draft.selected[kind] === "canvas") return draft.local[kind];
      return draft.library.items.find(
        (item) => item.kind === kind && item.id === draft.selected[kind],
      );
    }
    async function save() {
      if (
        draft.library.items.some(
          (item) =>
            item.kind === "author" &&
            !item.name.trim() &&
            !item.bio.trim() &&
            !item.avatar,
        )
      ) {
        showMessage("warning", "请填写作者信息或移除空白作者。");
        return false;
      }
      const items: LongContent[] = [];
      for (const kind of ["author", "cover"] as const) {
        if (!draft.apply[kind]) continue;
        const item = chosen(kind);
        if (item) items.push(item);
        else if (kind === "cover") items.push({ kind, url: "" });
      }
      try {
        if (items.length && (!target || target !== canvasId()))
          throw new Error("当前画布已改变，请重新打开设置。");
        if (!sameLibrary(original, draft.library)) {
          ++request;
          busy.value = true;
          library.value = await saveContentLibrary(original, draft.library);
        }
        if (!items.length) return true;
        if (target !== canvasId())
          throw new Error("当前画布已改变，未应用常用内容。");
        return apply(...items);
      } catch (error) {
        showMessage(
          "error",
          error instanceof Error && error.name === "Error"
            ? error.message
            : "常用内容保存失败，请检查浏览器存储。",
        );
        return false;
      } finally {
        busy.value = false;
      }
    }
    return { draft, chosen, save };
  }

  return reactive({
    library,
    current,
    apply,
    open,
    edit,
    newProject(project: DojoProject) {
      return withContentDefaults(
        project.layout === "dojo"
          ? { ...project, longEdition: "article" }
          : project,
        library.value,
      );
    },
  });
}
export type LongContentController = ReturnType<typeof useLongContent>;
export type ContentSettings = Awaited<
  ReturnType<LongContentController["edit"]>
>;
