import { addEffects, isEditable } from "@editor-components/core";
import type { EditorState } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { givingWay, mediaInsertPoint, placeMedia } from "./commands";
import { uploadsOf } from "./plugin";
import { mediaSpec, specFor } from "./spec";
import { addUploads, mediaKey, type Upload, uploadAt, uploadDone, uploadRetried } from "./state";
import { bookkeeping, marker, setAttrs } from "./uploads";

/** 12 random hex characters, from `getRandomValues`, which works on plain-http pages too. */
const randomId = (): string => Array.from(crypto.getRandomValues(new Uint8Array(6)), (byte) => byte.toString(16).padStart(2, "0")).join("");

/* Uploading files into media blocks: new blocks for dropped and pasted files, a block's source, a retry. */

/**
 * Upload files and put each in as the media block that takes it (an image file as an image, a
 * video as a video, any other file as a file block), one after another in the order given, where
 * they were dropped or pasted (`pos`), or at the selection, in place of the empty line the cursor is
 * on as `insertMedia` puts a block. Each block goes in at once and shows its file while it uploads; other
 * peers see it uploading. A file no block takes is left out. Resolves when every upload has
 * finished, with whether any file was taken.
 */
export async function uploadMedia(
  view: EditorView,
  files: Iterable<File>,
  { pos, attrs = {} }: { pos?: number; attrs?: Record<string, unknown> } = {},
): Promise<boolean> {
  const { state } = view;
  if (!mediaKey.getState(state) || !isEditable(state)) return false;
  const tr = state.tr;
  const started: Upload[] = [];
  const taken = new Map<string, File>();
  let next: number | null = null;
  for (const file of files) {
    const spec = specFor(state, file);
    const type = spec && state.schema.nodes[spec.name];
    if (!spec || !type) continue;
    const point: number | null = next === null ? mediaInsertPoint(state, pos ?? state.selection.to, spec.name) : null;
    const at: number | null = next ?? (point === null ? null : tr.mapping.map(point));
    if (at === null) continue;
    const id = randomId();
    const block = type.create({ ...attrs, ...spec.fileAttrs?.(file), ...marker(id, file.name) });
    // The first (nothing is placed yet, so `at` is `state`'s) goes in place of the empty line it was
    // asked for on, as insertMedia's block does.
    const to = next === null && pos === undefined ? givingWay(state, at) : at;
    placeMedia(tr, at, to, block);
    next = at + block.nodeSize;
    taken.set(id, file);
    started.push({ id, pos: at, name: file.name, preview: URL.createObjectURL(file), progress: null, failed: false, before: null });
  }
  const uploads = uploadsOf(view);
  if (!started.length || !uploads) return false;
  for (const [id, file] of taken) uploads.files.set(id, file);
  const outcomes = started.map((upload) => uploads.outcome(upload.id));
  uploads.publish(started);
  view.dispatch(addEffects(tr, addUploads.of(started)).scrollIntoView());
  await Promise.all(outcomes);
  return true;
}

/** The media block at `pos`, or the selected one, with its spec. */
function blockAt(state: EditorState, pos?: number) {
  const { selection } = state;
  const at = pos ?? ("node" in selection ? selection.from : undefined);
  const node = at === undefined ? null : state.doc.nodeAt(at);
  const spec = node && mediaSpec(state, node.type.name);
  return at !== undefined && node && spec ? { pos: at, node, spec } : null;
}

/**
 * Upload a file as the source of the media block at `pos` (the selected one by default): its first
 * file, or one in place of its source. The block shows the file meanwhile and takes the file's
 * attributes (`fileAttrs`); the new source and those attributes are one undo step. Resolves with
 * whether the source is in.
 */
export function replaceMedia(view: EditorView, file: File, pos?: number): Promise<boolean> {
  const block = blockAt(view.state, pos);
  if (!block || !mediaKey.getState(view.state) || !isEditable(view.state) || !block.spec.accept?.(file)) return Promise.resolve(false);
  const { node, spec } = block;
  const fileAttrs = spec.fileAttrs?.(file) ?? {};
  const before = Object.fromEntries(Object.keys(fileAttrs).map((name) => [name, node.attrs[name]]));
  const uploads = uploadsOf(view);
  if (!uploads) return Promise.resolve(false);
  const upload: Upload = { id: randomId(), pos: block.pos, name: file.name, preview: URL.createObjectURL(file), progress: null, failed: false, before };
  uploads.files.set(upload.id, file);
  const outcome = uploads.outcome(upload.id);
  uploads.publish([upload]);
  const tr = setAttrs(view.state.tr, block.pos, { ...fileAttrs, ...marker(upload.id, file.name) });
  // A failed upload into this block gives way to this one.
  const failed = uploadAt(view.state, block.pos);
  if (failed) addEffects(tr, uploadDone.of({ id: failed.id }));
  view.dispatch(addEffects(bookkeeping(tr), addUploads.of([upload])));
  return outcome;
}

/** Upload again the file that failed to upload into the media block at `pos` (the selected one by default). Resolves with whether it uploaded. */
export function retryMediaUpload(view: EditorView, pos?: number): Promise<boolean> {
  const block = blockAt(view.state, pos);
  const failed = block && uploadAt(view.state, block.pos);
  const uploads = uploadsOf(view);
  if (!block || !failed?.failed || !uploads) return Promise.resolve(false);
  const outcome = uploads.outcome(failed.id);
  // A block it put in is still marked; one that was there took back what it had, and takes the file again.
  const tr = failed.before
    ? bookkeeping(setAttrs(view.state.tr, block.pos, { ...uploads.fileAttrs(block.spec, failed.id), ...marker(failed.id, failed.name) }))
    : view.state.tr;
  view.dispatch(addEffects(tr, uploadRetried.of(failed.id)).setMeta("addToHistory", false));
  return outcome;
}
