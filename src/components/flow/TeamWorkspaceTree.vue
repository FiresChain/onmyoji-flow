<script lang="ts">
export type WorkspaceRoot = {
  id: string;
  label: string;
  dojo: boolean;
  entries: {
    id: string;
    title: string;
    role?: "config" | "battle";
    filename?: string;
    configSize?: number;
    configGroup?: { id: string; title: string };
    canConfigure?: boolean;
    managed?: boolean;
    edited?: boolean;
    manual?: boolean;
    focusItem?: import("@/utils/guideLab/guideProject").GuideEntry["focusItem"];
  }[];
};
</script>

<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  reactive,
  ref,
  shallowRef,
  watch,
} from "vue";
import {
  ArrowDown,
  ArrowRight,
  Document,
  Folder,
  FolderOpened,
  Link,
  Plus,
  Tickets,
  Upload,
} from "@element-plus/icons-vue";
import { ElIcon } from "element-plus";
import { useTeamWorkspaceDrag } from "@/components/flow/composables/useTeamWorkspaceDrag";
import {
  textBuildGroup,
  skillGroup,
  configGroupRows,
} from "@/utils/guideLab/configGroups";
import type { TeamTransfer } from "@/types/dojo";
import { pastedTeamInputs } from "@/utils/teamCodeClipboard";
import type { LinkedRole } from "@/utils/linkedTeams";

type WorkspaceEntry = WorkspaceRoot["entries"][number];
type TreeRow = WorkspaceEntry & { range?: string; members?: WorkspaceEntry[] };
type ImportTarget = { rootId: string; role?: LinkedRole };
type ImportArgs = [
  rootId: string,
  role: LinkedRole | undefined,
  inputs: (File | string)[],
];
type MenuTarget = {
  root?: WorkspaceRoot;
  role?: LinkedRole;
  entry?: TreeRow;
};
type MenuAction = {
  key?: string;
  label: string;
  disabledReason?: string;
} & ({ run: () => void } | { submenu: MenuAction[] });
type MenuState = {
  label: string;
  actions: MenuAction[];
  x: number;
  y: number;
  parent?: MenuState;
};

const props = defineProps<{
  roots: WorkspaceRoot[];
  activeId: string;
  selectedEntryId?: string;
  pasteNew?: boolean;
  busy?: boolean;
  modeSwitchDisabledReason: (rootId: string) => string | undefined;
}>();
const emit = defineEmits<{
  "update:pasteNew": [value: boolean];
  activate: [rootId: string, entryId?: string];
  create: [dojo: boolean];
  edit: [rootId: string, entryId?: string];
  rename: [rootId: string, entryId: string | null, value: string];
  move: [rootId: string, entryId: string, offset: -1 | 1];
  role: [rootId: string, entryId: string, role: LinkedRole];
  transfer: [transfer: TeamTransfer];
  import: ImportArgs;
  "paste-inputs": ImportArgs;
  open: [rootId: string];
  "delete-root": [rootId: string];
  "switch-mode": [rootId: string];
  remove: [rootId: string, entryId: string];
}>();

const groupRoles: LinkedRole[] = ["battle", "config"];
const groupLabel = { config: "配置", battle: "翻牌" };
const roleLabel = { config: "配置码", battle: "翻牌码" };
const textEditor = "input, textarea, select, [contenteditable]";

const linked = ref(true);
const treeRootId = ref("");
const treeEntryId = ref("");
const highlightedRoot = computed(() =>
  props.pasteNew ? "" : treeRootId.value,
);
function deselectFile() {
  if (props.busy) return;
  treeContent.value?.focus({ preventScroll: true });
  emit("update:pasteNew", true);
}
const openRoots = reactive(new Set<string>());
const groupStates = reactive(new Map<string, boolean>());
const treeContent = ref<HTMLElement | null>(null);
const picker = ref<HTMLInputElement | null>(null);
const dragging = ref<ImportTarget>();
let pickerTarget: ImportTarget | undefined;

const workspaceDrag = useTeamWorkspaceDrag({
  frame: treeContent,
  roots: () => props.roots,
  busy: () => props.busy,
  expand: ({ toRoot, role }) => {
    openRoots.add(toRoot);
    if (role) groupStates.set(groupKey(toRoot, role), true);
  },
  start: () => {
    dragging.value = undefined;
    closeMenu();
  },
  transfer: (request) => {
    const row = configRows.value
      .get(request.fromRoot)
      ?.find((item) => item.id === request.entryId);
    emit(
      "transfer",
      row?.focusItem?.kind === "build"
        ? { ...request, buildGroup: true }
        : request,
    );
  },
});
const { dragSource, dropTarget } = workspaceDrag;

const menu = shallowRef<MenuState>();
const menuElement = ref<HTMLElement | null>(null);
let menuTrigger: HTMLElement | undefined;

const renaming = ref<{ rootId: string; entryId?: string; value: string }>();

function groups(root: WorkspaceRoot): (LinkedRole | undefined)[] {
  return root.dojo ? groupRoles : [undefined];
}

const configRows = computed(() => {
  const rows = new Map<string, TreeRow[]>();
  for (const root of props.roots) {
    if (!root.dojo) continue;
    const groups = configGroupRows(
      root.entries.filter((e) => e.role === "config"),
      (entry) => {
        const item = entry.focusItem;
        if (item?.kind === "build")
          return entry.configGroup ?? textBuildGroup(item.index);
        if (item?.kind === "onmyoji") return { ...skillGroup, master: true };
        return {
          id: "team:" + entry.id,
          title: entry.title,
          size: entry.configSize ?? 0,
        };
      },
    );
    rows.set(
      root.id,
      groups.map(({ title, range, items }) => ({
        ...items[0],
        title,
        range,
        members: items,
      })),
    );
  }
  return rows;
});

function groupEntries(root: WorkspaceRoot, role?: LinkedRole): TreeRow[] {
  if (!root.dojo) return root.entries;
  if (role === "config") return configRows.value.get(root.id) ?? [];
  return root.entries.filter((entry) => (entry.role ?? "battle") === role);
}

function selectedRow(root: WorkspaceRoot, entry: TreeRow) {
  return (
    root.id === highlightedRoot.value &&
    (entry.id === treeEntryId.value ||
      !!entry.members?.some((item) => item.id === treeEntryId.value))
  );
}

function groupKey(rootId: string, role: LinkedRole) {
  return JSON.stringify([rootId, role]);
}

function groupOpen(root: WorkspaceRoot, role: LinkedRole) {
  return groupStates.get(groupKey(root.id, role)) ?? root.entries.length === 0;
}

function toggleGroup(root: WorkspaceRoot, role: LinkedRole) {
  const open = !groupOpen(root, role);
  if (props.pasteNew || root.id !== props.activeId) activate(root);
  groupStates.set(groupKey(root.id, role), open);
}

function toggleRoot(root: WorkspaceRoot) {
  if (!openRoots.delete(root.id)) openRoots.add(root.id);
}

const activeRoot = computed(() =>
  props.roots.find((root) => root.id === props.activeId),
);
const activeEntry = computed(() =>
  activeRoot.value?.entries.find((entry) => entry.id === props.selectedEntryId),
);

function reveal(root: WorkspaceRoot, entry?: WorkspaceEntry) {
  treeRootId.value = root.id;
  treeEntryId.value = entry?.id ?? "";
  openRoots.add(root.id);
  if (root.dojo && entry)
    groupStates.set(groupKey(root.id, entry.role ?? "battle"), true);

  void nextTick(() => {
    const frame = treeContent.value;
    const row =
      frame?.querySelector("[data-entry-row].is-selected") ??
      frame?.querySelector("[data-root-row].is-current");
    if (!frame || !row) return;
    const bounds = frame.getBoundingClientRect();
    const target = row.getBoundingClientRect();
    if (target.top < bounds.top) frame.scrollTop += target.top - bounds.top;
    else if (target.bottom > bounds.bottom)
      frame.scrollTop += target.bottom - bounds.bottom;
  });
}

function followEditor() {
  if (linked.value && activeRoot.value)
    reveal(activeRoot.value, activeEntry.value);
}

watch(
  [
    () => activeRoot.value?.id,
    () => activeEntry.value?.id,
    () => activeEntry.value?.role,
    () => activeEntry.value?.focusItem?.index,
  ],
  followEditor,
  { immediate: true },
);

function toggleLinked() {
  linked.value = !linked.value;
  followEditor();
}

function activate(root: WorkspaceRoot, entry?: WorkspaceEntry) {
  if (props.busy) return;
  emit("update:pasteNew", false);
  reveal(
    root,
    entry ?? (root.id === props.activeId ? activeEntry.value : undefined),
  );
  if (entry) emit("activate", root.id, entry.id);
  else emit("activate", root.id);
}

function changeFiles(event: Event) {
  const input = event.currentTarget as HTMLInputElement;
  const files = Array.from(input.files ?? []);
  input.value = "";
  if (pickerTarget) sendImport(pickerTarget, files);
  pickerTarget = undefined;
}

function chooseImport(root: WorkspaceRoot, role?: LinkedRole) {
  if (props.busy) return;
  pickerTarget = { rootId: root.id, role };
  picker.value?.click();
}

function openRootAction(root: WorkspaceRoot) {
  if (props.busy) return;
  if (root.dojo) emit("edit", root.id);
  else chooseImport(root);
}

function openWorkspace() {
  if (!props.busy && activeRoot.value) emit("open", activeRoot.value.id);
}

function isTeamTextFile(file: File) {
  return /\.txt$/i.test(file.name);
}

function sendImport(
  target: ImportTarget,
  inputs: (File | string)[],
  source: "import" | "paste" = "import",
) {
  if (
    !props.busy &&
    inputs.length &&
    props.roots.some(({ id }) => id === target.rootId)
  ) {
    if (source === "paste")
      emit("paste-inputs", target.rootId, target.role, inputs);
    else emit("import", target.rootId, target.role, inputs);
  }
}

function transferTarget(event: Event): ImportTarget | undefined {
  const target = event.target;
  if (!(target instanceof Element)) return;
  const rootId =
    target.closest<HTMLElement>("[data-root-id]")?.dataset.rootId ??
    activeRoot.value?.id;
  const role =
    target.closest<HTMLElement>("[data-group-role]")?.dataset.groupRole;
  if (rootId)
    return {
      rootId,
      role:
        props.roots.find((r) => r.id === rootId)?.dojo &&
        (role === "config" || role === "battle")
          ? role
          : undefined,
    };
}

function onPaste(event: ClipboardEvent) {
  if (
    event.defaultPrevented ||
    (event.target instanceof Element && event.target.closest(textEditor))
  )
    return;
  if (!event.clipboardData) return;
  const focused = transferTarget(event);
  const target = focused?.role
    ? focused
    : activeRoot.value && { rootId: activeRoot.value.id };
  if (!target) return;
  const pasted = pastedTeamInputs(event.clipboardData);
  const inputs = pasted.length
    ? pasted
    : Array.from(event.clipboardData.files ?? []).filter(isTeamTextFile);
  if (!inputs.length) return;
  event.preventDefault();
  event.stopPropagation();
  sendImport(target, inputs, "paste");
}

function onDragOver(event: DragEvent) {
  const transfer = event.dataTransfer;
  if (!transfer?.types.includes("Files")) return;
  const target = transferTarget(event);
  if (!target) return;
  event.preventDefault();
  transfer.dropEffect = props.busy ? "none" : "copy";
  if (!props.busy) dragging.value = target;
}

function onDragLeave(event: DragEvent) {
  if (
    event.relatedTarget instanceof Node &&
    treeContent.value?.contains(event.relatedTarget)
  )
    return;
  dragging.value = undefined;
}

function onDrop(event: DragEvent) {
  dragging.value = undefined;
  const transfer = event.dataTransfer;
  const target = transferTarget(event);
  if (!transfer || !target || !transfer.files.length) return;
  event.preventDefault();
  event.stopPropagation();
  sendImport(
    target,
    Array.from(transfer.files).filter(
      (file) =>
        file.type.startsWith("image/") ||
        file.type === "" ||
        isTeamTextFile(file),
    ),
  );
}

function isDragging(root: WorkspaceRoot, role?: LinkedRole) {
  return dragging.value?.rootId === root.id && dragging.value.role === role;
}

function canEditEntry(entry: WorkspaceEntry) {
  return entry.managed || !!entry.focusItem;
}

function canDragEntry(entry: WorkspaceEntry) {
  return canEditEntry(entry) && entry.focusItem?.kind !== "onmyoji";
}

function pressEntry(
  event: PointerEvent,
  root: WorkspaceRoot,
  entry: WorkspaceEntry,
) {
  if (canDragEntry(entry)) {
    workspaceDrag.pressPointer(event, { fromRoot: root.id, entryId: entry.id });
  }
}

function isTeamDrop(rootId: string, role?: LinkedRole, entryId?: string) {
  return (
    dropTarget.value?.toRoot === rootId &&
    dropTarget.value.role === role &&
    dropTarget.value.anchorId === entryId
  );
}

function startRename(root: WorkspaceRoot, entry?: WorkspaceEntry) {
  if (props.busy) return;
  renaming.value = {
    rootId: root.id,
    entryId: entry?.id,
    value: entry?.title ?? root.label,
  };
  void nextTick(() => {
    const input = treeContent.value?.querySelector<HTMLInputElement>(
      ".workspace-tree-rename",
    );
    input?.focus();
    input?.select();
  });
}

function finishRename(save: boolean) {
  const edit = renaming.value;
  renaming.value = undefined;
  const value = edit?.value.trim();
  if (save && !props.busy && edit && value) {
    const root = props.roots.find((candidate) => candidate.id === edit.rootId);
    const original = edit.entryId
      ? root?.entries.find((entry) => entry.id === edit.entryId)?.title
      : root?.label;
    if (original !== undefined && value !== original) {
      emit("rename", edit.rootId, edit.entryId ?? null, value);
    }
  }
}

function createRoot(dojo: boolean) {
  if (!props.busy) emit("create", dojo);
}

function moveRowActions(
  root: WorkspaceRoot,
  role: LinkedRole | undefined,
  entry: TreeRow,
): MenuAction[] {
  const entries = groupEntries(root, role).filter(canDragEntry);
  const index = entries.indexOf(entry);
  if (index === -1) return [];
  return ([-1, 1] as const).flatMap((offset) => {
    const anchor = entries[index + offset];
    if (!anchor) return [];
    const source = { fromRoot: root.id, entryId: entry.id };
    const destination = {
      toRoot: root.id,
      role,
      anchorId: anchor.id,
      side: offset === -1 ? ("before" as const) : ("after" as const),
    };
    const mixed = entry.focusItem || anchor.focusItem;
    if (mixed && !workspaceDrag.canTransfer(source, destination)) return [];
    return [
      {
        label: offset === -1 ? "上移" : "下移",
        run: () =>
          mixed
            ? workspaceDrag.move(source, destination)
            : emit("move", root.id, entry.id, offset),
      },
    ];
  });
}

function menuActions({ root, role, entry }: MenuTarget): MenuAction[] {
  if (!root)
    return [
      { label: "新建空白画布", run: () => createRoot(false) },
      { label: "新建 PVP 画布", run: () => createRoot(true) },
    ];

  if (entry?.focusItem) {
    const kind = entry.focusItem.kind;
    const actions: MenuAction[] = [
      { label: "编辑阵容", run: () => emit("edit", root.id, entry.id) },
      ...moveRowActions(root, role, entry),
    ];
    if (entry.members) {
      const all = root.entries.filter((item) => item.focusItem?.kind === kind);
      if (all.length > 1) {
        const submenu = entry.members.map((member) => {
          const index = all.indexOf(member);
          const moves: MenuAction[] = [];
          for (const offset of [-1, 1] as const) {
            const neighbor = all[index + offset];
            if (neighbor)
              moves.push({
                label: offset === -1 ? "上移" : "下移",
                run: () =>
                  emit("transfer", {
                    fromRoot: root.id,
                    toRoot: root.id,
                    entryId: member.id,
                    role,
                    anchorId: neighbor.id,
                    side: offset === -1 ? "before" : "after",
                  }),
              });
          }
          return { key: member.id, label: member.title, submenu: moves };
        });
        actions.push({ label: "调整成员顺序", submenu });
      }
    }
    return actions;
  }
  const actions: MenuAction[] = [
    {
      label: role ? `导入${roleLabel[role]}…` : "导入阵容码…",
      run: () => chooseImport(root, role),
    },
  ];
  if (!entry && !role) {
    if (root.dojo)
      actions.unshift({ label: "编辑攻略", run: () => emit("edit", root.id) });
    actions.push(
      { label: "重命名画布", run: () => startRename(root) },
      { label: "删除画布", run: () => emit("delete-root", root.id) },
      {
        label: root.dojo ? "切换为常规" : "切换为 PVP",
        disabledReason: props.modeSwitchDisabledReason(root.id),
        run: () => emit("switch-mode", root.id),
      },
    );
  } else if (entry) {
    if (entry.managed) {
      actions.unshift({
        label: "编辑阵容",
        run: () => emit("edit", root.id, entry.id),
      });
      const destinations = moveMenuActions(root, entry);
      if (destinations.length)
        actions.push({ label: "移动到", submenu: destinations });
    }
    actions.push({
      label: "重命名阵容",
      run: () => startRename(root, entry),
    });
    actions.push(...moveRowActions(root, role, entry));
    const nextRole = role === "config" ? "battle" : "config";
    if (role && (nextRole === "battle" || entry.canConfigure)) {
      actions.push({
        label: `移至${roleLabel[nextRole]}`,
        run: () => emit("role", root.id, entry.id, nextRole),
      });
    }
    actions.push({
      label: "移除阵容",
      run: () => emit("remove", root.id, entry.id),
    });
  }
  return actions;
}

function showMenu(event: MouseEvent, target: MenuTarget = {}) {
  if (event.type === "contextmenu" && workspaceDrag.suppressContextMenu(event))
    return;
  if (
    event.type === "contextmenu" &&
    event.target instanceof Element &&
    event.target.closest(textEditor)
  )
    return;
  if (event.type === "contextmenu") workspaceDrag.end();
  event.preventDefault();
  event.stopPropagation();
  const origin = event.currentTarget as HTMLElement;
  const trigger =
    (event.target instanceof Element ? event.target.closest("button") : null) ??
    origin.querySelector<HTMLButtonElement>(".workspace-tree-label") ??
    origin.querySelector<HTMLButtonElement>("button");
  const point =
    event.type === "contextmenu" && (event.clientX || event.clientY)
      ? event
      : undefined;
  showActions(target, trigger ?? origin, point);
}

function showActions(
  target: MenuTarget,
  trigger: HTMLElement,
  point?: { clientX: number; clientY: number },
) {
  if (props.busy) return;
  const actions = menuActions(target);
  if (!actions.length) return;
  menuTrigger = trigger;
  const rect = trigger.getBoundingClientRect();
  void openMenu({
    label: "画布与阵容操作",
    actions,
    x: point?.clientX ?? rect.left,
    y: point?.clientY ?? rect.bottom + 3,
  });
}

function pressMenu(event: TouchEvent, target: MenuTarget) {
  const trigger = event.currentTarget as HTMLElement;
  const { root, entry } = target;
  if (entry && !canEditEntry(entry)) return;
  const source =
    root && entry && canDragEntry(entry)
      ? { fromRoot: root.id, entryId: entry.id }
      : undefined;
  workspaceDrag.pressTouch(event, source, (point) =>
    showActions(target, trigger, point),
  );
}

function onRowKey(event: KeyboardEvent, target: MenuTarget) {
  if (props.busy) return;
  const { root, entry } = target;
  if (entry && !canEditEntry(entry)) return;
  if (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")) {
    event.preventDefault();
    event.stopPropagation();
    showActions(target, event.currentTarget as HTMLElement);
  } else if (
    event.key === "F2" &&
    root &&
    (entry ? canEditEntry(entry) : root.dojo && !target.role)
  ) {
    event.preventDefault();
    event.stopPropagation();
    if (entry) emit("edit", root.id, entry.id);
    else emit("edit", root.id);
  }
}

function moveMenuActions(
  root: WorkspaceRoot,
  entry: WorkspaceEntry,
): MenuAction[] {
  const source = { fromRoot: root.id, entryId: entry.id };
  return props.roots.flatMap((target, index) => {
    const name = props.roots.some(
      (other) => other.id !== target.id && other.label === target.label,
    )
      ? `${target.label}（标签 ${index + 1}）`
      : target.label;
    return groups(target).flatMap((role) => {
      const destination = role
        ? { toRoot: target.id, role }
        : { toRoot: target.id };
      if (!workspaceDrag.canTransfer(source, destination)) return [];
      const location = role
        ? roleLabel[role]
        : target.id === root.id
          ? "末尾"
          : "";
      return [
        {
          key: groupKey(target.id, role ?? "battle"),
          label: location ? `${name} · ${location}` : name,
          run: () => workspaceDrag.move(source, destination),
        },
      ];
    });
  });
}

async function openMenu(current: MenuState) {
  menu.value = current;

  await nextTick();
  const element = menuElement.value;
  if (!element || menu.value !== current) return;
  menu.value = {
    ...current,
    x: Math.max(
      6,
      Math.min(current.x, window.innerWidth - element.offsetWidth - 6),
    ),
    y: Math.max(
      6,
      Math.min(current.y, window.innerHeight - element.offsetHeight - 6),
    ),
  };
  element.querySelector<HTMLButtonElement>("button")?.focus();
}

function closeMenu(restoreFocus = false) {
  if (restoreFocus) menuTrigger?.focus();
  menuTrigger = undefined;
  menu.value = undefined;
}

function onOutsidePointer(event: PointerEvent) {
  if (
    menu.value &&
    event.target instanceof Node &&
    !menuElement.value?.contains(event.target)
  ) {
    closeMenu();
  }
}

function onMenuKey(event: KeyboardEvent) {
  if (event.key === "Escape" || event.key === "Tab") {
    closeMenu(true);
    if (event.key === "Escape") event.preventDefault();
    return;
  }
  if (event.key === "ArrowLeft" && menu.value?.parent) {
    event.preventDefault();
    void openMenu(menu.value.parent);
    return;
  }
  if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
  const buttons = Array.from(
    menuElement.value?.querySelectorAll("button") ?? [],
  );
  if (!buttons.length) return;
  event.preventDefault();
  const index = buttons.findIndex(
    (button) => button === document.activeElement,
  );
  const next =
    event.key === "ArrowDown"
      ? (index + 1) % buttons.length
      : event.key === "ArrowUp"
        ? (index + buttons.length - 1) % buttons.length
        : event.key === "Home"
          ? 0
          : buttons.length - 1;
  buttons[next]?.focus();
}

function runMenuAction(action: MenuAction) {
  if (props.busy || action.disabledReason) return;
  if ("submenu" in action && menu.value) {
    void openMenu({
      ...menu.value,
      label: action.label,
      actions: action.submenu,
      parent: menu.value,
    });
    return;
  }
  closeMenu(true);
  if ("run" in action) action.run();
}

function onWindowResize() {
  closeMenu();
}

watch(
  () => props.busy,
  (busy) => {
    if (busy) {
      closeMenu();
      dragging.value = undefined;
      workspaceDrag.end();
    }
  },
);

onMounted(() => {
  window.addEventListener("pointerdown", onOutsidePointer);
  window.addEventListener("resize", onWindowResize);
});
onBeforeUnmount(() => {
  window.removeEventListener("pointerdown", onOutsidePointer);
  window.removeEventListener("resize", onWindowResize);
});
</script>

<template>
  <section class="team-workspace-tree" @paste="onPaste">
    <header class="workspace-tree-header" @contextmenu="showMenu($event)">
      <h2>阵容工作区</h2>
      <button
        type="button"
        class="workspace-tree-icon"
        aria-label="新建画布"
        title="新建画布"
        aria-haspopup="menu"
        :disabled="busy"
        @click="showMenu($event)"
      >
        <ElIcon><Plus /></ElIcon>
      </button>
      <button
        type="button"
        class="workspace-tree-icon"
        aria-label="导入阵容码"
        title="导入阵容码"
        :disabled="busy || !activeRoot"
        @click="activeRoot && chooseImport(activeRoot)"
      >
        <ElIcon><Upload /></ElIcon>
      </button>
      <button
        type="button"
        class="workspace-tree-icon"
        aria-label="导入工作区 JSON"
        title="导入工作区 JSON"
        :disabled="busy || !activeRoot"
        @click="openWorkspace"
      >
        <ElIcon><FolderOpened /></ElIcon>
      </button>
      <button
        type="button"
        class="workspace-tree-icon"
        :aria-pressed="linked"
        aria-label="Link with Editor"
        title="与编辑器联动（Link with Editor）"
        @click="toggleLinked"
      >
        <ElIcon><Link /></ElIcon>
      </button>
    </header>
    <nav
      ref="treeContent"
      class="workspace-tree-content"
      aria-label="画布与阵容"
      tabindex="0"
      @pointerdown.capture="workspaceDrag.allowClick"
      @click.capture="workspaceDrag.suppressClick"
      @dblclick.capture="workspaceDrag.suppressClick"
      @click.self="deselectFile"
      @keydown.enter.self.prevent="deselectFile"
      @keydown.esc="emit('update:pasteNew', false)"
      :aria-busy="busy || undefined"
      @dragover="onDragOver"
      @dragleave="onDragLeave"
      @drop="onDrop"
      @dragstart.prevent
      @contextmenu.self="showMenu($event)"
    >
      <section
        v-for="root in roots"
        :key="root.id"
        :data-root-id="root.id"
        @contextmenu="showMenu($event, { root })"
      >
        <div
          data-root-row
          class="workspace-tree-row workspace-tree-root"
          :class="{
            'is-current': root.id === highlightedRoot,
            'is-dragging': isDragging(root),
            'is-team-drop': isTeamDrop(root.id),
          }"
        >
          <button
            class="workspace-tree-icon workspace-tree-chevron"
            type="button"
            :aria-label="
              (openRoots.has(root.id) ? '折叠' : '展开') + root.label
            "
            :aria-expanded="openRoots.has(root.id)"
            @click="toggleRoot(root)"
          >
            <ElIcon
              ><component :is="openRoots.has(root.id) ? ArrowDown : ArrowRight"
            /></ElIcon>
          </button>
          <input
            v-if="renaming && renaming.rootId === root.id && !renaming.entryId"
            v-model="renaming.value"
            class="workspace-tree-rename"
            aria-label="画布名称"
            maxlength="50"
            @blur="finishRename(true)"
            @keydown.enter.stop.prevent="finishRename(true)"
            @keydown.esc.stop.prevent="finishRename(false)"
          />
          <button
            v-else
            class="workspace-tree-label"
            type="button"
            :aria-current="root.id === highlightedRoot ? 'true' : undefined"
            aria-haspopup="menu"
            :title="root.label"
            @touchstart.passive="pressMenu($event, { root })"
            @click="$event.detail < 2 && activate(root)"
            @dblclick="openRootAction(root)"
            @keydown="onRowKey($event, { root })"
          >
            <ElIcon><Document /></ElIcon>
            <span class="workspace-tree-name">{{ root.label }}</span>
            <small v-if="root.dojo" class="workspace-tree-badge">PVP</small>
          </button>
        </div>
        <div v-if="openRoots.has(root.id)" class="workspace-tree-branch">
          <button
            v-if="!root.entries.length"
            class="workspace-tree-empty"
            type="button"
            title="双击导入阵容码"
            aria-label="导入阵容码或二维码"
            aria-haspopup="menu"
            :disabled="busy"
            @touchstart.passive="pressMenu($event, { root })"
            @keydown="onRowKey($event, { root })"
            @click="$event.detail === 0 && chooseImport(root)"
            @dblclick="chooseImport(root)"
          >
            粘贴阵容码或二维码
          </button>
          <template v-if="root.dojo || root.entries.length">
            <div
              v-for="role in groups(root)"
              :key="role ?? 'normal'"
              :data-group-role="role"
              class="workspace-tree-group"
              :class="{ 'is-dragging': role && isDragging(root, role) }"
              @contextmenu="role && showMenu($event, { root, role })"
            >
              <div
                v-if="role"
                data-group-row
                class="workspace-tree-row workspace-tree-folder"
                :class="{ 'is-team-drop': isTeamDrop(root.id, role) }"
              >
                <button
                  class="workspace-tree-label"
                  type="button"
                  :aria-expanded="groupOpen(root, role)"
                  aria-haspopup="menu"
                  @touchstart.passive="pressMenu($event, { root, role })"
                  @keydown="onRowKey($event, { root, role })"
                  @click="$event.detail < 2 && toggleGroup(root, role)"
                  @dblclick="chooseImport(root, role)"
                >
                  <ElIcon class="workspace-tree-chevron"
                    ><component
                      :is="groupOpen(root, role) ? ArrowDown : ArrowRight"
                  /></ElIcon>
                  <ElIcon><Folder /></ElIcon>
                  <span class="workspace-tree-name">{{
                    groupLabel[role]
                  }}</span>
                  <small class="workspace-tree-badge">{{
                    groupEntries(root, role).length
                  }}</small>
                </button>
              </div>
              <div
                v-if="!role || groupOpen(root, role)"
                :class="{ 'workspace-tree-branch': role }"
              >
                <div
                  v-for="entry in groupEntries(root, role)"
                  :key="entry.id"
                  data-entry-row
                  :data-entry-id="entry.id"
                  class="workspace-tree-row workspace-tree-entry"
                  :class="{
                    'is-selected': selectedRow(root, entry),
                    'is-team-drag-source':
                      dragSource?.fromRoot === root.id &&
                      dragSource.entryId === entry.id,
                  }"
                  :data-team-drop-side="
                    isTeamDrop(root.id, role, entry.id)
                      ? dropTarget?.side
                      : undefined
                  "
                  @contextmenu.stop="
                    canEditEntry(entry) &&
                    showMenu($event, { root, role, entry })
                  "
                >
                  <input
                    v-if="
                      renaming &&
                      renaming.rootId === root.id &&
                      renaming.entryId === entry.id
                    "
                    v-model="renaming.value"
                    class="workspace-tree-rename"
                    aria-label="阵容名称"
                    maxlength="50"
                    @blur="finishRename(true)"
                    @keydown.enter.stop.prevent="finishRename(true)"
                    @keydown.esc.stop.prevent="finishRename(false)"
                  />
                  <button
                    v-else
                    class="workspace-tree-label"
                    type="button"
                    :aria-current="
                      selectedRow(root, entry) ? 'true' : undefined
                    "
                    :title="entry.filename || entry.title"
                    :aria-haspopup="canEditEntry(entry) ? 'menu' : undefined"
                    @pointerdown="pressEntry($event, root, entry)"
                    @touchstart.passive="
                      pressMenu($event, { root, role, entry })
                    "
                    @keydown="onRowKey($event, { root, role, entry })"
                    @click="activate(root, entry)"
                    @dblclick="
                      canEditEntry(entry) &&
                      !busy &&
                      emit('edit', root.id, entry.id)
                    "
                  >
                    <ElIcon><Tickets /></ElIcon>
                    <span class="workspace-tree-name">{{ entry.title }}</span>
                    <small
                      v-if="entry.range"
                      class="workspace-tree-badge"
                      aria-hidden="true"
                      >{{ entry.range }}</small
                    >
                    <small
                      v-if="entry.edited"
                      class="workspace-tree-badge"
                      :title="
                        entry.manual
                          ? '手动创建的阵容'
                          : '内容已修改，原二维码已隐藏'
                      "
                      >{{ entry.manual ? "手动" : "已改" }}</small
                    >
                  </button>
                </div>
              </div>
            </div>
          </template>
        </div>
      </section>
      <div v-if="pasteNew" class="new-paste-hint" role="status">
        粘贴将新建画布
      </div>
    </nav>
    <input
      ref="picker"
      type="file"
      accept="image/*,.txt"
      multiple
      hidden
      @change="changeFiles"
    />
    <Teleport to="body">
      <div
        v-if="menu"
        ref="menuElement"
        class="workspace-tree-menu"
        role="menu"
        :aria-label="menu.label"
        :style="{ left: menu.x + 'px', top: menu.y + 'px' }"
        @keydown="onMenuKey"
        @paste="onPaste"
        @contextmenu.prevent
      >
        <button
          v-for="action in menu.actions"
          :key="action.key ?? action.label"
          type="button"
          role="menuitem"
          tabindex="-1"
          :aria-label="action.label"
          :aria-haspopup="'submenu' in action ? 'menu' : undefined"
          :aria-disabled="action.disabledReason ? true : undefined"
          :aria-description="action.disabledReason"
          @click="runMenuAction(action)"
        >
          <span>{{ action.label }}</span>
          <small v-if="action.disabledReason" aria-hidden="true">
            {{ action.disabledReason }}
          </small>
        </button>
      </div>
    </Teleport>
  </section>
</template>

<style scoped>
.team-workspace-tree {
  display: flex;
  flex: 1 1 auto;
  min-width: 0;
  min-height: 0;
  flex-direction: column;
  background: var(--el-bg-color);
  color: var(--el-text-color-primary);
  font-size: var(--flow-text, 13px);
}

.workspace-tree-header {
  box-sizing: border-box;
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 4px;
  min-height: var(--flow-panel-head, 40px);
  padding-inline: 12px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.workspace-tree-header h2 {
  flex: 1;
  min-width: 0;
  margin: 0;
  font-size: var(--flow-heading, 14px);
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.workspace-tree-content {
  flex: 1 1 auto;
  min-height: 0;
  overflow: auto;
  padding: 8px 12px 12px;
}

.workspace-tree-content:focus-visible {
  outline: 1px solid var(--el-color-primary);
  outline-offset: -1px;
}

.new-paste-hint {
  pointer-events: none;
  color: var(--el-color-primary);
  font-size: var(--flow-small, 12px);
  padding: 8px 12px;
  text-align: center;
  margin-top: 8px;
  background: var(--el-color-primary-light-9);
  border: 1px dashed var(--el-color-primary-light-5);
  border-radius: var(--flow-radius, 5px);
}

.workspace-tree-row {
  position: relative;
  display: flex;
  align-items: center;
  gap: 2px;
  min-height: var(--flow-control, 28px);
  border-radius: var(--flow-radius, 5px);
}

.workspace-tree-icon,
.workspace-tree-label,
.workspace-tree-empty {
  color: inherit;
  font: inherit;
  border: 0;
  border-radius: var(--flow-radius, 5px);
  background: transparent;
  cursor: pointer;
}

.workspace-tree-icon {
  display: inline-grid;
  flex-shrink: 0;
  place-items: center;
  width: 24px;
  height: var(--flow-control, 28px);
  padding: 0;
  color: var(--el-text-color-secondary);
}

.workspace-tree-header .workspace-tree-icon {
  width: var(--flow-control, 28px);
  font-size: 15px;
}

.workspace-tree-chevron {
  width: 16px;
  color: var(--el-text-color-secondary);
}

.workspace-tree-label {
  display: flex;
  flex: 1 1 auto;
  align-items: center;
  gap: 4px;
  min-width: 0;
  min-height: var(--flow-control, 28px);
  padding: 0 4px;
  text-align: left;
}

.workspace-tree-root .workspace-tree-label,
.workspace-tree-folder .workspace-tree-label {
  font-weight: 600;
}

.workspace-tree-label > .el-icon {
  flex-shrink: 0;
  color: var(--el-text-color-secondary);
}

.workspace-tree-row:is(.is-current, .is-selected)
  .workspace-tree-label
  > .el-icon {
  color: inherit;
}

.workspace-tree-entry .workspace-tree-label {
  padding-inline: 8px 4px;
}

.workspace-tree-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.workspace-tree-badge {
  flex-shrink: 0;
  padding-inline: 4px;
  color: var(--el-text-color-secondary);
  font-size: var(--flow-small, 12px);
  font-weight: 400;
}

.workspace-tree-branch {
  margin-inline-start: 8px;
  padding-inline-start: 8px;
  border-inline-start: 1px solid var(--el-border-color-lighter);
}

.workspace-tree-row:hover,
.workspace-tree-icon:where(:hover:enabled) {
  background: var(--el-fill-color-light);
}

.workspace-tree-row.is-current,
.workspace-tree-row.is-selected,
.workspace-tree-icon[aria-pressed="true"] {
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
}

.workspace-tree-row.is-selected {
  box-shadow: inset 2px 0 var(--el-color-primary);
}

.workspace-tree-row.is-dragging,
.workspace-tree-group.is-dragging,
.workspace-tree-row.is-team-drop {
  border-radius: var(--flow-radius, 5px);
  background: var(--el-color-primary-light-9);
  outline: 1px dashed var(--el-color-primary);
  outline-offset: -1px;
}

.workspace-tree-row [aria-haspopup="menu"],
.workspace-tree-empty {
  touch-action: manipulation;
  user-select: none;
  -webkit-touch-callout: none;
}

.workspace-tree-row.is-team-drag-source {
  opacity: 0.5;
}

.workspace-tree-content:has(.is-team-drag-source),
.workspace-tree-content:has(.is-team-drag-source) button {
  cursor: grabbing;
}

.workspace-tree-row[data-team-drop-side]::after {
  position: absolute;
  z-index: 1;
  inset-inline: 0;
  height: 2px;
  border-radius: 1px;
  background: var(--el-color-primary);
  content: "";
  pointer-events: none;
}

.workspace-tree-row[data-team-drop-side="before"]::after {
  top: 0;
}

.workspace-tree-row[data-team-drop-side="after"]::after {
  bottom: 0;
}

.workspace-tree-rename {
  box-sizing: border-box;
  flex: 1 1 auto;
  min-width: 0;
  min-height: var(--flow-control, 28px);
  padding-inline: 8px;
  border: 1px solid var(--el-color-primary);
  border-radius: var(--flow-radius, 5px);
  background: var(--el-bg-color);
  color: var(--el-text-color-primary);
  font: inherit;
}

.workspace-tree-empty {
  display: block;
  width: 100%;
  padding: 6px 8px;
  text-align: left;
  color: var(--el-text-color-secondary);
  font-size: var(--flow-small, 12px);
}

.workspace-tree-empty:hover:enabled {
  background: var(--el-fill-color-light);
}

.team-workspace-tree button:disabled {
  color: var(--el-text-color-disabled);
  opacity: 0.7;
  cursor: not-allowed;
}

.team-workspace-tree button:focus-visible,
.workspace-tree-rename:focus-visible,
.workspace-tree-menu button:focus-visible {
  outline: 1px solid var(--el-color-primary);
  outline-offset: -1px;
}

.workspace-tree-menu {
  position: fixed;
  z-index: 3000;
  display: grid;
  gap: 2px;
  min-width: 136px;
  max-width: calc(100vw - 12px);
  max-height: min(55vh, 360px);
  overflow: auto;
  padding: 4px;
  border: 1px solid var(--el-border-color-light);
  border-radius: 6px;
  background: var(--el-bg-color-overlay);
  box-shadow: var(--el-box-shadow-light);
  color: var(--el-text-color-primary);
  font-size: var(--flow-text, 13px);
}

.workspace-tree-menu button {
  min-height: var(--flow-control, 28px);
  padding: 4px 8px;
  border: 0;
  border-radius: var(--flow-radius, 5px);
  color: inherit;
  text-align: left;
  font: inherit;
  background: transparent;
  cursor: pointer;
}

.workspace-tree-menu button:hover,
.workspace-tree-menu button:focus-visible {
  background: var(--el-color-primary-light-9);
}

.workspace-tree-menu button[aria-disabled="true"] {
  color: var(--el-text-color-secondary);
  cursor: not-allowed;
}

.workspace-tree-menu small {
  display: block;
  font-size: var(--flow-small, 12px);
}

@media (pointer: coarse) {
  .workspace-tree-icon {
    min-width: 28px;
    min-height: 32px;
  }

  .workspace-tree-label {
    min-height: 34px;
  }
}
</style>
