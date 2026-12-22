import { Effect, type Extension, Facet, facetValue, mode } from "@editor-components/core";
import { editorError, mapPosOrNull, randomId, skipHistory } from "@editor-components/core/internal";

import type { Node } from "prosemirror-model";
import { type EditorState, PluginKey, type Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { givingWay, mediaAt, mediaInsertPoint, placeMedia } from "./commands";
import { uploadsOf } from "./plugin";
import { mediaAttrsOf, optionalTextAttr } from "./schema";
import { type MediaBlockSpec, type MediaSize, mediaSpec, specFor } from "./spec";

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
export const addUploads = Effect.define<readonly Upload[]>({ name: "addUploads" });
/** How far an upload has got. A transaction carries one for each upload that moved. */
export const uploadProgress = Effect.define<{ id: string; progress: number }>({ name: "uploadProgress" });
/** An upload failed, by id. */
export const uploadFailed = Effect.define<string>({ name: "uploadFailed" });
/** A failed upload is tried again, by id. */
export const uploadRetried = Effect.define<string>({ name: "uploadRetried" });
/** An upload over, with what it gave its block (`settle`). */
export const uploadDone = Effect.define<{ id: string; settle?: Record<string, unknown> | undefined }>({ name: "uploadDone" });
/** What an upload gave its block, to give it again if an undone block comes back (redo). */
export const uploadSettled = Effect.define<{ id: string; attrs: Record<string, unknown> }>({ name: "uploadSettled" });
/** Open the picker of the block at a position, or close it (null). */
export const pickerEffect = Effect.define<number | null>({ name: "pickerEffect", map: mapPosOrNull });
/** What other peers' presence says they are uploading, by id. */
export const peerUploads = Effect.define<ReadonlyMap<string, UploadPresenceStatus>>({ name: "peerUploads" });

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
export const setMediaPicker = (tr: Transaction, pos: number | null): Transaction => Effect.add(tr, pickerEffect.of(pos));

/** Where an upload under way is, as its uploader's presence says. */
export type UploadPresenceStatus = "uploading" | "failed";

/** One upload a peer is running, or holds after it failed: what travels in presence. */
export interface UploadPresenceEntry {
  /** The upload's id, as the block it fills in holds it in `upload`. */
  id: string;
  status: UploadPresenceStatus;
}

/**
 * How uploads under way travel between peers: in the binding's presence (a Yjs or Loro awareness,
 * automerge-repo's `Presence`), never in the document. Presence goes when its peer does, on a
 * disconnect or when it times out, so an upload whose uploader closed the page stops being anyone's.
 */
export interface UploadPresence {
  /** Say what this peer is uploading: the whole list each time it changes, `[]` when none are left. */
  publish(uploads: readonly UploadPresenceEntry[]): void;
  /**
   * Every other peer's uploads. `null` while this peer can't see the others (it is connecting, or
   * offline): the editor then keeps what it last knew rather than take everyone as gone.
   */
  read(): Iterable<UploadPresenceEntry> | null;
  /** Call `changed` whenever `read` may give something else. Returns what stops it. */
  subscribe(changed: () => void): () => void;
}

/**
 * Tell other peers which uploads this one is running, and hear which they are, through the binding's
 * presence: `uploadPresence.of(presence)`. The last one added wins.
 */
export const uploadPresence: Facet<UploadPresence, UploadPresence | undefined> = Facet.define<UploadPresence, UploadPresence | undefined>({
  name: "uploadPresence",
  combine: (inputs) => inputs[inputs.length - 1],
});

/* The app's upload: where a block's file goes, and what gives back its URL. */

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
const appUpload: Facet<MediaUpload, MediaUpload | undefined> = Facet.define<MediaUpload, MediaUpload | undefined>({
  name: "mediaUpload",
  combine: (inputs) => inputs[inputs.length - 1],
});

/**
 * Where files pasted, dropped or chosen in a picker go, for every media block without an `upload` of
 * its own: `mediaUpload(async (file, { onProgress, signal }) => ({ src: await put(file) }))`.
 * Without one, files become `data:` URLs.
 */
export const mediaUpload = (upload: MediaUpload): Extension => appUpload.of(upload);

/** A file as a `data:` URL: the upload when the app has none. */
const readAsDataURL: MediaUpload = (file, { signal }) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    const abort = () => reader.abort();
    // The signal may outlive the read: let go of it once the read is over.
    reader.onloadend = () => signal.removeEventListener("abort", abort);
    reader.onload = () =>
      typeof reader.result === "string"
        ? resolve({ src: reader.result })
        : reject(editorError("media/not-data-url", "Not read as a data: URL", { kind: TypeError }));
    reader.onerror = () => reject(reader.error);
    reader.onabort = () => reject(signal.reason);
    signal.addEventListener("abort", abort, { once: true });
    reader.readAsDataURL(file);
  });

/** Where a block's files upload: its own `upload`, else the app's, else into `data:` URLs. */
export const uploaderOf = (state: EditorState, own: MediaUpload | undefined): MediaUpload => own ?? facetValue(state, appUpload) ?? readAsDataURL;

/*
 * The uploads a view runs, beside it rather than in its state: their aborts and files, who waits for
 * each, and what they said that the next batch writes into the document.
 */

/** What a block keeps of an upload while it is under way: its id and the file's name. */
export const marker = (id: string, name: string) => ({ upload: id, uploadName: name });
/** What a block keeps of an upload that is over. */
export const SETTLED = { upload: null, uploadName: null };

/**
 * How long an upload stays in this peer's presence after it is over here, in ms. Presence and the
 * document travel apart, and some bindings send presence sooner (automerge-repo throttles its sync,
 * not its ephemeral messages): a peer that heard the upload leave presence before the document
 * change that ended it (its source, or its block deleted) would say it didn't finish.
 */
const SETTLE_GRACE = 5_000;

/** The attributes a size gives a block: its shape, and its width when it has none of its own and its spec doesn't keep the natural width. */
export function sizeAttrs(node: Node, { width, height }: MediaSize, spec?: MediaBlockSpec): Record<string, unknown> {
  if (!("aspectRatio" in node.attrs) || !(width > 0) || !(height > 0)) return {};
  const attrs: Record<string, unknown> = { aspectRatio: Math.round((width / height) * 10000) / 10000 };
  if (!spec?.naturalWidth && "width" in node.attrs && mediaAttrsOf(node).width === null) attrs.width = Math.round(width);
  return attrs;
}

/** Set `attrs` on the block at `pos` in `tr`. */
export const setAttrs = (tr: Transaction, pos: number, attrs: Record<string, unknown>) => {
  const node = tr.doc.nodeAt(pos);
  for (const [name, value] of Object.entries(attrs)) if (node && name in node.attrs) tr.setNodeAttribute(pos, name, value);
  return tr;
};

/** What the uploads have said since the last flush, to write in one transaction for every upload. */
interface Said {
  progress: Map<string, number>;
  shapes: Map<string, MediaSize>;
  failed: Set<string>;
  done: Map<string, { src: string; size: MediaSize | null }>;
}

const nothingSaid = (): Said => ({ progress: new Map(), shapes: new Map(), failed: new Set(), done: new Map() });

/**
 * What a flush writes: one transaction of the uploads' own, with their effects; and the new sources
 * of blocks that were there before, which go in after it as an undo step of their own.
 */
interface Batch {
  tr: Transaction;
  effects: Effect<unknown>[];
  replaced: { pos: number; attrs: Record<string, unknown> }[];
}

/** An upload still in the state, with its block and the block's spec. */
interface Found {
  upload: Upload;
  node: Node;
  spec: MediaBlockSpec;
}

/** The upload `id`, if it is still in the state, with its block in `tr`. */
function found(state: EditorState, tr: Transaction, id: string): Found | null {
  const upload = findUpload(state, id);
  const node = upload && tr.doc.nodeAt(upload.pos);
  const spec = node && mediaSpec(state, node.type.name);
  return upload && node && spec ? { upload, node, spec } : null;
}

/** A block the upload put in takes its shape at once, for every peer; one that was there takes it with its source. */
function writeShape(batch: Batch, { upload, node, spec }: Found, size: MediaSize) {
  const attrs = sizeAttrs(node, size, spec);
  if (upload.before || !Object.keys(attrs).length) return;
  setAttrs(batch.tr, upload.pos, attrs);
  batch.effects.push(uploadSettled.of({ id: upload.id, attrs }));
}

/** The block the upload runs in, and any copy of it pasted while it ran, which holds its marker too. */
export function holdersOf(doc: Node, upload: Upload): number[] {
  const holders = [upload.pos];
  doc.descendants((child, pos) => {
    if (pos !== upload.pos && optionalTextAttr(child, "upload") === upload.id) holders.push(pos);
    return !child.isTextblock;
  });
  return holders;
}

/** A block the upload put in stays marked, failed: its uploader has Retry. One that was there, and its copies, get back what it had. */
function writeFailure(batch: Batch, { upload }: Found) {
  if (upload.before) for (const pos of holdersOf(batch.tr.doc, upload)) setAttrs(batch.tr, pos, { ...upload.before, ...SETTLED });
  batch.effects.push(uploadFailed.of(upload.id));
}

/** The block takes its source: at once if the upload put it in; after the rest, as its own undo step, if it was there. */
function writeDone(batch: Batch, { upload, node, spec }: Found, { src, size }: { src: string; size: MediaSize | null }, fileAttrs: Record<string, unknown>) {
  const source = spec.source ?? "src";
  const holders = holdersOf(batch.tr.doc, upload);
  for (const pos of holders) setAttrs(batch.tr, pos, { ...upload.before, ...SETTLED });
  if (upload.before) {
    const attrs = { aspectRatio: null, ...fileAttrs, ...(size ? sizeAttrs(node, size, spec) : {}), [source]: src };
    for (const pos of holders) batch.replaced.push({ pos, attrs });
    // So a copy taken while it ran, pasted later, takes it too.
    batch.effects.push(uploadDone.of({ id: upload.id, settle: attrs }));
  } else {
    for (const pos of holders) setAttrs(batch.tr, pos, { [source]: src });
    batch.effects.push(uploadDone.of({ id: upload.id, settle: { [source]: src } }));
  }
}

/** The uploads a view runs: their aborts, who waits for each, what they said and haven't written yet, and what its presence lists. */
export class Uploads {
  readonly running = new Map<string, AbortController>();
  /**
   * The file of each upload this peer has, running, failed or stopped (kept for redo), by id: beside
   * the view, so the state holds only what can be compared and sent.
   */
  readonly files = new Map<string, File>();
  private waiting = new Map<string, ((uploaded: boolean) => void)[]>();
  private said = nothingSaid();
  private urgent = false;
  /** The frame progress waits for, or 0 for the task after this one where there are no frames; null while none waits. */
  private frame: number | null = null;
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
    this.said.progress.set(id, share);
    this.schedule(false);
  }
  shape(id: string, size: MediaSize) {
    this.said.shapes.set(id, size);
    this.schedule(true);
  }
  fail(id: string) {
    this.said.failed.add(id);
    this.schedule(true);
  }
  finish(id: string, src: string, size: MediaSize | null) {
    this.said.done.set(id, { src, size });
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
    } else if (!urgent && this.frame === null) {
      const win = this.view.dom.ownerDocument.defaultView;
      if (win) this.frame = win.requestAnimationFrame(() => this.flush());
      else {
        this.frame = 0;
        queueMicrotask(() => this.flush());
      }
    }
  }

  private flush() {
    this.urgent = false;
    this.frame = null;
    const said = this.said;
    this.said = nothingSaid();
    const { view } = this;
    if (view.isDestroyed) return;
    const { state } = view;
    const batch: Batch = { tr: state.tr, effects: [], replaced: [] };
    const find = (id: string) => found(state, batch.tr, id);
    for (const [id, size] of said.shapes) {
      const at = find(id);
      if (at) writeShape(batch, at, size);
    }
    for (const [id, share] of said.progress) if (find(id)) batch.effects.push(uploadProgress.of({ id, progress: share }));
    for (const id of said.failed) {
      const at = find(id);
      if (at) writeFailure(batch, at);
    }
    for (const [id, result] of said.done) {
      const at = find(id);
      if (at) writeDone(batch, at, result, this.fileAttrs(at.spec, id));
    }
    // Over before the state says so, so the view taking them out of its uploads stops nothing.
    for (const id of said.failed) this.over(id, false);
    for (const id of said.done.keys()) this.over(id, true);
    this.dispatch(batch);
  }

  /** An upload is over here: no longer running, and its waiters answered. */
  private over(id: string, uploaded: boolean) {
    this.running.delete(id);
    this.answer(id, uploaded);
  }

  /** The uploads' own transaction, outside the history; then the replaced sources, as a step of their own. */
  private dispatch({ tr, effects, replaced }: Batch) {
    const { view } = this;
    if (effects.length) view.dispatch(Effect.add(tr.docChanged ? mode.bookkeeping(tr) : skipHistory(tr), ...effects));
    if (!replaced.length) return;
    // The person's own step, in history, but no mode they switched to while it ran refuses it or records it.
    const next = mode.directEdit(mode.allowDocChange(view.state.tr));
    for (const { pos, attrs } of replaced) setAttrs(next, pos, attrs);
    view.dispatch(next);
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

  /** Presence was swapped for another: leave the old one at once, and tell the new one what this peer uploads. */
  movePresence(old: UploadPresence | undefined) {
    if (this.sent !== "[]") old?.publish([]);
    this.sent = "[]";
    this.publish();
  }

  /** Uploads whose transaction a filter refused (a length limit, a lock): never in the state, so let go of them now, presence included. */
  refused(uploads: readonly Upload[]) {
    for (const { id, preview } of uploads) {
      this.files.delete(id);
      this.current.delete(id);
      this.answer(id, false);
      URL.revokeObjectURL(preview);
    }
    this.publish();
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
    if (this.frame) this.view.dom.ownerDocument.defaultView?.cancelAnimationFrame(this.frame);
    this.frame = null;
    this.current.clear();
    if (this.sent !== "[]") presence?.publish([]);
    this.sent = "[]";
  }
}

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
 * Upload `upload`'s file into its block, one of `uploads`: the plugin's view starts it, for an
 * upload new in the state or one that comes back (redo). It reports how far it has got, measures the
 * file, and gives the block its source or marks the upload failed, through the view's batch. An
 * abort (its block went, or the editor closed) ends it at once, even if the app's upload doesn't
 * listen to `signal`.
 */
export async function runUpload(view: EditorView, uploads: Uploads, upload: Upload): Promise<void> {
  const node = view.state.doc.nodeAt(upload.pos);
  const spec = node && mediaSpec(view.state, node.type.name);
  const file = uploads.files.get(upload.id);
  if (!spec || !file) return uploads.answer(upload.id, false);
  const controller = new AbortController();
  const { signal } = controller;
  uploads.running.set(upload.id, controller);

  // Its shape, from the file, so the block keeps its box before the source loads.
  let size: MediaSize | null = null;
  const measuring = spec.measure?.(upload.preview, { ownerDocument: view.dom.ownerDocument, signal }).then(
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
    src = (await Promise.race([uploaderOf(view.state, spec.upload)(file, { onProgress, signal }), aborted.promise])).src;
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

/* What a block filling in from a file shows: this peer's upload, or another's as presence says. */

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
  const local = uploadOf(state, pos);
  if (local)
    return {
      status: local.failed ? "failed" : "uploading",
      local: true,
      name: local.name,
      preview: local.preview,
      progress: local.failed ? null : local.progress,
    };
  const node = state.doc.nodeAt(pos);
  const id = node && optionalTextAttr(node, "upload");
  if (!node || id === null) return null;
  const name = optionalTextAttr(node, "uploadName");
  const peers = mediaKey.getState(state)?.peers;
  const status = !facetValue(state, uploadPresence) ? "stale" : peers ? (peers.get(id) ?? "stale") : "uploading";
  return { status, local: false, name, preview: null, progress: null };
}

/* Uploading files into media blocks: new blocks for dropped and pasted files, a block's source, a retry. */

/**
 * Upload files and put each in as the media block that takes it (an image file as an image, a
 * video as a video, any other file as a file block), one after another in the order given, where
 * they were dropped or pasted (`pos`), or at the selection, in place of the empty line the cursor is
 * on as `mediaBlock.insert` puts a block. Each block goes in at once and shows its file while it uploads; other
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
  if (!mediaKey.getState(state) || !uploads || !mode.isEditable(state)) return false;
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
  view.dispatch(Effect.add(tr, addUploads.of(started)).scrollIntoView());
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

/** `mediaBlock.replace`, with `attrs` (an alt the picker was given) going in with the file's, or not at all. */
export function replaceMediaWith(view: EditorView, file: File, pos?: number, attrs: Record<string, unknown> = {}): Promise<boolean> {
  const block = blockAt(view.state, pos);
  if (!block || !mediaKey.getState(view.state) || !mode.isEditable(view.state) || !block.spec.accept?.(file)) return Promise.resolve(false);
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
  if (running) Effect.add(tr, uploadDone.of({ id: running.id, settle: takeOver }));
  view.dispatch(Effect.add(mode.bookkeeping(tr), addUploads.of([upload])));
  return startedIn(view.state, uploads, [upload]) ? outcome : Promise.resolve(false);
}

/** Upload again the file that failed to upload into the media block at `pos` (the selected one by default). Resolves with whether it uploaded. */
export function retryMediaUpload(view: EditorView, pos?: number): Promise<boolean> {
  const block = blockAt(view.state, pos);
  const failed = block && uploadOf(view.state, block.pos);
  const uploads = uploadsOf(view);
  if (!block || !failed?.failed || !uploads || !mode.isEditable(view.state)) return Promise.resolve(false);
  const outcome = uploads.outcome(failed.id);
  // A block it put in is still marked; one that was there took back what it had, and takes the file again.
  const tr = failed.before
    ? mode.bookkeeping(setAttrs(view.state.tr, block.pos, { ...uploads.fileAttrs(block.spec, failed.id), ...marker(failed.id, failed.name) }))
    : view.state.tr;
  view.dispatch(skipHistory(Effect.add(tr, uploadRetried.of(failed.id))));
  return outcome;
}
