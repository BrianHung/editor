import { addEffects, facetValue, isEditable } from "@editor-components/core";
import type { EditorState } from "prosemirror-state";
import { insertPoint } from "prosemirror-transform";
import type { EditorView } from "prosemirror-view";
import { type MediaBlockSpec, type MediaSize, mediaBlocks, mediaSpec } from "./blocks";
import { addUploads, mediaKey, type Upload, uploadAt, uploadDone, uploadRetried } from "./state";
import { type MediaUploadProgress, uploaderOf } from "./uploader";
import { uploadsOf } from "./plugin";
import { bookkeeping, marker, setAttrs } from "./uploads";

/** 12 random hex characters, from `getRandomValues`, which works on plain-http pages too. */
const randomId = (): string => Array.from(crypto.getRandomValues(new Uint8Array(6)), (byte) => byte.toString(16).padStart(2, "0")).join("");

/* Uploading files into media blocks: new blocks for dropped and pasted files, a block's source, a retry. */

/**
 * Where a block goes for a point: in place of an empty line (kept below it, for the next words), or
 * after the block the point is in. Inside columns and other containers, it stays in theirs.
 */
export function mediaInsertPoint(state: EditorState, pos: number, name: string): number | null {
  const type = state.schema.nodes[name];
  if (!type) return null;
  const $pos = state.doc.resolve(pos);
  let depth = $pos.depth;
  while (depth > 0 && !$pos.node(depth).isTextblock) depth--;
  if (depth === 0) return insertPoint(state.doc, pos, type);
  const empty = $pos.node(depth).content.size === 0;
  return insertPoint(state.doc, empty ? $pos.before(depth) : $pos.after(depth), type);
}

/** The first media block that takes a file. */
export const specFor = (state: EditorState, file: File): MediaBlockSpec | undefined => facetValue(state, mediaBlocks).find((spec) => spec.accept?.(file));

/** A promise that rejects when `signal` aborts, with what stops listening. */
function whenAborted(signal: AbortSignal): { promise: Promise<never>; dispose: () => void } {
  let dispose = () => {};
  const promise = new Promise<never>((_resolve, reject) => {
    const abort = () => reject(signal.reason);
    signal.addEventListener("abort", abort, { once: true });
    dispose = () => signal.removeEventListener("abort", abort);
  });
  // Nobody awaits it once the upload settles first.
  promise.catch(() => {});
  return { promise, dispose };
}

/**
 * Upload `upload`'s file into its block: the plugin's view starts it, for an upload new in the
 * state or one that comes back (redo). It reports how far it has got, measures the file, and gives
 * the block its source or marks the upload failed, through the view's batch. An abort (its block
 * went, or the editor closed) ends it at once, even if the app's upload doesn't listen to `signal`.
 */
export async function runUpload(view: EditorView, upload: Upload): Promise<void> {
  const uploads = uploadsOf(view);
  if (!uploads) return;
  const node = view.state.doc.nodeAt(upload.pos);
  const spec = node && mediaSpec(view.state, node.type.name);
  const file = uploads.files.get(upload.id);
  if (!spec || !file) return uploads.answer(upload.id, false);
  const controller = new AbortController();
  const { signal } = controller;
  uploads.running.set(upload.id, controller);

  // Its shape, from the file, so the block keeps its box before the source loads.
  let size: MediaSize | null = null;
  const measuring = spec.measure?.(upload.preview, view.dom.ownerDocument).then(
    (measured) => {
      if (!measured || signal.aborted) return;
      size = measured;
      uploads.shape(upload.id, measured);
    },
    () => {},
  );

  let last = -1;
  const onProgress = ({ loaded, total }: MediaUploadProgress) => {
    // Whole percents: a progress event per packet needn't be a transaction per packet.
    const percent = Math.round((total > 0 ? Math.min(1, Math.max(0, loaded / total)) : 0) * 100);
    if (signal.aborted || percent === last) return;
    last = percent;
    uploads.progress(upload.id, percent / 100);
  };
  const aborted = whenAborted(signal);
  let src: string | null = null;
  try {
    src = (await Promise.race([uploaderOf(view.state, spec)(file, { onProgress, signal }), aborted.promise])).src;
  } catch {
    // Failed, or stopped: said below.
  } finally {
    aborted.dispose();
  }
  // Stopped: whoever stopped it answered.
  if (signal.aborted) return;
  // A replaced source's shape goes in with it; the file has almost always said by now.
  if (upload.before && measuring) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([measuring, new Promise((resolve) => (timer = setTimeout(resolve, 250)))]);
    clearTimeout(timer);
  }
  if (signal.aborted) return;
  // Still running until the batch writes it, so nothing starts it again meanwhile.
  if (src) uploads.finish(upload.id, src, size);
  else uploads.fail(upload.id);
}

/**
 * Upload files and put each in as the media block that takes it (an image file as an image, a
 * video as a video, any other file as a file block), one after another in the order given, where
 * they were dropped or pasted. Each block goes in at once and shows its file while it uploads; other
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
    const point: number | null = next === null ? mediaInsertPoint(state, pos ?? state.selection.from, spec.name) : null;
    const at: number | null = next ?? (point === null ? null : tr.mapping.map(point));
    if (at === null) continue;
    const id = randomId();
    const block = type.create({ ...attrs, ...spec.fileAttrs?.(file), ...marker(id, file.name) });
    tr.insert(at, block);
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
