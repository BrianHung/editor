import { Effect, facetValue, mode, transactionListener, ViewPlugin } from "@editor-components/core";
import { isRemoteTransaction } from "@editor-components/core/binding";
import { changedMapping, changedRanges, effectsIn, skipHistory } from "@editor-components/core/internal";

import { changedNodes } from "@editor-components/extensions/changes";
import type { Node } from "prosemirror-model";
import { type EditorState, NodeSelection, Plugin, type PluginView, type Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { isMedia, type MediaBlockSpec, mediaSpec } from "./spec";
import { isCopiedImage, pastedURL, pasteMediaURL } from "./paste";
import { type UploadPresence, type UploadPresenceStatus, uploadPresence } from "./upload";
import { mediaAttrsOf, optionalTextAttr, textAttr } from "./schema";
import {
  addUploads,
  blockOfUpload,
  type MediaState,
  mediaKey,
  peerUploads,
  pickerEffect,
  type Upload,
  uploadDone,
  uploadFailed,
  uploadProgress,
  uploadRetried,
  uploadSettled,
} from "./upload";
import { runUpload, SETTLED, setAttrs, sizeAttrs, Uploads } from "./upload";

/** The most uploads remembered for redo. */
const FINISHED_LIMIT = 200;
/** The most stopped uploads kept for redo: each keeps its file beside the view. */
const STOPPED_LIMIT = 20;

/** Each media block in `ranges` of the state's document, once. */
function blocksIn(state: EditorState, ranges: { from: number; to: number }[], visit: (node: Node, pos: number, spec: MediaBlockSpec) => void) {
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
  if (tr.docChanged) view.dispatch(mode.bookkeeping(tr));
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
    this.presence = facetValue(view.state, uploadPresence);
    this.unsubscribe = this.presence?.subscribe(this.heard);
    this.heard();
    const initial = mediaKey.getState(view.state);
    if (initial) this.start(initial);
    this.uploads.publish();
  }

  update(view: EditorView, prevState: EditorState) {
    // A compartment swapped in another presence (another room, a reconnect): listen there, and leave the old one.
    const presence = facetValue(view.state, uploadPresence);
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
      const read = presence.read();
      // Offline: keep what was last known, rather than take every peer as gone.
      if (!read) return;
      const next = new Map<string, UploadPresenceStatus>();
      for (const { id, status } of read) next.set(id, status);
      if (!sameUploads(mediaKey.getState(view.state)?.peers, next)) view.dispatch(skipHistory(Effect.add(view.state.tr, peerUploads.of(next))));
    });
  };
}

const mediaViews = ViewPlugin.define("mediaViews", (view) => new MediaView(view));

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
      return tr.docChanged ? mode.bookkeeping(tr) : null;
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
