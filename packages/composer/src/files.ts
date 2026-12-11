import type { EditorView } from "prosemirror-view";
import type { AttachmentFile, AttachmentFiles } from "./types";

/**
 * The tray's files in one view, by attachment id, with an image's object URL: beside the view, as
 * its upload progress is, never in its state, which holds only plain data.
 */
export class FileStore implements AttachmentFiles {
  private files = new Map<string, AttachmentFile>();
  private listeners = new Set<() => void>();

  get = (id: string): AttachmentFile | null => this.files.get(id) ?? null;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  ids(): string[] {
    return [...this.files.keys()];
  }

  add(id: string, file: File) {
    this.files.set(id, { file, preview: file.type.startsWith("image/") ? URL.createObjectURL(file) : null });
    this.changed();
  }

  /** Let go of a file; its preview is revoked unless it went out with a message, whose app has it now. */
  delete(id: string, revoke: boolean) {
    const preview = this.files.get(id)?.preview;
    if (revoke && preview) URL.revokeObjectURL(preview);
    if (this.files.delete(id)) this.changed();
  }

  private changed() {
    for (const listener of this.listeners) listener();
  }
}

const stores = new WeakMap<EditorView, FileStore>();

export function filesOf(view: EditorView): FileStore {
  let store = stores.get(view);
  if (!store) stores.set(view, (store = new FileStore()));
  return store;
}

/** The files of the tray of the box in `view`, with their previews: a store to subscribe to, the same one for the view's life. */
export const attachmentFilesOf = (view: EditorView): AttachmentFiles => filesOf(view);
