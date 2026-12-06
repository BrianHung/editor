import type { Node } from "prosemirror-model";
import { type EditorState, PluginKey, type Transaction } from "prosemirror-state";

/** A file this peer is uploading into a block, or failed to. */
export interface Upload {
  /** Its id, which the block holds in `upload` while it uploads. */
  id: string;
  /** Where its block is. */
  pos: number;
  file: File;
  /** The file's object URL, which the block shows until its own source is in. */
  preview: string;
  /** The share uploaded, 0 to 1, once the upload has said. */
  progress: number | null;
  failed: boolean;
  /**
   * For a block that was already there (one waiting for a file, or one whose file this replaces):
   * the attributes the file's replaced. They go back before the new source goes in, so that it,
   * with the file's attributes, is one undo step. Null for a block the upload put in.
   */
  before: Record<string, unknown> | null;
}

export type Meta =
  | { add: Upload[] }
  | { progress: { id: string; progress: number } }
  | { failed: string }
  | { retry: string }
  /** An upload over, with what it gave its block (`settle`). */
  | { done: string; settle?: Record<string, unknown> }
  /** What an upload gave its block, to give it again if an undone block comes back (redo). */
  | { settle: { id: string; attrs: Record<string, unknown> } }
  | { picker: number | null };

export interface MediaState {
  /** Uploads this peer runs, and failed ones it can retry. */
  uploads: readonly Upload[];
  /** What each upload this peer started gave its block, by id; `{}` until it is done. */
  settled: ReadonlyMap<string, Record<string, unknown>>;
  /** The block whose picker is open. */
  picker: number | null;
  /** Sources this peer put in that have no `aspectRatio` yet, to measure; each with a running count. */
  measure: readonly { serial: number; src: string; name: string }[];
}

export const mediaKey = new PluginKey<MediaState>("media");

/** Put `meta` on a transaction for the media plugin. */
export const withMeta = (tr: Transaction, meta: Meta): Transaction => tr.setMeta(mediaKey, meta);

/** The upload with `id`, if this peer still has it. */
export const findUpload = (state: EditorState, id: string): Upload | undefined => mediaKey.getState(state)?.uploads.find((u) => u.id === id);

/** The upload into the block at `pos`, if this peer has one. */
export const uploadAt = (state: EditorState, pos: number): Upload | undefined => mediaKey.getState(state)?.uploads.find((u) => u.pos === pos);

/** Where the block holding the upload `id` is in `doc`, or null. */
export function blockOfUpload(doc: Node, id: string): number | null {
  let found: number | null = null;
  doc.descendants((node, pos) => {
    if (found !== null) return false;
    if (node.attrs.upload === id) found = pos;
    return node.isBlock && !node.isTextblock;
  });
  return found;
}

/** The media block whose picker is open, if one is. */
export const mediaPicker = (state: EditorState): number | null => mediaKey.getState(state)?.picker ?? null;

/** Open the picker of the media block at `pos` in `tr`, or close it with `null`. */
export const setMediaPicker = (tr: Transaction, pos: number | null): Transaction => withMeta(tr, { picker: pos });
