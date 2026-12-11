import type { EditorView } from "prosemirror-view";
import type { UploadProgress } from "./types";

/** The store behind `UploadProgress`, which the plugin view writes as uploads report. */
export class ProgressStore implements UploadProgress {
  private values = new Map<string, number>();
  private listeners = new Set<() => void>();
  get = (id: string): number | null => this.values.get(id) ?? null;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
  set(id: string, value: number | null) {
    if (this.get(id) === value) return;
    if (value === null) this.values.delete(id);
    else this.values.set(id, value);
    for (const listener of this.listeners) listener();
  }
}

/** How far each view's uploads have got: beside the view, as its handlers are, never in its state. */
const progresses = new WeakMap<EditorView, ProgressStore>();

export const progressOf = (view: EditorView): ProgressStore => {
  let progress = progresses.get(view);
  if (!progress) progresses.set(view, (progress = new ProgressStore()));
  return progress;
};

/** How far each upload in the tray of the box in `view` has got: a store to subscribe to, the same one for the view's life. */
export const uploadProgressOf = (view: EditorView): UploadProgress => progressOf(view);
