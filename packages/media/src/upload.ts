import {
  StateEffect,
  type Extension,
  Facet,
  mode,
  transactionListener,
  ViewPlugin,
  editorError,
  mapPosOrNull,
  randomId,
  skipHistory,
  changedMapping,
  changedRanges,
  effectsIn,
} from "@editor-components/core";
import type { Node } from "prosemirror-model";
import { type EditorState, PluginKey, type Transaction, NodeSelection, Plugin, type PluginView } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { givingWay, mediaAt, mediaInsertPoint, placeMedia, insertMedia } from "./commands";
import { mediaAttrsOf, optionalTextAttr, type MediaBlockSpec, type MediaSize, mediaSpec, specFor, isMedia, textAttr, mediaBlockFacet } from "./schema";
import { isRemoteTransaction } from "@editor-components/core/binding";
import { changedNodes } from "@editor-components/extensions/changes";

/**
 * Whether the cursor is on an empty line a pasted link may stand in place of: an empty textblock
 * that isn't code or a media block's caption.
 */
function onEmptyLine(state: EditorState): boolean {
  const { $from, empty } = state.selection;
  const line = $from.parent;
  return empty && $from.depth > 0 && line.isTextblock && !line.type.spec.code && line.content.size === 0 && !isMedia(state, line);
}

/**
 * Whether a paste is an image copied from a web page: its HTML has the `<img>`, with the image's own
 * address, so the editor pastes that rather than upload the copy that comes with it or link its URL.
 */
export const isCopiedImage = (data: DataTransfer): boolean => /<img[\s>]/i.test(data.getData("text/html"));

/** The link a paste is, when its text is one link and nothing else: `http(s)` or a `data:` URL. */
function pastedURL(data: DataTransfer | null): string | null {
  const text = data?.getData("text/plain")?.trim() ?? "";
  return /^(?:https?:\/\/|data:)\S+$/i.test(text) ? text : null;
}

/**
 * Put a link pasted alone on an empty line into the block that takes it, a media block of its file
 * or one that takes links, returning whether one did.
 */
export function pasteMediaURL(view: EditorView, url: string): boolean {
  if (!onEmptyLine(view.state)) return false;
  const specs = mediaBlockFacet.get(view.state);
  const file = specs.find((spec) => spec.fileURL?.(url));
  if (file && insertMedia(file.name, { [file.source ?? "src"]: url })(view.state, view.dispatch)) return true;
  return specs.some((spec) => spec.pasteLink?.(view, url));
}

/** The most uploads remembered for redo. */
const FINISHED_LIMIT = 200;
/** The most stopped uploads kept for redo: each keeps its file beside the view. */
const STOPPED_LIMIT = 20;

/** Each media block in `ranges` of the state's document, once. */
function blocksIn(state: EditorState, ranges: readonly { from: number; to: number }[], visit: (node: Node, pos: number, spec: MediaBlockSpec) => void) {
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
    else if (effect.is(uploadFailed)) update(effect.value, { failed: true, progress: null });
    else if (effect.is(uploadRetried)) update(effect.value, { failed: false, progress: null });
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

function apply(tr: Transaction, prev: MediaState, state: EditorState): MediaState {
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

/**
 * A source put in here (a link, pasted HTML) without its shape is measured, here only: an event
 * each transaction that brings one in starts, not a queue in the plugin's state.
 */
export const measureMedia = transactionListener.of(({ transactions, state, view }) => {
  const ranges = changedRanges(transactions, (tr) => !isRemoteTransaction(tr, state));
  const media = mediaViews.get(view);
  if (!ranges.length || !media) return;
  const { measuring, measures } = media;
  blocksIn(state, ranges, (node, _pos, spec) => {
    const src = textAttr(node, spec.source ?? "src");
    if (!spec.measure || mediaAttrsOf(node).aspectRatio !== null || optionalTextAttr(node, "upload") || !src || measuring.has(src)) return;
    measuring.add(src);
    spec.measure(src, { ownerDocument: view.dom.ownerDocument, signal: measures.signal }).then(
      (size) => {
        if (!size || view.isDestroyed) return;
        measuring.delete(src);
        applySize(view, src, size);
      },
      () => {},
    );
  });
});

/** Give each block of `src` that has no shape the one it loaded at, outside the history. */
function applySize(view: EditorView, src: string, size: { width: number; height: number }) {
  const tr = view.state.tr;
  view.state.doc.descendants((node, pos) => {
    const spec = mediaSpec(view.state, node.type.name);
    if (spec && textAttr(node, spec.source ?? "src") === src && mediaAttrsOf(node).aspectRatio === null) setAttrs(tr, pos, sizeAttrs(node, size, spec));
    return node.isBlock && !node.isTextblock;
  });
  if (tr.docChanged) view.dispatch(mode.markBookkeeping(tr));
}

const sameUploads = (a: ReadonlyMap<string, UploadPresenceStatus> | null | undefined, b: ReadonlyMap<string, UploadPresenceStatus>) =>
  !!a && a.size === b.size && [...b].every(([id, status]) => a.get(id) === status);

/** The uploads `stopped` let go of since `before`: the oldest, past the limit, or ones that started again. */
const droppedFrom = (before: MediaState, now: MediaState) =>
  [...before.stopped.values()].filter((u) => !now.stopped.has(u.id) && !now.uploads.some((n) => n.id === u.id));

/**
 * The uploads an editor runs, started from its state, and what other peers' presence says they
 * upload. Kept through a reconfigure, so a compartment drawn again finds its uploads still going.
 */
class MediaView implements PluginView {
  readonly uploads: Uploads;
  /**
   * The sources being measured, and those that wouldn't load, so an edit near a block without its
   * shape (typing in its caption) doesn't measure it again.
   */
  readonly measuring = new Set<string>();
  /** Aborts the measures it started when the editor goes. */
  readonly measures = new AbortController();
  private presence: UploadPresence | undefined;
  private unsubscribe: (() => void) | undefined;
  private queued = false;
  private destroyed = false;
  /** Previews to revoke once their blocks draw from their own sources, by the timer that will. */
  private readonly revoking = new Map<ReturnType<typeof setTimeout>, string>();

  constructor(private readonly view: EditorView) {
    this.uploads = new Uploads(view);
    this.presence = uploadPresence.get(view.state);
    this.unsubscribe = this.presence?.subscribe(this.heard);
    this.heard();
    const initial = mediaKey.getState(view.state);
    if (initial) this.start(initial);
    this.uploads.publish();
  }

  update(view: EditorView, prevState: EditorState) {
    // A compartment swapped in another presence (another room, a reconnect): listen there, and leave the old one.
    const presence = uploadPresence.get(view.state);
    if (presence !== this.presence) {
      const old = this.presence;
      this.unsubscribe?.();
      this.presence = presence;
      this.unsubscribe = presence?.subscribe(this.heard);
      this.uploads.movePresence(old);
      this.heard();
    }
    const before = mediaKey.getState(prevState);
    const now = mediaKey.getState(view.state);
    if (!before || !now) return;
    const { uploads } = this;
    if (before.uploads !== now.uploads) {
      for (const upload of before.uploads) {
        if (now.uploads.some((u) => u.id === upload.id)) continue;
        uploads.stop(upload.id);
        // Kept for redo, it keeps its preview; else the block draws from its own source by now.
        if (!now.stopped.has(upload.id)) this.revokeLater(upload.preview);
      }
      this.start(now);
      uploads.publish();
    }
    if (before.stopped !== now.stopped) for (const upload of droppedFrom(before, now)) URL.revokeObjectURL(upload.preview);
    // A file is kept while its upload is in the state, running, failed or stopped for redo.
    if (before.uploads !== now.uploads || before.stopped !== now.stopped)
      for (const id of uploads.files.keys()) if (!now.stopped.has(id) && !now.uploads.some((u) => u.id === id)) uploads.files.delete(id);
  }

  /** Revoke a preview a second from now, once the block draws from its own source; at once if the editor goes first. */
  private revokeLater(preview: string) {
    const timer = setTimeout(() => {
      this.revoking.delete(timer);
      URL.revokeObjectURL(preview);
    }, 1000);
    this.revoking.set(timer, preview);
  }

  /** The editor is gone: its uploads stop and leave presence. */
  destroy() {
    this.destroyed = true;
    for (const [timer, preview] of this.revoking) {
      clearTimeout(timer);
      URL.revokeObjectURL(preview);
    }
    this.revoking.clear();
    this.measures.abort();
    this.unsubscribe?.();
    const media = mediaKey.getState(this.view.state);
    this.uploads.destroy(this.presence);
    for (const upload of [...(media?.uploads ?? []), ...(media?.stopped.values() ?? [])]) URL.revokeObjectURL(upload.preview);
  }

  /** Start each upload the state has that isn't running: new, retried, or back with its block. */
  private start(state: MediaState) {
    for (const upload of state.uploads) if (!upload.failed && !this.uploads.running.has(upload.id)) void runUpload(this.view, this.uploads, upload);
  }

  /** Other peers' uploads, read again after each change their presence says, once the current update is done. */
  private readonly heard = () => {
    if (this.queued || !this.presence) return;
    this.queued = true;
    queueMicrotask(() => {
      this.queued = false;
      const { presence, view } = this;
      if (this.destroyed || view.isDestroyed || !presence) return;
      const read = presence.get();
      // Offline: keep what was last known, rather than take every peer as gone.
      if (!read) return;
      const next = new Map<string, UploadPresenceStatus>();
      for (const { id, status } of read) next.set(id, status);
      if (!sameUploads(mediaKey.getState(view.state)?.peers, next)) view.dispatch(skipHistory(StateEffect.add(view.state.tr, peerUploads.of(next))));
    });
  };
}

const mediaViews = ViewPlugin.define((view) => new MediaView(view), { name: "mediaViews" });

/** The uploads `view` runs, or null in an editor without media blocks. */
export const uploadsOf = (view: EditorView): Uploads | null => mediaViews.get(view)?.uploads ?? null;

/**
 * What a block marked with the upload `id` takes once it is over here: its source, or, where a
 * replacement took over from it, that one's marker, and so on down the replacements that took over
 * in turn, to one still running or over too. Undefined for one running or not this peer's.
 */
function settledAttrs(media: MediaState, id: string | null): Record<string, unknown> | undefined {
  let attrs: Record<string, unknown> | undefined;
  const seen = new Set<string>();
  while (id && !seen.has(id) && !media.uploads.some((u) => u.id === id)) {
    const next = media.finished.get(id);
    if (!next) break;
    seen.add(id);
    attrs = { ...attrs, ...SETTLED, ...next };
    id = typeof next.upload === "string" ? next.upload : null;
  }
  return attrs;
}

/** The shared plugin of media blocks: uploads, links pasted and the picker's state. */
export function mediaPlugin(): Plugin<MediaState> {
  const plugin: Plugin<MediaState> = new Plugin<MediaState>({
    key: mediaKey,
    state: {
      init: () => ({ uploads: [], stopped: new Map(), finished: new Map(), picker: null, peers: null }),
      apply: (tr, prev, _old, state) => apply(tr, prev, state),
    },
    // A block this peer's upload put in, undone and then redone, comes back as it went in: still
    // marked. Give it what its upload gave it. Only the peer that uploaded it knows that, so it
    // writes it whoever's transaction brought the block back (y-prosemirror's undo comes as one
    // from the binding).
    appendTransaction(trs, _old, state) {
      const media = mediaKey.getState(state);
      if (!media?.finished.size || !trs.some((tr) => tr.docChanged)) return null;
      const tr = state.tr;
      blocksIn(state, changedRanges(trs), (node, pos) => {
        const attrs = settledAttrs(media, optionalTextAttr(node, "upload"));
        if (attrs) setAttrs(tr, pos, attrs);
      });
      return tr.docChanged ? mode.markBookkeeping(tr) : null;
    },
    view: mediaViews.view,
    props: {
      handlePaste(view, event) {
        // Files a block takes went to `mediaFiles`, through the files extension's handlers; a lone link comes here.
        const data = event.clipboardData;
        if (!data || isCopiedImage(data)) return false;
        const url = pastedURL(data);
        return !!url && pasteMediaURL(view, url);
      },
    },
  });
  return plugin;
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
export const uploadFailed = StateEffect.define<string>({ name: "uploadFailed" });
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
  get(): Iterable<UploadPresenceEntry> | null;
  /** Call `changed` whenever `get` may give something else. Returns what stops it. */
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
export type MediaUploader = (file: File, options: MediaUploadOptions) => Promise<{ src: string }>;

/** The app's upload for every media block without one of its own. The last one added wins. */
const mediaUploadFacet: Facet<MediaUploader, MediaUploader | undefined> = Facet.define<MediaUploader, MediaUploader | undefined>({
  name: "mediaUpload",
  combine: (inputs) => inputs[inputs.length - 1],
});

/**
 * Where files pasted, dropped or chosen in a picker go, for every media block without an `upload` of
 * its own: `mediaUpload(async (file, { onProgress, signal }) => ({ src: await put(file) }))`.
 * Without one, files become `data:` URLs.
 */
export const mediaUpload = (upload: MediaUploader): Extension => mediaUploadFacet.of(upload);

/** A file as a `data:` URL: the upload when the app has none. */
const readAsDataURL: MediaUploader = (file, { signal }) =>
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
export const uploaderOf = (state: EditorState, own: MediaUploader | undefined): MediaUploader => own ?? mediaUploadFacet.get(state) ?? readAsDataURL;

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
  const status = !uploadPresence.get(state) ? "stale" : peers ? (peers.get(id) ?? "stale") : "uploading";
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
  view.dispatch(StateEffect.add(tr, addUploads.of(started)).scrollIntoView());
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
  if (running) StateEffect.add(tr, uploadDone.of({ id: running.id, settle: takeOver }));
  view.dispatch(StateEffect.add(mode.markBookkeeping(tr), addUploads.of([upload])));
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
    ? mode.markBookkeeping(setAttrs(view.state.tr, block.pos, { ...uploads.fileAttrs(block.spec, failed.id), ...marker(failed.id, failed.name) }))
    : view.state.tr;
  view.dispatch(skipHistory(StateEffect.add(tr, uploadRetried.of(failed.id))));
  return outcome;
}
