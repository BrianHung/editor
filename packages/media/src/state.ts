import { addEffects, defineEffect } from "@editor-components/core";
import type { Node } from "prosemirror-model";
import { type EditorState, PluginKey, type Transaction } from "prosemirror-state";
import type { UploadPresenceStatus } from "./presence";

/** A file this peer is uploading into a block, or failed to. */
export interface Upload {
  /** Its id, which the block holds in `upload` until it is done. */
  id: string;
  /** Where its block is. */
  pos: number;
  /** The file's name. The file itself is beside the view (`uploadsOf(view)?.files`), not in the state. */
  name: string;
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

/** Uploads started. */
export const addUploads = defineEffect<readonly Upload[]>();
/** How far an upload has got. A transaction carries one for each upload that moved. */
export const uploadProgress = defineEffect<{ id: string; progress: number }>();
/** An upload failed, by id. */
export const uploadFailed = defineEffect<string>();
/** A failed upload is tried again, by id. */
export const uploadRetried = defineEffect<string>();
/** An upload over, with what it gave its block (`settle`). */
export const uploadDone = defineEffect<{ id: string; settle?: Record<string, unknown> }>();
/** What an upload gave its block, to give it again if an undone block comes back (redo). */
export const uploadSettled = defineEffect<{ id: string; attrs: Record<string, unknown> }>();
/** Open the picker of the block at a position, or close it (null). */
export const pickerEffect = defineEffect<number | null>({
  set: true,
  map: (pos, mapping) => {
    if (pos === null) return null;
    const moved = mapping.mapResult(pos, 1);
    return moved.deletedAfter ? undefined : moved.pos;
  },
});
/** What other peers' presence says they are uploading, by id. */
export const peerUploads = defineEffect<ReadonlyMap<string, UploadPresenceStatus>>({ set: true });

export interface MediaState {
  /** Uploads this peer runs, and failed ones it can retry. */
  uploads: readonly Upload[];
  /**
   * Uploads this peer started whose block went before they finished (deleted, or undone), by id,
   * their files still beside the view: one whose block comes back (redo) starts again. The oldest are let go.
   */
  stopped: ReadonlyMap<string, Upload>;
  /** What each upload this peer finished gave its block, by id, to give it again on redo. */
  finished: ReadonlyMap<string, Record<string, unknown>>;
  /** The block whose picker is open. */
  picker: number | null;
  /** Other peers' uploads, from `uploadPresence`; null until it has said. */
  peers: ReadonlyMap<string, UploadPresenceStatus> | null;
}

export const mediaKey = new PluginKey<MediaState>("media");

/** The upload with `id`, if this peer still has it. */
export const findUpload = (state: EditorState, id: string): Upload | undefined => mediaKey.getState(state)?.uploads.find((u) => u.id === id);

/** The upload into the block at `pos`, if this peer has one. */
export const uploadAt = (state: EditorState, pos: number): Upload | undefined => mediaKey.getState(state)?.uploads.find((u) => u.pos === pos);

/** This peer's upload into the block at `pos`: the one there, or, in a copy pasted while it ran, the one whose marker it holds. */
export function uploadOf(state: EditorState, pos: number): Upload | undefined {
  const id: unknown = state.doc.nodeAt(pos)?.attrs.upload;
  return uploadAt(state, pos) ?? (typeof id === "string" ? findUpload(state, id) : undefined);
}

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
export const mediaPickerOf = (state: EditorState): number | null => mediaKey.getState(state)?.picker ?? null;

/** Open the picker of the media block at `pos` in `tr`, or close it with `null`. */
export const setMediaPicker = (tr: Transaction, pos: number | null): Transaction => addEffects(tr, pickerEffect.of(pos));
