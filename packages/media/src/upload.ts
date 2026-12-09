import { addEffects, defineFacet, type Extension, type Facet, facetValue } from "@editor-components/core";
import type { Node } from "prosemirror-model";
import type { EditorState, Transaction } from "prosemirror-state";
import { insertPoint } from "prosemirror-transform";
import type { EditorView } from "prosemirror-view";
import { type MediaBlockSpec, type MediaSize, mediaBlocks, mediaSpec } from "./blocks";
import { addUploads, findUpload, mediaKey, type Upload, uploadAt, uploadDone, uploadFailed, uploadProgress, uploadRetried, uploadSettled } from "./state";

/** How far a file has uploaded, as an `XMLHttpRequest`'s progress event says it. */
export interface MediaUploadProgress {
  loaded: number;
  total: number;
}

/** What an upload is given besides its file. */
export interface MediaUploadOptions {
  /** Call as it goes, for blocks that show how far it has got. */
  onProgress: (progress: MediaUploadProgress) => void;
  /** Aborted when the upload is no longer wanted: its block was deleted or undone, or the editor closed. */
  signal: AbortSignal;
}

/**
 * The app's upload: send a file to its storage and give back the URL the block keeps. Call
 * `onProgress` as it goes, and stop when `signal` aborts. A rejected promise is a failed upload.
 */
export type MediaUpload = (file: File, options: MediaUploadOptions) => Promise<{ src: string }>;

/** The app's upload for every media block without one of its own. The last one added wins. */
const mediaUpload: Facet<MediaUpload, MediaUpload | undefined> = defineFacet<MediaUpload, MediaUpload | undefined>({
  static: true,
  name: "mediaUpload",
  combine: (inputs) => inputs[inputs.length - 1],
});

/**
 * Where files pasted, dropped or chosen in a picker go, for every media block without an `upload` of
 * its own: `defineMediaUpload(async (file, { onProgress, signal }) => ({ src: await put(file) }))`.
 * Without one, files become `data:` URLs.
 */
export const defineMediaUpload = (upload: MediaUpload): Extension<never, never> => mediaUpload.of(upload);

/** A file as a `data:` URL: the upload when the app has none. */
const readAsDataURL: MediaUpload = (file, { signal }) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => (typeof reader.result === "string" ? resolve({ src: reader.result }) : reject(new TypeError("Not read as a data: URL")));
    reader.onerror = () => reject(reader.error);
    reader.onabort = () => reject(signal.reason);
    signal.addEventListener("abort", () => reader.abort(), { once: true });
    reader.readAsDataURL(file);
  });

/** Where a block's files upload: its own `upload`, else the app's, else into `data:` URLs. */
const uploaderOf = (state: EditorState, spec: MediaBlockSpec): MediaUpload => spec.upload ?? facetValue(state, mediaUpload) ?? readAsDataURL;

/** How often an uploader renews its lease on the blocks it fills in, in ms. */
export const LEASE_RENEW = 15_000;
/**
 * How long a peer waits for a lease to be renewed before it takes the upload as abandoned, in ms.
 * Past a minute: a browser runs a hidden page's timers as seldom as once a minute.
 */
export const LEASE_TIMEOUT = 120_000;

/** Where the block filling in from a file is, and how far it has got: what its view shows. */
export interface MediaUploadState {
  /**
   * `uploading`; `failed`, here or on the peer that uploaded it; or `stale`: another peer's upload
   * whose uploader stopped saying it is still at it (it closed the page), so it won't finish.
   */
  status: "uploading" | "failed" | "stale";
  /**
   * This peer is uploading it: it has the file's `preview` and the upload's `progress`, and Retry
   * when it fails. Another peer's upload has only its status and name.
   */
  local: boolean;
  /** The file's name, as the document keeps it while it uploads. */
  name: string | null;
  /** The file's object URL, to show until the block's source is in. */
  preview: string | null;
  /** The share uploaded, 0 to 1, once the upload has said. */
  progress: number | null;
}

/** The upload filling in the block at `pos`: this peer's, or another's as the document says; null when none is. */
export function mediaUploadAt(state: EditorState, pos: number): MediaUploadState | null {
  const local = uploadAt(state, pos);
  if (local)
    return {
      status: local.failed ? "failed" : "uploading",
      local: true,
      name: local.file.name,
      preview: local.preview,
      progress: local.failed ? null : local.progress,
    };
  const node = state.doc.nodeAt(pos);
  const id: unknown = node?.attrs.upload;
  if (!node || typeof id !== "string") return null;
  const name: unknown = node.attrs.uploadName;
  const status = node.attrs.uploadLease == null ? "failed" : mediaKey.getState(state)?.stale.has(id) ? "stale" : "uploading";
  return { status, local: false, name: typeof name === "string" ? name : null, preview: null, progress: null };
}

/** What a block keeps of an upload while it is under way: its id, the file's name, and a fresh lease. */
const marker = (id: string, file: File) => ({ upload: id, uploadName: file.name, uploadLease: Date.now() });

/** The aborts of the uploads each view runs. */
const running = new WeakMap<EditorView, Map<string, AbortController>>();
export const controllersOf = (view: EditorView): Map<string, AbortController> => {
  let map = running.get(view);
  if (!map) running.set(view, (map = new Map()));
  return map;
};

const newId = () => (typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2));

/** The attributes a size gives a block: its shape, and its width when it has none of its own. */
export function sizeAttrs(node: Node, { width, height }: MediaSize): Record<string, unknown> {
  if (!("aspectRatio" in node.attrs) || !(width > 0) || !(height > 0)) return {};
  const attrs: Record<string, unknown> = { aspectRatio: Math.round((width / height) * 10000) / 10000 };
  if ("width" in node.attrs && node.attrs.width === null) attrs.width = Math.round(width);
  return attrs;
}

/** Set `attrs` on the block at `pos` in `tr`. */
const setAttrs = (tr: Transaction, pos: number, attrs: Record<string, unknown>) => {
  const node = tr.doc.nodeAt(pos);
  for (const [name, value] of Object.entries(attrs)) if (node && name in node.attrs) tr.setNodeAttribute(pos, name, value);
  return tr;
};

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

/**
 * Upload a file into the block holding `upload.id`, saying how far it has got, and give the block
 * its source. A block the upload put in takes the source outside the history, so undo takes the
 * block out; a block that was there takes it, with the file's attributes, as one undo step. A
 * failure leaves the block as it was, with Retry here. Resolves with whether the source is in.
 */
async function run(view: EditorView, spec: MediaBlockSpec, upload: Upload): Promise<boolean> {
  const { id, file, preview } = upload;
  const controller = new AbortController();
  controllersOf(view).set(id, controller);
  const live = () => !view.isDestroyed && !controller.signal.aborted && findUpload(view.state, id);

  // Its shape, from the file, so the block keeps its box before the source loads. A block the
  // upload put in takes it at once, for every peer; one that was there takes it with its source.
  let measured: Record<string, unknown> = {};
  const measuring = spec.measure?.(preview).then(
    (size) => {
      const found = size && live();
      const node = found && view.state.doc.nodeAt(found.pos);
      if (!found || !node || !size) return;
      measured = sizeAttrs(node, size);
      if (upload.before || !Object.keys(measured).length) return;
      view.dispatch(addEffects(setAttrs(view.state.tr, found.pos, measured), uploadSettled.of({ id, attrs: measured })).setMeta("addToHistory", false));
    },
    () => {},
  );

  let last = -1;
  const onProgress = ({ loaded, total }: MediaUploadProgress) => {
    const share = total > 0 ? Math.min(1, Math.max(0, loaded / total)) : 0;
    // Whole percents: a progress event per packet needn't be a transaction per packet.
    if (!live() || Math.round(share * 100) === last) return;
    last = Math.round(share * 100);
    view.dispatch(addEffects(view.state.tr, uploadProgress.of({ id, progress: last / 100 })));
  };
  // Other peers take an upload whose lease goes unrenewed as abandoned; while this one runs, renew it.
  const renew = setInterval(() => {
    const found = live();
    if (found) view.dispatch(setAttrs(view.state.tr, found.pos, { uploadLease: Date.now() }).setMeta("addToHistory", false));
  }, LEASE_RENEW);
  let src: string | null = null;
  try {
    src = (await uploaderOf(view.state, spec)(file, { onProgress, signal: controller.signal })).src;
  } catch {
    // Said below: the block keeps what it had, marked failed here.
  } finally {
    clearInterval(renew);
  }
  // A replaced source's shape goes in with it; the file has almost always said by now.
  if (upload.before) await Promise.race([measuring, new Promise((resolve) => setTimeout(resolve, 250))]);
  controllersOf(view).delete(id);
  const found = live();
  // Its block was deleted or undone, or the editor closed: the plugin let it go.
  if (!found) return false;
  const pos = found.pos;
  const source = spec.source ?? "src";
  if (!src) {
    // Out of the history. A block the upload put in stays marked, its lease ended, so every peer
    // sees it failed; one that was there gets back what it had before the file.
    const failed = upload.before ? { ...upload.before, upload: null, uploadName: null, uploadLease: null } : { uploadLease: null };
    view.dispatch(addEffects(setAttrs(view.state.tr, pos, failed).setMeta("addToHistory", false), uploadFailed.of(id)));
    return false;
  }
  // Out of the history: the block is no longer uploading, and has what it had before the file.
  const settle = setAttrs(view.state.tr, pos, { ...upload.before, upload: null, uploadName: null, uploadLease: null }).setMeta("addToHistory", false);
  const attrs = { ...(upload.before ? { aspectRatio: null, ...spec.fileAttrs?.(file), ...measured } : {}), [source]: src };
  if (upload.before) {
    view.dispatch(addEffects(settle, uploadDone.of({ id })));
    view.dispatch(setAttrs(view.state.tr, pos, attrs));
  } else {
    view.dispatch(addEffects(setAttrs(settle, pos, attrs), uploadDone.of({ id, settle: attrs })));
  }
  // The block draws from its own URL now; give the preview's memory back once it has.
  setTimeout(() => URL.revokeObjectURL(preview), 1000);
  return true;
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
  if (!mediaKey.getState(state)) return false;
  const tr = state.tr;
  const started: { spec: MediaBlockSpec; upload: Upload }[] = [];
  let next: number | null = null;
  for (const file of files) {
    const spec = specFor(state, file);
    if (!spec) continue;
    const point: number | null = next === null ? mediaInsertPoint(state, pos ?? state.selection.from, spec.name) : null;
    const at: number | null = next ?? (point === null ? null : tr.mapping.map(point));
    if (at === null) continue;
    const id = newId();
    const type = state.schema.nodes[spec.name];
    if (!type) continue;
    const block = type.create({ ...attrs, ...spec.fileAttrs?.(file), ...marker(id, file) });
    tr.insert(at, block);
    next = at + block.nodeSize;
    started.push({ spec, upload: { id, pos: at, file, preview: URL.createObjectURL(file), progress: null, failed: false, before: null } });
  }
  if (!started.length) return false;
  view.dispatch(addEffects(tr, addUploads.of(started.map((s) => s.upload))).scrollIntoView());
  await Promise.all(started.map(({ spec, upload }) => run(view, spec, upload)));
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
export async function replaceMedia(view: EditorView, file: File, pos?: number): Promise<boolean> {
  const block = blockAt(view.state, pos);
  if (!block || !mediaKey.getState(view.state) || !block.spec.accept?.(file)) return false;
  const { node, spec } = block;
  const fileAttrs = spec.fileAttrs?.(file) ?? {};
  const before = Object.fromEntries(Object.keys(fileAttrs).map((name) => [name, node.attrs[name]]));
  const upload: Upload = { id: newId(), pos: block.pos, file, preview: URL.createObjectURL(file), progress: null, failed: false, before };
  // A failed upload into this block gives way to this one.
  const failed = uploadAt(view.state, block.pos);
  if (failed) view.dispatch(addEffects(view.state.tr, uploadDone.of({ id: failed.id })));
  view.dispatch(
    addEffects(setAttrs(view.state.tr, block.pos, { ...fileAttrs, ...marker(upload.id, file) }), addUploads.of([upload])).setMeta("addToHistory", false),
  );
  return run(view, spec, upload);
}

/** Upload again the file that failed to upload into the media block at `pos` (the selected one by default). Resolves with whether it uploaded. */
export async function retryMediaUpload(view: EditorView, pos?: number): Promise<boolean> {
  const block = blockAt(view.state, pos);
  const failed = block && uploadAt(view.state, block.pos);
  if (!block || !failed?.failed) return false;
  const attrs = { ...(failed.before ? block.spec.fileAttrs?.(failed.file) : {}), ...marker(failed.id, failed.file) };
  view.dispatch(addEffects(setAttrs(view.state.tr, block.pos, attrs), uploadRetried.of(failed.id)).setMeta("addToHistory", false));
  return run(view, block.spec, { ...failed, failed: false, progress: null });
}
