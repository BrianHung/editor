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
