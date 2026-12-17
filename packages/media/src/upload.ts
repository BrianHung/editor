import { addEffects, isEditable } from "@editor-components/core";
import { randomId, skipHistory } from "@editor-components/core/internal";
import type { EditorState } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { givingWay, mediaAt, mediaInsertPoint, placeMedia } from "./commands";
import { uploadsOf } from "./plugin";
import { mediaSpec, specFor } from "./spec";
import { addUploads, mediaKey, type Upload, uploadAt, uploadOf, uploadDone, uploadRetried } from "./state";
import { bookkeeping, holdersOf, marker, setAttrs, type Uploads } from "./uploads";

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
  { pos, attrs = {} }: { pos?: number | undefined; attrs?: Record<string, unknown> | undefined } = {},
): Promise<boolean> {
  const { state } = view;
  // Asked first, so no preview's object URL is made for uploads that can't run.
  const uploads = uploadsOf(view);
  if (!mediaKey.getState(state) || !uploads || !isEditable(state)) return false;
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
  if (!started.length) return false;
  for (const [id, file] of taken) uploads.files.set(id, file);
  const outcomes = started.map((upload) => uploads.outcome(upload.id));
  uploads.publish(started);
  view.dispatch(addEffects(tr, addUploads.of(started)).scrollIntoView());
  if (!startedIn(view.state, uploads, started)) return false;
  await Promise.all(outcomes);
  return true;
}

/** Whether `started` went in with their transaction; if a filter refused it, `uploads` lets go of them. */
function startedIn(state: EditorState, uploads: Uploads, started: readonly Upload[]): boolean {
  const ids = new Set(started.map((u) => u.id));
  if (mediaKey.getState(state)?.uploads.some((u) => ids.has(u.id))) return true;
  uploads.refused(started);
  return false;
}

/** The media block at `pos`, or the selected one, with its spec. */
function blockAt(state: EditorState, pos?: number) {
  const block = mediaAt(state, pos);
  const spec = block && mediaSpec(state, block.node.type.name);
  return block && spec ? { ...block, spec } : null;
}

/**
 * Upload a file as the source of the media block at `pos` (the selected one by default): its first
 * file, or one in place of its source. The block shows the file meanwhile and takes the file's
 * attributes (`fileAttrs`); the new source and those attributes are one undo step. Resolves with
 * whether the source is in.
 */
export function replaceMedia(view: EditorView, file: File, pos?: number): Promise<boolean> {
  return replaceMediaWith(view, file, pos);
}

/** `replaceMedia`, with `attrs` (an alt the picker was given) going in with the file's, or not at all. */
export function replaceMediaWith(view: EditorView, file: File, pos?: number, attrs: Record<string, unknown> = {}): Promise<boolean> {
  const block = blockAt(view.state, pos);
  if (!block || !mediaKey.getState(view.state) || !isEditable(view.state) || !block.spec.accept?.(file)) return Promise.resolve(false);
  const { node, spec } = block;
  const given = Object.fromEntries(Object.entries(attrs).filter(([name, value]) => name in node.attrs && value !== undefined));
  const fileAttrs = { ...spec.fileAttrs?.(file), ...given };
  // What the block had is what it had before any upload into it, its own or the one a copy of it
  // holds; a block a new upload is still putting in had nothing, so this one puts it in instead.
  const running = uploadAt(view.state, block.pos);
  const held = running ?? uploadOf(view.state, block.pos);
  const before = held ? held.before : Object.fromEntries(Object.keys(fileAttrs).map((name) => [name, node.attrs[name]]));
  const uploads = uploadsOf(view);
  if (!uploads) return Promise.resolve(false);
  const upload: Upload = { id: randomId(), pos: block.pos, name: file.name, preview: URL.createObjectURL(file), progress: null, failed: false, before };
  uploads.files.set(upload.id, file);
  const outcome = uploads.outcome(upload.id);
  uploads.publish([upload]);
  // The block's own upload gives way to it, and it takes over every block that one runs in: copies
  // pasted meanwhile, and copies taken meanwhile and pasted later. A copy's is the original's, left to run.
  const takeOver = { ...fileAttrs, ...marker(upload.id, file.name) };
  const tr = view.state.tr;
  for (const pos of running ? holdersOf(view.state.doc, running) : [block.pos]) setAttrs(tr, pos, takeOver);
  if (running) addEffects(tr, uploadDone.of({ id: running.id, settle: takeOver }));
  view.dispatch(addEffects(bookkeeping(tr), addUploads.of([upload])));
  return startedIn(view.state, uploads, [upload]) ? outcome : Promise.resolve(false);
}

/** Upload again the file that failed to upload into the media block at `pos` (the selected one by default). Resolves with whether it uploaded. */
export function retryMediaUpload(view: EditorView, pos?: number): Promise<boolean> {
  const block = blockAt(view.state, pos);
  const failed = block && uploadOf(view.state, block.pos);
  const uploads = uploadsOf(view);
  if (!block || !failed?.failed || !uploads || !isEditable(view.state)) return Promise.resolve(false);
  const outcome = uploads.outcome(failed.id);
  // A block it put in is still marked; one that was there took back what it had, and takes the file again.
  const tr = failed.before
    ? bookkeeping(setAttrs(view.state.tr, block.pos, { ...uploads.fileAttrs(block.spec, failed.id), ...marker(failed.id, failed.name) }))
    : view.state.tr;
  view.dispatch(skipHistory(addEffects(tr, uploadRetried.of(failed.id))));
  return outcome;
}
