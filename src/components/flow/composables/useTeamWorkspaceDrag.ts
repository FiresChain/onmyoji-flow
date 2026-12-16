import { onBeforeUnmount, shallowRef, type Ref } from "vue";
import type { WorkspaceRoot } from "@/components/flow/TeamWorkspaceTree.vue";
import type { TeamTransfer } from "@/types/dojo";

type Source = Pick<TeamTransfer, "fromRoot" | "entryId">;
type Destination = Omit<TeamTransfer, keyof Source>;

const dragType = "application/x-onmyoji-flow-team-move";

export function useTeamWorkspaceDrag(options: {
  frame: Ref<HTMLElement | null>;
  roots: () => WorkspaceRoot[];
  busy: () => boolean | undefined;
  expand: (destination: Destination) => void;
  transfer: (transfer: TeamTransfer) => void;
}) {
  const dragSource = shallowRef<Source>();
  const dropTarget = shallowRef<Destination>();
  let hoverTimer: number | undefined;
  let scrollFrame: number | undefined;
  let point: { x: number; y: number } | undefined;

  function findEntry(rootId: string, entryId: string) {
    return options
      .roots()
      .find((root) => root.id === rootId)
      ?.entries.find((entry) => entry.id === entryId && entry.managed);
  }

  function canTransfer({ fromRoot, entryId }: Source, target: Destination) {
    const { toRoot, role, anchorId } = target;
    const entry = findEntry(fromRoot, entryId);
    const root = options.roots().find(({ id }) => id === toRoot);
    if (options.busy() || !entry || !root) return false;
    if (role && !root.dojo) return false;
    if (role === "config" && !entry.canConfigure) return false;
    if (!anchorId) return true;
    if (fromRoot === toRoot && entryId === anchorId) return false;
    const anchor = findEntry(toRoot, anchorId);
    return !!anchor && (!root.dojo || (anchor.role ?? "battle") === role);
  }

  function move(source: Source, destination: Destination) {
    if (canTransfer(source, destination)) {
      options.transfer({ ...source, ...destination });
    }
  }

  function start(event: DragEvent, source: Source) {
    if (
      options.busy() ||
      !findEntry(source.fromRoot, source.entryId) ||
      !event.dataTransfer
    ) {
      event.preventDefault();
      return;
    }
    end();
    event.stopPropagation();
    // Only the marker leaves this instance. Source IDs and team data stay here.
    event.dataTransfer.clearData();
    event.dataTransfer.setData(dragType, "move");
    event.dataTransfer.effectAllowed = "move";
    dragSource.value = source;
  }

  function destinationAt(target: EventTarget | null, y: number) {
    if (!(target instanceof Element) || !options.frame.value?.contains(target))
      return;
    if (target.closest("input, textarea, select, [contenteditable]")) return;
    const toRoot =
      target.closest<HTMLElement>("[data-root-id]")?.dataset.rootId;
    if (!toRoot || !dragSource.value) return;
    const destination: Destination = { toRoot };
    const role =
      target.closest<HTMLElement>("[data-group-role]")?.dataset.groupRole;
    if (role === "config" || role === "battle") destination.role = role;
    const row = target.closest<HTMLElement>("[data-entry-id]");
    if (row?.dataset.entryId) {
      const bounds = row.getBoundingClientRect();
      destination.anchorId = row.dataset.entryId;
      destination.side =
        y < bounds.top + bounds.height / 2 ? "before" : "after";
    }
    if (canTransfer(dragSource.value, destination)) return destination;
  }

  function mark(destination: Destination | undefined) {
    const previous = dropTarget.value;
    if (
      previous?.toRoot === destination?.toRoot &&
      previous?.role === destination?.role &&
      previous?.anchorId === destination?.anchorId &&
      previous?.side === destination?.side
    )
      return;
    dropTarget.value = destination;
    window.clearTimeout(hoverTimer);
    if (destination && !destination.anchorId) {
      hoverTimer = window.setTimeout(() => options.expand(destination), 550);
    }
  }

  function scrollSpeed() {
    const frame = options.frame.value;
    if (!frame || !point) return 0;
    const { top, bottom, height } = frame.getBoundingClientRect();
    const edge = Math.min(40, height / 3);
    const distance = Math.min(point.y - top, bottom - point.y);
    if (distance < 0 || distance >= edge) return 0;
    const direction = point.y - top < bottom - point.y ? -1 : 1;
    return direction * Math.ceil(14 * (1 - distance / edge));
  }

  function scroll() {
    scrollFrame = undefined;
    const frame = options.frame.value;
    const speed = scrollSpeed();
    if (!frame || !point || !speed) return;
    const before = frame.scrollTop;
    frame.scrollTop += speed;
    if (frame.scrollTop === before) return;
    mark(destinationAt(document.elementFromPoint(point.x, point.y), point.y));
    scrollFrame = window.requestAnimationFrame(scroll);
  }

  function onOver(event: DragEvent) {
    const transfer = event.dataTransfer;
    if (!dragSource.value || !transfer?.types.includes(dragType)) return false;
    event.preventDefault();
    event.stopPropagation();
    const destination = destinationAt(event.target, event.clientY);
    transfer.dropEffect = destination ? "move" : "none";
    mark(destination);
    point = { x: event.clientX, y: event.clientY };
    if (scrollFrame === undefined && scrollSpeed()) {
      scrollFrame = window.requestAnimationFrame(scroll);
    }
    return true;
  }

  function clearTarget() {
    mark(undefined);
    if (scrollFrame !== undefined) window.cancelAnimationFrame(scrollFrame);
    scrollFrame = undefined;
    point = undefined;
  }

  function end() {
    clearTarget();
    dragSource.value = undefined;
  }

  function onDrop(event: DragEvent) {
    const source = dragSource.value;
    if (!source || !event.dataTransfer?.types.includes(dragType)) return false;
    event.preventDefault();
    event.stopPropagation();
    const destination = destinationAt(event.target, event.clientY);
    end();
    if (destination) move(source, destination);
    return true;
  }

  onBeforeUnmount(end);
  return {
    dragSource,
    dropTarget,
    canTransfer,
    move,
    start,
    end,
    onOver,
    onDrop,
    clearTarget,
  };
}
