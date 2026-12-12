import { useEditorView } from "@editor-components/react";
import { useCallback, useSyncExternalStore } from "react";

/** Whether something (a block, a file) is being dragged over one window's page, shared by every block in it. */
class Dragging {
  dragging = false;
  private listeners = new Set<() => void>();

  constructor(private readonly win: Window) {}

  private set = (value: boolean) => {
    if (value === this.dragging) return;
    this.dragging = value;
    for (const listener of this.listeners) listener();
  };
  private start = () => this.set(true);
  private end = () => this.set(false);

  subscribe = (listener: () => void) => {
    const { win } = this;
    if (!this.listeners.size) {
      // A drag from the page starts with `dragstart`; a file from the desktop comes in with `dragenter`.
      win.addEventListener("dragstart", this.start);
      win.addEventListener("dragenter", this.start);
      win.addEventListener("dragend", this.end);
      win.addEventListener("drop", this.end);
      // A drag that ends outside the window, or a file's from the desktop, sends no dragend here: the
      // next pointer move ends it.
      win.addEventListener("pointermove", this.end);
    }
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size) return;
      win.removeEventListener("dragstart", this.start);
      win.removeEventListener("dragenter", this.start);
      win.removeEventListener("dragend", this.end);
      win.removeEventListener("drop", this.end);
      win.removeEventListener("pointermove", this.end);
    };
  };
}

/** Each window's store, made by the first block in it to subscribe. */
const byWindow = new WeakMap<Window, Dragging>();

function subscribe(win: Window, listener: () => void) {
  let store = byWindow.get(win);
  if (!store) byWindow.set(win, (store = new Dragging(win)));
  return store.subscribe(listener);
}

/** Whether something is being dragged over the editor's page: frames give up the pointer meanwhile, so a block can be dropped over one. */
export function useDragging(): boolean {
  const win = useEditorView()?.dom.ownerDocument.defaultView ?? null;
  return useSyncExternalStore(
    useCallback((listener: () => void) => (win ? subscribe(win, listener) : () => {}), [win]),
    () => (win && byWindow.get(win)?.dragging) ?? false,
    () => false,
  );
}
