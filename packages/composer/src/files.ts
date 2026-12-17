import type { AttachmentFile, AttachmentFiles } from "./types";

/** The largest text file read for its text: past it, counting lines isn't worth holding it all. */
const READ_LIMIT = 1 << 20;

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

  /** Hold a file, and its `text` when it is text pasted; any other text file up to 1 MB is read for it. */
  add(id: string, file: File, text: string | null = null) {
    // An object URL is the origin's, not a window's: one made here shows in an editor in an iframe too.
    this.files.set(id, { file, preview: file.type.startsWith("image/") ? URL.createObjectURL(file) : null, text });
    this.changed();
    if (text === null && file.type.startsWith("text/") && file.size <= READ_LIMIT)
      // In a promise, so a browser without `Blob.text` fails quietly rather than throwing here.
      Promise.resolve()
        .then(() => file.text())
        .then(
          (read) => this.read(id, file, read),
          () => {},
        );
  }

  private read(id: string, file: File, text: string) {
    const held = this.files.get(id);
    if (held?.file !== file) return;
    this.files.set(id, { ...held, text });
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
