import { addEffects, allowDocChange, defineFacet, type Effect, type Extension, type Facet, facetValue, isEditable } from "@editor-components/core";
import type { Node } from "prosemirror-model";
import type { EditorState, Transaction } from "prosemirror-state";
import { insertPoint } from "prosemirror-transform";
import type { EditorView } from "prosemirror-view";
import { type MediaBlockSpec, type MediaSize, mediaBlocks, mediaSpec } from "./blocks";
import { type UploadPresence, type UploadPresenceStatus, uploadPresence } from "./presence";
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

/** Where the block filling in from a file is, and how far it has got: what its view shows. */
export interface MediaUploadState {
  /**
   * `uploading`; `failed`, here or on the peer that uploaded it; or `stale`: the document says it
   * is uploading, but no peer is (its uploader closed the page or went offline mid-upload), so it
   * won't finish.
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

/**
 * The upload filling in the block at `pos`: this peer's, or another's, as the document and
 * `uploadPresence` say; null when none is. Another peer's upload is `uploading` or `failed` as its
 * presence says, and `stale` once no peer's presence has it. Until presence has said (the editor is
 * connecting), it is taken as uploading; with no `uploadPresence` at all, this peer takes itself as
 * the only one writing, so an upload it isn't running is `stale`.
 */
export function mediaUploadAt(state: EditorState, pos: number): MediaUploadState | null {
  const local = uploadAt(state, pos);
  if (local)
    return {
      status: local.failed ? "failed" : "uploading",
      local: true,
      name: local.name,
      preview: local.preview,
      progress: local.failed ? null : local.progress,
    };
  const node = state.doc.nodeAt(pos);
  const id: unknown = node?.attrs.upload;
  if (!node || typeof id !== "string") return null;
  const name: unknown = node.attrs.uploadName;
  const peers = mediaKey.getState(state)?.peers;
  const status = !facetValue(state, uploadPresence) ? "stale" : peers ? (peers.get(id) ?? "stale") : "uploading";
  return { status, local: false, name: typeof name === "string" ? name : null, preview: null, progress: null };
}

/** What a block keeps of an upload while it is under way: its id and the file's name. */
const marker = (id: string, name: string) => ({ upload: id, uploadName: name });
/** What a block keeps of an upload that is over. */
export const SETTLED = { upload: null, uploadName: null };

/**
 * How long an upload stays in this peer's presence after it is over here, in ms. Presence and the
 * document travel apart, and some bindings send presence sooner (automerge-repo throttles its sync,
 * not its ephemeral messages): a peer that heard the upload leave presence before the document
 * change that ended it (its source, or its block deleted) would say it didn't finish.
 */
const SETTLE_GRACE = 5_000;

const newId = () => (typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2));

/** The attributes a size gives a block: its shape, and its width when it has none of its own and its spec doesn't keep the natural width. */
export function sizeAttrs(node: Node, { width, height }: MediaSize, spec?: MediaBlockSpec): Record<string, unknown> {
  if (!("aspectRatio" in node.attrs) || !(width > 0) || !(height > 0)) return {};
  const attrs: Record<string, unknown> = { aspectRatio: Math.round((width / height) * 10000) / 10000 };
  if (!spec?.naturalWidth && "width" in node.attrs && node.attrs.width === null) attrs.width = Math.round(width);
  return attrs;
}

/** Set `attrs` on the block at `pos` in `tr`. */
const setAttrs = (tr: Transaction, pos: number, attrs: Record<string, unknown>) => {
  const node = tr.doc.nodeAt(pos);
  for (const [name, value] of Object.entries(attrs)) if (node && name in node.attrs) tr.setNodeAttribute(pos, name, value);
  return tr;
};

/**
 * A write an upload makes on its own (its shape, its source going in, its marker coming off): never
 * the person's, so no mode refuses it and none records it as a suggestion, and undo skips it.
 */
const bookkeeping = (tr: Transaction) => allowDocChange(tr).setMeta("addToHistory", false);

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

/** What an upload has said since the last flush, to write in one transaction for every upload. */
interface Pending {
  progress: Map<string, number>;
  shapes: Map<string, MediaSize>;
  failed: Set<string>;
  done: Map<string, { src: string; size: MediaSize | null }>;
}

/**
 * The uploads a view runs: their aborts, who waits for each, what they said and haven't written
 * yet, and what its presence lists. One per view, so a plugin drawn again (a
 * compartment reconfigured) finds its uploads still going.
 */
class Uploads {
  readonly running = new Map<string, AbortController>();
  /**
   * The file of each upload this peer has, running, failed or stopped (kept for redo), by id: beside
   * the view, so the state holds only what can be compared and sent.
   */
  readonly files = new Map<string, File>();
  private waiting = new Map<string, ((uploaded: boolean) => void)[]>();
  private pending: Pending = { progress: new Map(), shapes: new Map(), failed: new Set(), done: new Map() };
  private urgent = false;
  private frame = false;
  /** This peer's uploads as presence last had them, those over here still listed a while, and what went out. */
  private current = new Map<string, UploadPresenceStatus>();
  private leaving = new Map<string, { status: UploadPresenceStatus; timer: ReturnType<typeof setTimeout> }>();
  private sent = "[]";

  constructor(private view: EditorView) {}

  /** A promise of whether the upload `id` puts its source in; false once it fails or stops. */
  outcome(id: string): Promise<boolean> {
    return new Promise((resolve) => {
      const list = this.waiting.get(id);
      if (list) list.push(resolve);
      else this.waiting.set(id, [resolve]);
    });
  }

  answer(id: string, uploaded: boolean) {
    for (const resolve of this.waiting.get(id) ?? []) resolve(uploaded);
    this.waiting.delete(id);
  }

  /** Stop an upload if it runs, and answer whoever still waits for it. */
  stop(id: string) {
    this.running.get(id)?.abort();
    this.running.delete(id);
    this.answer(id, false);
  }

  progress(id: string, share: number) {
    this.pending.progress.set(id, share);
    this.schedule(false);
  }
  shape(id: string, size: MediaSize) {
    this.pending.shapes.set(id, size);
    this.schedule(true);
  }
  fail(id: string) {
    this.pending.failed.add(id);
    this.schedule(true);
  }
  finish(id: string, src: string, size: MediaSize | null) {
    this.pending.done.set(id, { src, size });
    this.schedule(true);
  }

  /**
   * Write what the uploads said: a block's source and the end of its upload at once, progress by the
   * next frame, every upload's in one transaction. Outside a frame (a hidden page draws none), the
   * end of an upload still goes in at once.
   */
  private schedule(urgent: boolean) {
    if (urgent && !this.urgent) {
      this.urgent = true;
      queueMicrotask(() => this.flush());
    } else if (!urgent && !this.frame) {
      this.frame = true;
      if (typeof requestAnimationFrame === "function") requestAnimationFrame(() => this.flush());
      else queueMicrotask(() => this.flush());
    }
  }

  private flush() {
    this.urgent = this.frame = false;
    const { progress, shapes, failed, done } = this.pending;
    this.pending = { progress: new Map(), shapes: new Map(), failed: new Set(), done: new Map() };
    const { view } = this;
    if (view.isDestroyed) return;
    const { state } = view;
    const tr = state.tr;
    const effects: Effect<unknown>[] = [];
    // A block that was there takes its new source as an undo step of its own, after the rest.
    const replaced: { pos: number; attrs: Record<string, unknown> }[] = [];
    const each = <T>(entries: Iterable<[string, T]>, write: (upload: Upload, node: Node, spec: MediaBlockSpec, value: T) => void) => {
      for (const [id, value] of entries) {
        const upload = findUpload(state, id);
        const node = upload && tr.doc.nodeAt(upload.pos);
        const spec = node && mediaSpec(state, node.type.name);
        if (upload && node && spec) write(upload, node, spec, value);
      }
    };
    // A block the upload put in takes its shape at once, for every peer; one that was there, with its source.
    each(shapes, (upload, node, spec, size) => {
      const attrs = sizeAttrs(node, size, spec);
      if (upload.before || !Object.keys(attrs).length) return;
      setAttrs(tr, upload.pos, attrs);
      effects.push(uploadSettled.of({ id: upload.id, attrs }));
    });
    each(progress, (upload, _node, _spec, share) => effects.push(uploadProgress.of({ id: upload.id, progress: share })));
    // A block it put in stays marked, failed: its uploader has Retry; one that was there gets back what it had.
    each(
      [...failed].map((id) => [id, null]),
      (upload) => {
        if (upload.before) setAttrs(tr, upload.pos, { ...upload.before, ...SETTLED });
        effects.push(uploadFailed.of(upload.id));
      },
    );
    each(done, (upload, node, spec, { src, size }) => {
      const source = spec.source ?? "src";
      setAttrs(tr, upload.pos, { ...upload.before, ...SETTLED });
      if (upload.before) {
        replaced.push({
          pos: upload.pos,
          attrs: { aspectRatio: null, ...this.fileAttrs(spec, upload.id), ...(size ? sizeAttrs(node, size, spec) : {}), [source]: src },
        });
        effects.push(uploadDone.of({ id: upload.id }));
      } else {
        setAttrs(tr, upload.pos, { [source]: src });
        effects.push(uploadDone.of({ id: upload.id, settle: { [source]: src } }));
      }
    });
    // Over before the state says so, so the view taking them out of its uploads stops nothing.
    for (const id of failed) {
      this.running.delete(id);
      this.answer(id, false);
    }
    for (const id of done.keys()) {
      this.running.delete(id);
      this.answer(id, true);
    }
    if (effects.length) view.dispatch(addEffects(tr.docChanged ? bookkeeping(tr) : tr.setMeta("addToHistory", false), ...effects));
    if (replaced.length) {
      const next = view.state.tr;
      for (const { pos, attrs } of replaced) setAttrs(next, pos, attrs);
      view.dispatch(next);
    }
  }

  /**
   * Tell other peers what this one is uploading, when that changed: its uploads in the state, and
   * `adding`, about to go in. An upload comes into presence before the document change that marks
   * its block goes out, so no peer sees the mark without it; it leaves `SETTLE_GRACE` after it is
   * over here.
   */
  publish(adding: readonly Upload[] = []) {
    const presence = this.view.isDestroyed ? undefined : facetValue(this.view.state, uploadPresence);
    if (!presence) return;
    const current = new Map<string, UploadPresenceStatus>();
    for (const upload of [...(mediaKey.getState(this.view.state)?.uploads ?? []), ...adding]) current.set(upload.id, upload.failed ? "failed" : "uploading");
    for (const [id, status] of this.current)
      if (!current.has(id) && !this.leaving.has(id))
        this.leaving.set(id, {
          status,
          timer: setTimeout(() => {
            this.leaving.delete(id);
            this.publish();
          }, SETTLE_GRACE),
        });
    for (const id of current.keys()) {
      clearTimeout(this.leaving.get(id)?.timer);
      this.leaving.delete(id);
    }
    this.current = current;
    const entries = [...current, ...[...this.leaving].map(([id, { status }]) => [id, status] as const)].map(([id, status]) => ({ id, status }));
    const key = JSON.stringify(entries);
    if (key === this.sent) return;
    this.sent = key;
    presence.publish(entries);
  }

  /** What the block's spec takes from the upload's file. */
  fileAttrs(spec: MediaBlockSpec, id: string): Record<string, unknown> {
    const file = this.files.get(id);
    return (file && spec.fileAttrs?.(file)) ?? {};
  }

  /** The view is gone: stop every upload, let go of the files, and take them out of presence at once, as the peer is gone. */
  destroy(presence: UploadPresence | undefined) {
    for (const id of [...this.running.keys()]) this.stop(id);
    this.files.clear();
    for (const id of [...this.waiting.keys()]) this.answer(id, false);
    for (const { timer } of this.leaving.values()) clearTimeout(timer);
    this.leaving.clear();
    this.current.clear();
    if (this.sent !== "[]") presence?.publish([]);
    this.sent = "[]";
  }
}

const views = new WeakMap<EditorView, Uploads>();
export const uploadsOf = (view: EditorView): Uploads => {
  let uploads = views.get(view);
  if (!uploads) views.set(view, (uploads = new Uploads(view)));
  return uploads;
};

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
  const node = view.state.doc.nodeAt(upload.pos);
  const spec = node && mediaSpec(view.state, node.type.name);
  const file = uploads.files.get(upload.id);
  if (!spec || !file) return uploads.answer(upload.id, false);
  const controller = new AbortController();
  const { signal } = controller;
  uploads.running.set(upload.id, controller);

  // Its shape, from the file, so the block keeps its box before the source loads.
  let size: MediaSize | null = null;
  const measuring = spec.measure?.(upload.preview).then(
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
    const id = newId();
    const block = type.create({ ...attrs, ...spec.fileAttrs?.(file), ...marker(id, file.name) });
    tr.insert(at, block);
    next = at + block.nodeSize;
    taken.set(id, file);
    started.push({ id, pos: at, name: file.name, preview: URL.createObjectURL(file), progress: null, failed: false, before: null });
  }
  if (!started.length) return false;
  const uploads = uploadsOf(view);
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
  const upload: Upload = { id: newId(), pos: block.pos, name: file.name, preview: URL.createObjectURL(file), progress: null, failed: false, before };
  const uploads = uploadsOf(view);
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
  if (!block || !failed?.failed) return Promise.resolve(false);
  const uploads = uploadsOf(view);
  const outcome = uploads.outcome(failed.id);
  // A block it put in is still marked; one that was there took back what it had, and takes the file again.
  const tr = failed.before
    ? bookkeeping(setAttrs(view.state.tr, block.pos, { ...uploads.fileAttrs(block.spec, failed.id), ...marker(failed.id, failed.name) }))
    : view.state.tr;
  view.dispatch(addEffects(tr, uploadRetried.of(failed.id)).setMeta("addToHistory", false));
  return outcome;
}
