import { StateEffect, mapPosOrNull, changedMapping, changedRanges, effectsIn } from "@editor-components/core";
import type { Node } from "prosemirror-model";
import { type EditorState, PluginKey, type Transaction, NodeSelection } from "prosemirror-state";
import { optionalTextAttr, type MediaBlockSpec, mediaSpec, isMedia } from "./schema";
import { changedNodes } from "@editor-components/extensions/changes";
import type { UploadPresenceStatus } from "./upload";

/*
 * What the editor's state holds of the uploads this peer runs: each upload, where its block is, and
 * the effects that change them. The view runs them (uploads.ts); peers see them through presence.
 */

/** The most uploads remembered for redo. */
const FINISHED_LIMIT = 200;
/** The most stopped uploads kept for redo: each keeps its file beside the view. */
const STOPPED_LIMIT = 20;

/** Each media block in `ranges` of the state's document, once. */
export function blocksIn(state: EditorState, ranges: readonly { from: number; to: number }[], visit: (node: Node, pos: number, spec: MediaBlockSpec) => void) {
  for (const { node, pos } of changedNodes(state.doc, ranges, (node) => !!mediaSpec(state, node.type.name))) {
    const spec = mediaSpec(state, node.type.name);
    if (spec) visit(node, pos, spec);
  }
}

/**
 * Where an upload's block is after `tr`: mapped (through `changedMapping`, so a binding that
 * rewrites the whole document, as y-prosemirror does, moves it as an edit would), and checked by
 * the id it holds while it uploads; a failed replacement, which no longer holds it, by mapping
 * alone. Null when it is gone: deleted, undone, or given another source (another peer's link).
 */
function locate(upload: Upload, tr: Transaction, state: EditorState): Upload | null {
  const mapped = changedMapping(tr).mapResult(upload.pos);
  const node = mapped.deleted ? null : state.doc.nodeAt(mapped.pos);
  if (upload.failed && upload.before) return node && isMedia(state, node) ? { ...upload, pos: mapped.pos } : null;
  if (node && optionalTextAttr(node, "upload") === upload.id) return mapped.pos === upload.pos ? upload : { ...upload, pos: mapped.pos };
  const pos = blockOfUpload(state.doc, upload.id);
  return pos === null ? null : { ...upload, pos };
}

/** `map` with `key` set to `value`, its oldest entries dropped past `limit`. */
function withEntry<V>(map: ReadonlyMap<string, V>, key: string, value: V, limit: number): ReadonlyMap<string, V> {
  const next = new Map(map);
  next.delete(key);
  next.set(key, value);
  for (const oldest of next.keys()) {
    if (next.size <= limit) break;
    next.delete(oldest);
  }
  return next;
}

/** The uploads and what was said of them after `tr`'s effects, in order; `added` are those it starts. */
function applyEffects(tr: Transaction, prev: MediaState) {
  let { uploads, finished, peers } = prev;
  // The uploads this transaction starts, already at their place in its document.
  let added: Upload[] = [];
  let picked: number | null | undefined;
  const update = (id: string, change: Partial<Upload>) => {
    const one = (u: Upload) => (u.id === id ? { ...u, ...change } : u);
    uploads = uploads.map(one);
    added = added.map(one);
  };
  for (const effect of effectsIn(tr)) {
    if (effect.is(addUploads)) added = [...added, ...effect.value];
    else if (effect.is(uploadProgress)) update(effect.value.id, { progress: effect.value.progress });
    else if (effect.is(uploadFailed)) update(effect.value.id, { failed: true, progress: null, error: effect.value.error });
    else if (effect.is(uploadRetried)) update(effect.value, { failed: false, progress: null, error: undefined });
    else if (effect.is(uploadDone)) {
      const { id, settle } = effect.value;
      uploads = uploads.filter((u) => u.id !== id);
      added = added.filter((u) => u.id !== id);
      if (settle) finished = withEntry(finished, id, { ...finished.get(id), ...settle }, FINISHED_LIMIT);
    } else if (effect.is(uploadSettled))
      finished = withEntry(finished, effect.value.id, { ...finished.get(effect.value.id), ...effect.value.attrs }, FINISHED_LIMIT);
    else if (effect.is(peerUploads)) peers = effect.value;
    else if (effect.is(pickerEffect)) picked = effect.value;
  }
  return { uploads, added, finished, peers, picked };
}

/** The uploads found again in `tr`'s document, and those whose block went, kept with their file in case it comes back. */
function follow(uploads: readonly Upload[], stopped: MediaState["stopped"], tr: Transaction, state: EditorState) {
  const next: Upload[] = [];
  for (const upload of uploads) {
    const found = locate(upload, tr, state);
    if (found) next.push(found);
    else stopped = withEntry(stopped, upload.id, upload, STOPPED_LIMIT);
  }
  return { uploads: next.length === uploads.length && next.every((u, i) => u === uploads[i]) ? uploads : next, stopped };
}

/**
 * A block whose upload stopped here comes back (redo, here or by another peer's undo): its upload
 * is this peer's again, and starts over unless it had failed. Only this peer has the file, so only
 * it does, whoever's transaction brought the block back.
 */
function resume(uploads: readonly Upload[], stopped: MediaState["stopped"], tr: Transaction, state: EditorState) {
  blocksIn(state, changedRanges([tr]), (node, pos) => {
    const id = optionalTextAttr(node, "upload");
    const upload = id === null ? undefined : stopped.get(id);
    if (!id || !upload || uploads.some((u) => u.id === id)) return;
    uploads = [...uploads, { ...upload, pos, progress: null }];
    const next = new Map(stopped);
    next.delete(id);
    stopped = next;
  });
  return { uploads, stopped };
}

/** Where the picker is open after `tr`: it stays while its block is selected; a click or key elsewhere closes it. */
function pickerAfter(picker: number | null, tr: Transaction, state: EditorState): number | null {
  if (picker === null) return null;
  const mapped = changedMapping(tr).mapResult(picker);
  if (mapped.deleted) return null;
  const { selection } = state;
  if (tr.selectionSet && !(selection instanceof NodeSelection && selection.from === mapped.pos)) return null;
  return mapped.pos;
}

export function applyMediaState(tr: Transaction, prev: MediaState, state: EditorState): MediaState {
  const said = applyEffects(tr, prev);
  const { added, finished, peers, picked } = said;
  let { uploads } = said;
  let { stopped } = prev;
  // After the effects: the same step takes the id off a block whose upload ended.
  if (tr.docChanged && uploads.length) ({ uploads, stopped } = follow(uploads, stopped, tr, state));
  if (added.length) uploads = [...uploads, ...added];
  if (tr.docChanged && stopped.size) ({ uploads, stopped } = resume(uploads, stopped, tr, state));
  let picker = picked !== undefined ? picked : pickerAfter(prev.picker, tr, state);
  if (picker !== null && !isMedia(state, state.doc.nodeAt(picker))) picker = null;

  const same = uploads === prev.uploads && stopped === prev.stopped && finished === prev.finished && picker === prev.picker && peers === prev.peers;
  return same ? prev : { uploads, stopped, finished, picker, peers };
}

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
  /** Why it failed: what the app's upload rejected with. Undefined while it hasn't. */
  error?: unknown;
  /**
   * For a block that was already there (one waiting for a file, or one whose file this replaces):
   * the attributes the file's replaced. They go back before the new source goes in, so that it,
   * with the file's attributes, is one undo step. Null for a block the upload put in.
   */
  before: Record<string, unknown> | null;
}

/** Uploads started. */
export const addUploads = StateEffect.define<readonly Upload[]>({ name: "addUploads" });
/** How far an upload has got. A transaction carries one for each upload that moved. */
export const uploadProgress = StateEffect.define<{ id: string; progress: number }>({ name: "uploadProgress" });
/** An upload failed, by id. */
export const uploadFailed = StateEffect.define<{ id: string; error: unknown }>({ name: "uploadFailed" });
/** A failed upload is tried again, by id. */
export const uploadRetried = StateEffect.define<string>({ name: "uploadRetried" });
/** An upload over, with what it gave its block (`settle`). */
export const uploadDone = StateEffect.define<{ id: string; settle?: Record<string, unknown> | undefined }>({ name: "uploadDone" });
/** What an upload gave its block, to give it again if an undone block comes back (redo). */
export const uploadSettled = StateEffect.define<{ id: string; attrs: Record<string, unknown> }>({ name: "uploadSettled" });
/** Open the picker of the block at a position, or close it (null). */
export const pickerEffect = StateEffect.define<number | null>({ name: "pickerEffect", map: mapPosOrNull });
/** What other peers' presence says they are uploading, by id. */
export const peerUploads = StateEffect.define<ReadonlyMap<string, UploadPresenceStatus>>({ name: "peerUploads" });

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
  const node = state.doc.nodeAt(pos);
  const id = node && optionalTextAttr(node, "upload");
  return uploadAt(state, pos) ?? (id ? findUpload(state, id) : undefined);
}

/** Where the block holding the upload `id` is in `doc`, or null. */
export function blockOfUpload(doc: Node, id: string): number | null {
  let found: number | null = null;
  doc.descendants((node, pos) => {
    if (found !== null) return false;
    if (optionalTextAttr(node, "upload") === id) found = pos;
    return node.isBlock && !node.isTextblock;
  });
  return found;
}

/** The media block whose picker is open, if one is. */
export const mediaPickerOf = (state: EditorState): number | null => mediaKey.getState(state)?.picker ?? null;

/** Open the picker of the media block at `pos` in `tr`, or close it with `null`. */
export const setMediaPicker = (tr: Transaction, pos: number | null): Transaction => StateEffect.add(tr, pickerEffect.of(pos));
