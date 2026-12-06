import { defineNodes, Priority, union, withPriority } from "@editor-components/core";
import { defineMediaBlock, insertMedia, isSafeMediaSrc, type MediaFileOptions, setMediaAttrs } from "@editor-components/media";
import type { Command } from "prosemirror-state";
import { type FileAttrs, fileBlock, fileNameOf } from "./schema";

export { type FileAttrs, fileBlock, fileNameOf, formatFileSize } from "./schema";

/**
 * Options for `defineFile`: where its files upload (default: the app's upload for every media
 * block, `defineMediaUpload`, else a `data:` URL), which files it takes (default every file no
 * other media block takes, so an image still becomes an image), and what it says while one
 * uploads (default "Uploading file").
 */
export type FileOptions = MediaFileOptions;

/** A file's attributes, from the file itself: its name, size and type. */
export const fileAttrsOf = (file: File): Omit<FileAttrs, "src"> => ({ name: file.name, size: file.size, mimeType: file.type || null });

/** A link a file block takes: any `http(s)` address, named by its last path part. */
const linkAttrs = (url: string): Partial<FileAttrs> | null =>
  /^https?:/i.test(url.trim()) && isSafeMediaSrc(url) ? { src: url.trim(), name: fileNameOf(url), size: null, mimeType: null } : null;

/**
 * A file block, selected, in place of an empty line or after the block the selection ends in. With
 * no `src` it waits for one, its picker open: the `/` menu's "File".
 */
export const insertFile = (attrs: Partial<FileAttrs> = {}): Command => insertMedia("file", attrs);

/** Change some of a file block's attributes: `{ name }` renames it. It stays selected if it was. */
export const setFileAttrs = (pos: number, attrs: Partial<FileAttrs>): Command => setMediaAttrs(pos, attrs);

/**
 * File attachments: `file`, a file on its own line with its name and size. Pasting or dropping a
 * file no other media block takes (an image stays an image) puts a file block in at once, which
 * shows the upload's progress and, if it fails, Retry. Files go through the app's upload
 * (`defineMediaUpload` from `@editor-components/media`), or become `data:` URLs without one. A
 * link given to its picker becomes the file's address.
 *
 * The node renders as a plain `<div data-file>` with a link. For the icon, the size, the upload's
 * progress and the picker's button, add `defineFileViews()` from `@editor-components/file/react`.
 */
export function defineFile({ upload, accept = () => true, uploadingLabel = "Uploading file" }: FileOptions = {}) {
  return union(
    defineNodes({ file: fileBlock }),
    // After the other media blocks, so a file goes to the one made for it first.
    withPriority(defineMediaBlock({ name: "file", upload, accept, uploadingLabel, fileAttrs: fileAttrsOf, link: linkAttrs }), Priority.lowest),
  );
}
