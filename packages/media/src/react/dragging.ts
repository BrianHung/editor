import { useSyncExternalStore } from "react";

/** Whether something (a block, a file) is being dragged over the page, shared by every block. */
let dragging = false;
const listeners = new Set<() => void>();
const set = (value: boolean) => {
  if (value === dragging) return;
  dragging = value;
  for (const listener of listeners) listener();
};
const start = () => set(true);
const end = () => set(false);

function subscribe(listener: () => void) {
  if (!listeners.size) {
    window.addEventListener("dragstart", start);
    window.addEventListener("dragend", end);
    window.addEventListener("drop", end);
    // A drag that ends outside the window sends no dragend here: the next pointer move ends it.
    window.addEventListener("pointermove", end);
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size) return;
    window.removeEventListener("dragstart", start);
    window.removeEventListener("dragend", end);
    window.removeEventListener("drop", end);
    window.removeEventListener("pointermove", end);
  };
}

/** Whether something is being dragged over the page: frames give up the pointer meanwhile, so a block can be dropped over one. */
export const useDragging = (): boolean =>
  useSyncExternalStore(
    subscribe,
    () => dragging,
    () => false,
  );
