import { onBeforeUnmount, shallowRef, type Ref } from "vue";
import type { WorkspaceRoot } from "@/components/flow/TeamWorkspaceTree.vue";
import type { TeamTransfer } from "@/types/dojo";

type Source = Pick<TeamTransfer, "fromRoot" | "entryId">;
type Destination = Omit<TeamTransfer, keyof Source>;
type Point = { clientX: number; clientY: number };
type Press = {
  kind: "pointer" | "touch";
  id: number;
  origin: Point;
  source?: Source;
  openMenu?: (point: Point) => void;
  held: boolean;
  moved: boolean;
};

const holdDelay = 400;
const moveThreshold = 7;

export function useTeamWorkspaceDrag(options: {
  frame: Ref<HTMLElement | null>;
  roots: () => WorkspaceRoot[];
  busy: () => boolean | undefined;
  expand: (destination: Destination) => void;
  start: () => void;
  transfer: (transfer: TeamTransfer) => void;
}) {
  const dragSource = shallowRef<Source>();
  const dropTarget = shallowRef<Destination>();
  let hoverTimer: number | undefined;
  let scrollFrame: number | undefined;
  let point: Point | undefined;
  let holdTimer: number | undefined;
  let press: Press | undefined;
  let blockClick = false;

  function findEntry(rootId: string, entryId: string) {
    return options
      .roots()
      .find((root) => root.id === rootId)
      ?.entries.find((entry) => entry.id === entryId);
  }

  function canTransfer({ fromRoot, entryId }: Source, target: Destination) {
    const { toRoot, role, anchorId } = target;
    const entry = findEntry(fromRoot, entryId);
    const root = options.roots().find(({ id }) => id === toRoot);
    if (options.busy() || !entry || !root) return false;
    if (fromRoot === toRoot && entryId === anchorId) return false;
    const anchor = anchorId ? findEntry(toRoot, anchorId) : undefined;
    if (entry.focusItem || anchor?.focusItem) {
      return (
        root.dojo &&
        fromRoot === toRoot &&
        !!anchor &&
        (entry.managed || !!entry.focusItem) &&
        (anchor.managed || !!anchor.focusItem) &&
        (entry.role ?? "battle") === role &&
        (anchor.role ?? "battle") === role &&
        entry.focusItem?.kind !== "onmyoji" &&
        anchor.focusItem?.kind !== "onmyoji" &&
        !!target.side
      );
    }
    if (!entry.managed || (role && !root.dojo)) return false;
    if (role === "config" && !entry.canConfigure) return false;
    if (!anchorId) return true;
    return (
      !!anchor?.managed &&
      !anchor.focusItem &&
      (!root.dojo || (anchor.role ?? "battle") === role)
    );
  }

  function move(source: Source, destination: Destination) {
    if (canTransfer(source, destination)) {
      options.transfer({ ...source, ...destination });
    }
  }

  function destinationAt({ clientX, clientY }: Point) {
    const target = document.elementFromPoint(clientX, clientY);
    if (!target || !options.frame.value?.contains(target)) return;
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
        clientY < bounds.top + bounds.height / 2 ? "before" : "after";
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
    const { top, bottom, left, right, height } = frame.getBoundingClientRect();
    if (point.clientX < left || point.clientX > right) return 0;
    const edge = Math.min(40, height / 3);
    const distance = Math.min(point.clientY - top, bottom - point.clientY);
    if (distance < 0 || distance >= edge) return 0;
    const direction = point.clientY - top < bottom - point.clientY ? -1 : 1;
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
    mark(destinationAt(point));
    scrollFrame = window.requestAnimationFrame(scroll);
  }

  function updatePress(position: Point) {
    if (!press) return;
    const { clientX, clientY } = press.origin;
    if (
      Math.hypot(position.clientX - clientX, position.clientY - clientY) >
      moveThreshold
    )
      press.moved = true;
    if (!press.held && press.moved) window.clearTimeout(holdTimer);
    if (!dragSource.value || !press.moved) return;
    point = position;
    mark(destinationAt(position));
    if (scrollFrame === undefined && scrollSpeed()) {
      scrollFrame = window.requestAnimationFrame(scroll);
    }
  }

  function finishPress(event: Event, position: Point) {
    if (!press) return;
    updatePress(position);
    const { held, moved, openMenu } = press;
    const source = dragSource.value;
    const destination = source && moved ? destinationAt(position) : undefined;
    end();
    if (held || moved) event.preventDefault();
    if (source && destination) move(source, destination);
    if (held && !moved) openMenu?.(position);
  }

  function matchesPointer(event: PointerEvent) {
    return press?.kind === "pointer" && press.id === event.pointerId;
  }

  function pointerMove(event: PointerEvent) {
    if (matchesPointer(event)) updatePress(event);
  }

  function pointerUp(event: PointerEvent) {
    if (matchesPointer(event) && event.button === 0) finishPress(event, event);
  }

  function pointerCancel(event: PointerEvent) {
    if (matchesPointer(event)) end();
  }

  function matchingTouch(event: TouchEvent) {
    if (press?.kind !== "touch") return;
    return Array.from(event.changedTouches).find(
      (touch) => touch.identifier === press?.id,
    );
  }

  function touchMove(event: TouchEvent) {
    const touch = matchingTouch(event);
    if (!touch) return;
    if (event.touches.length > 1) {
      end();
      return;
    }
    // Keep the tree scrollable until a long press has claimed the gesture.
    if (dragSource.value) event.preventDefault();
    updatePress(touch);
  }

  function touchEnd(event: TouchEvent) {
    const touch = matchingTouch(event);
    if (touch) finishPress(event, touch);
  }

  function touchCancel(event: TouchEvent) {
    if (matchingTouch(event)) end();
  }

  function escape(event: KeyboardEvent) {
    if (event.key !== "Escape" || !press) return;
    event.preventDefault();
    event.stopPropagation();
    end();
  }

  function begin(next: Press) {
    if (options.busy() || press) return;
    press = next;
    holdTimer = window.setTimeout(() => {
      if (options.busy() || press !== next) return;
      next.held = true;
      if (next.source) {
        options.start();
        dragSource.value = next.source;
      }
    }, holdDelay);
    if (next.kind === "pointer") {
      window.addEventListener("pointermove", pointerMove);
      window.addEventListener("pointerup", pointerUp);
      window.addEventListener("pointercancel", pointerCancel);
    } else {
      window.addEventListener("touchmove", touchMove, { passive: false });
      window.addEventListener("touchend", touchEnd, { passive: false });
      window.addEventListener("touchcancel", touchCancel);
    }
    window.addEventListener("keydown", escape, true);
    window.addEventListener("blur", end);
  }

  function pressPointer(event: PointerEvent, source: Source) {
    if (event.button !== 0 || event.pointerType === "touch") return;
    begin({
      kind: "pointer",
      id: event.pointerId,
      origin: event,
      source,
      held: false,
      moved: false,
    });
  }

  function pressTouch(
    event: TouchEvent,
    source: Source | undefined,
    openMenu: (point: Point) => void,
  ) {
    if (event.touches.length !== 1) {
      end();
      return;
    }
    const touch = event.changedTouches[0];
    if (!touch) return;
    begin({
      kind: "touch",
      id: touch.identifier,
      origin: touch,
      source,
      openMenu,
      held: false,
      moved: false,
    });
  }

  function end() {
    if (press?.held || press?.moved) blockClick = true;
    press = undefined;
    window.clearTimeout(holdTimer);
    window.removeEventListener("pointermove", pointerMove);
    window.removeEventListener("pointerup", pointerUp);
    window.removeEventListener("pointercancel", pointerCancel);
    window.removeEventListener("touchmove", touchMove);
    window.removeEventListener("touchend", touchEnd);
    window.removeEventListener("touchcancel", touchCancel);
    window.removeEventListener("keydown", escape, true);
    window.removeEventListener("blur", end);
    mark(undefined);
    if (scrollFrame !== undefined) window.cancelAnimationFrame(scrollFrame);
    scrollFrame = undefined;
    point = undefined;
    dragSource.value = undefined;
  }

  function allowClick() {
    blockClick = false;
  }

  function suppressClick(event: MouseEvent) {
    if (!blockClick || !event.detail) return;
    event.preventDefault();
    event.stopPropagation();
  }

  function suppressContextMenu(event: MouseEvent) {
    if (
      press?.kind !== "touch" &&
      (event as PointerEvent).pointerType !== "touch" &&
      !(blockClick && event.button === 0)
    )
      return false;
    event.preventDefault();
    event.stopPropagation();
    return true;
  }

  onBeforeUnmount(end);
  return {
    dragSource,
    dropTarget,
    canTransfer,
    move,
    pressPointer,
    pressTouch,
    allowClick,
    suppressClick,
    suppressContextMenu,
    end,
  };
}
