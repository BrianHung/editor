import { StateEffect, mode, skipHistory } from "@editor-components/core";
import type { Node } from "prosemirror-model";
import type { EditorState, Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { mediaAttrsOf, optionalTextAttr, type MediaBlockSpec, type MediaSize, mediaSpec } from "./schema";
import { findUpload, mediaKey, type Upload, uploadDone, uploadFailed, uploadProgress, uploadSettled } from "./upload-state";
import { type MediaUploadProgress, type UploadPresence, type UploadPresenceStatus, uploadPresence, uploaderOf } from "./uploader";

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
  /** Each failed upload, with what the app's upload rejected with. */
  failed: Map<string, unknown>;
  done: Map<string, { src: string; size: MediaSize | null }>;
}

const nothingSaid = (): Said => ({ progress: new Map(), shapes: new Map(), failed: new Map(), done: new Map() });

/**
 * What a flush writes: one transaction of the uploads' own, with their effects; and the new sources
 * of blocks that were there before, which go in after it as an undo step of their own.
 */
interface Batch {
  tr: Transaction;
  effects: StateEffect<unknown>[];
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
function writeFailure(batch: Batch, { upload }: Found, error: unknown) {
  if (upload.before) for (const pos of holdersOf(batch.tr.doc, upload)) setAttrs(batch.tr, pos, { ...upload.before, ...SETTLED });
  batch.effects.push(uploadFailed.of({ id: upload.id, error }));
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
  fail(id: string, error: unknown) {
    this.said.failed.set(id, error);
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
    for (const [id, error] of said.failed) {
      const at = find(id);
      if (at) writeFailure(batch, at, error);
    }
    for (const [id, result] of said.done) {
      const at = find(id);
      if (at) writeDone(batch, at, result, this.fileAttrs(at.spec, id));
    }
    // Over before the state says so, so the view taking them out of its uploads stops nothing.
    for (const id of said.failed.keys()) this.over(id, false);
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
    if (effects.length) view.dispatch(StateEffect.add(tr.docChanged ? mode.markBookkeeping(tr) : skipHistory(tr), ...effects));
    if (!replaced.length) return;
    // The person's own step, in history, but no mode they switched to while it ran refuses it or records it.
    const next = mode.markDirect(mode.allowDocChange(view.state.tr));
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
    const presence = this.view.isDestroyed ? undefined : uploadPresence.get(this.view.state);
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
    // A file that can't be measured uploads all the same, its box sized once its source loads.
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
  let failure: unknown;
  try {
    src = (await Promise.race([uploaderOf(view.state, spec.upload)(file, { onProgress, signal }), aborted.promise])).src;
  } catch (error) {
    // Failed, or stopped: said below.
    failure = error;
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
  else uploads.fail(upload.id, failure);
}
