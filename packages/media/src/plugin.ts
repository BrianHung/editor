import { addEffects, allowDocChange, changedMapping, changedRanges, effectOf, effectsOf, facetValue, isRemoteTransaction } from "@editor-components/core";
import { keymap } from "prosemirror-keymap";
import type { Node } from "prosemirror-model";
import { type EditorState, NodeSelection, Plugin, type Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { isMedia, type MediaBlockSpec, mediaSpec } from "./blocks";
import { mediaKeys } from "./keymap";
import { isCopiedImage, pastedURL, pasteURL } from "./paste";
import { type UploadPresenceStatus, uploadPresence } from "./presence";
import { optionalTextAttr } from "./schema";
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
} from "./state";
import { runUpload, SETTLED, sizeAttrs, uploadsOf } from "./upload";

/** The most sources waiting to be measured, and uploads remembered for redo. */
const MEASURE_LIMIT = 32;
const FINISHED_LIMIT = 200;
/** The most stopped uploads kept for redo: each keeps its file beside the view. */
const STOPPED_LIMIT = 20;

/** Each media block (or block holding one) in `ranges` of `doc`, once. */
function blocksIn(state: EditorState, ranges: { from: number; to: number }[], visit: (node: Node, pos: number, spec: MediaBlockSpec) => void) {
  const seen = new Set<number>();
  const { doc } = state;
  for (const { from, to } of ranges)
    doc.nodesBetween(Math.max(0, from - 1), Math.min(doc.content.size, to + 1), (node, pos) => {
      const spec = mediaSpec(state, node.type.name);
      if (spec && !seen.has(pos)) {
        seen.add(pos);
        visit(node, pos, spec);
      }
      return node.isBlock && !node.isTextblock;
    });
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
  if (node?.attrs.upload === upload.id) return mapped.pos === upload.pos ? upload : { ...upload, pos: mapped.pos };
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

function apply(tr: Transaction, prev: MediaState, state: EditorState): MediaState {
  let { uploads, stopped, finished, picker, measure, peers } = prev;
  const update = (id: string, change: Partial<Upload>) => (uploads = uploads.map((u) => (u.id === id ? { ...u, ...change } : u)));
  // Before the blocks are looked for: the same step takes the id off a block whose upload ended.
  for (const id of effectsOf(tr, uploadFailed)) update(id, { failed: true, progress: null });
  for (const done of effectsOf(tr, uploadDone)) {
    uploads = uploads.filter((u) => u.id !== done.id);
    if (done.settle) finished = withEntry(finished, done.id, { ...finished.get(done.id), ...done.settle }, FINISHED_LIMIT);
  }
  for (const { id, attrs } of effectsOf(tr, uploadSettled)) finished = withEntry(finished, id, { ...finished.get(id), ...attrs }, FINISHED_LIMIT);

  if (tr.docChanged && uploads.length) {
    const next: Upload[] = [];
    for (const upload of uploads) {
      const found = locate(upload, tr, state);
      if (found) next.push(found);
      // Its block went before it finished: kept, with its file, in case the block comes back.
      else stopped = withEntry(stopped, upload.id, upload, STOPPED_LIMIT);
    }
    if (next.length !== uploads.length || next.some((u, i) => u !== uploads[i])) uploads = next;
  }
  const added = effectOf(tr, addUploads);
  if (added) uploads = [...uploads, ...added];
  for (const { id, progress } of effectsOf(tr, uploadProgress)) update(id, { progress });
  const retried = effectOf(tr, uploadRetried);
  if (retried !== undefined) update(retried, { failed: false, progress: null });

  // A block whose upload stopped here comes back (redo, here or by another peer's undo): its upload
  // is this peer's again, and starts over unless it had failed. Only this peer has the file, so
  // only it does, whoever's transaction brought the block back.
  if (tr.docChanged && stopped.size)
    blocksIn(state, changedRanges([tr]), (node, pos) => {
      const id = optionalTextAttr(node, "upload");
      const upload = id === null ? undefined : stopped.get(id);
      if (!id || !upload || uploads.some((u) => u.id === id)) return;
      uploads = [...uploads, { ...upload, pos, progress: null }];
      const next = new Map(stopped);
      next.delete(id);
      stopped = next;
    });

  const heard = effectOf(tr, peerUploads);
  if (heard) peers = heard;

  const picked = effectOf(tr, pickerEffect);
  if (picked !== undefined) picker = picked;
  else if (picker !== null) {
    const mapped = changedMapping(tr).mapResult(picker);
    // It stays open while its block is selected; a click or key elsewhere closes it.
    const { selection } = state;
    picker = mapped.deleted || (tr.selectionSet && !(selection instanceof NodeSelection && selection.from === mapped.pos)) ? null : mapped.pos;
  }
  if (picker !== null && !isMedia(state, state.doc.nodeAt(picker))) picker = null;

  // A source put in here (a link, pasted HTML) without its shape: measure it, here only.
  if (tr.docChanged && !isRemoteTransaction(tr, state)) {
    let serial = measure.at(-1)?.serial ?? 0;
    const add: MediaState["measure"][number][] = [];
    blocksIn(state, changedRanges([tr]), (node, _pos, spec) => {
      const src = node.attrs[spec.source ?? "src"];
      if (spec.measure && node.attrs.aspectRatio === null && !node.attrs.upload && typeof src === "string" && src)
        add.push({ serial: ++serial, src, name: spec.name });
    });
    if (add.length) measure = [...measure, ...add].slice(-MEASURE_LIMIT);
  }

  const same =
    uploads === prev.uploads &&
    stopped === prev.stopped &&
    finished === prev.finished &&
    picker === prev.picker &&
    measure === prev.measure &&
    peers === prev.peers;
  return same ? prev : { uploads, stopped, finished, picker, measure, peers };
}

/** Give each block of `src` that has no shape the one it loaded at, outside the history. */
function applySize(view: EditorView, src: string, size: { width: number; height: number }) {
  const tr = view.state.tr;
  view.state.doc.descendants((node, pos) => {
    const spec = mediaSpec(view.state, node.type.name);
    if (spec && node.attrs[spec.source ?? "src"] === src && node.attrs.aspectRatio === null)
      for (const [name, value] of Object.entries(sizeAttrs(node, size, spec))) tr.setNodeAttribute(pos, name, value);
    return node.isBlock && !node.isTextblock;
  });
  if (tr.docChanged) view.dispatch(allowDocChange(tr).setMeta("addToHistory", false));
}

const sameUploads = (a: ReadonlyMap<string, UploadPresenceStatus> | null | undefined, b: ReadonlyMap<string, UploadPresenceStatus>) =>
  !!a && a.size === b.size && [...b].every(([id, status]) => a.get(id) === status);

/** The uploads `stopped` let go of since `before`: the oldest, past the limit, or ones that started again. */
const droppedFrom = (before: MediaState, now: MediaState) =>
  [...before.stopped.values()].filter((u) => !now.stopped.has(u.id) && !now.uploads.some((n) => n.id === u.id));

/** The shared plugins of media blocks: uploads, links pasted, the picker's state, measuring, and the keys. */
export function mediaPlugins(specs: readonly MediaBlockSpec[]): Plugin[] {
  const names = new Set(specs.map((spec) => spec.name));
  const plugin: Plugin<MediaState> = new Plugin<MediaState>({
    key: mediaKey,
    state: {
      init: () => ({ uploads: [], stopped: new Map(), finished: new Map(), picker: null, measure: [], peers: null }),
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
        const id = optionalTextAttr(node, "upload");
        const attrs = id && !media.uploads.some((u) => u.id === id) ? media.finished.get(id) : undefined;
        if (!attrs) return;
        for (const [name, value] of Object.entries({ ...attrs, ...SETTLED })) if (name in node.attrs) tr.setNodeAttribute(pos, name, value);
      });
      return tr.docChanged ? allowDocChange(tr).setMeta("addToHistory", false) : null;
    },
    view(view) {
      const uploads = uploadsOf(view);
      const presence = facetValue(view.state, uploadPresence);
      let measured = mediaKey.getState(view.state)?.measure.at(-1)?.serial ?? 0;
      let gone = false;

      /** Start each upload the state has that isn't running: new, retried, or back with its block. */
      const start = (state: MediaState) => {
        for (const upload of state.uploads) if (!upload.failed && !uploads.running.has(upload.id)) void runUpload(view, upload);
      };

      // Other peers' uploads, read again after each change their presence says, once the current update is done.
      let queued = false;
      const heard = () => {
        if (queued || !presence) return;
        queued = true;
        queueMicrotask(() => {
          queued = false;
          if (gone || view.isDestroyed) return;
          const read = presence.read();
          // Offline: keep what was last known, rather than take every peer as gone.
          if (!read) return;
          const next = new Map<string, UploadPresenceStatus>();
          for (const { id, status } of read) next.set(id, status);
          if (!sameUploads(mediaKey.getState(view.state)?.peers, next))
            view.dispatch(addEffects(view.state.tr, peerUploads.of(next)).setMeta("addToHistory", false));
        });
      };
      const unsubscribe = presence?.subscribe(heard);
      heard();
      const initial = mediaKey.getState(view.state);
      if (initial) start(initial);
      uploads.publish();

      return {
        update(view, prevState) {
          const before = mediaKey.getState(prevState);
          const now = mediaKey.getState(view.state);
          if (!before || !now) return;
          if (before.uploads !== now.uploads) {
            for (const upload of before.uploads) {
              if (now.uploads.some((u) => u.id === upload.id)) continue;
              uploads.stop(upload.id);
              // Kept for redo, it keeps its preview; else the block draws from its own source by now.
              if (!now.stopped.has(upload.id)) setTimeout(() => URL.revokeObjectURL(upload.preview), 1000);
            }
            start(now);
            uploads.publish();
          }
          if (before.stopped !== now.stopped) for (const upload of droppedFrom(before, now)) URL.revokeObjectURL(upload.preview);
          // A file is kept while its upload is in the state, running, failed or stopped for redo.
          if (before.uploads !== now.uploads || before.stopped !== now.stopped)
            for (const id of uploads.files.keys()) if (!now.stopped.has(id) && !now.uploads.some((u) => u.id === id)) uploads.files.delete(id);
          for (const { serial, src, name } of now.measure) {
            if (serial <= measured) continue;
            measured = serial;
            mediaSpec(view.state, name)
              ?.measure?.(src)
              .then(
                (size) => size && !view.isDestroyed && applySize(view, src, size),
                () => {},
              );
          }
        },
        destroy() {
          gone = true;
          unsubscribe?.();
          // A view whose plugins change (a compartment reconfigured) draws them again at once, and
          // its uploads go on; only a view that is gone stops them, and takes them out of presence.
          const media = mediaKey.getState(view.state);
          queueMicrotask(() => {
            if (!view.isDestroyed) return;
            uploads.destroy(presence);
            for (const upload of [...(media?.uploads ?? []), ...(media?.stopped.values() ?? [])]) URL.revokeObjectURL(upload.preview);
          });
        },
      };
    },
    props: {
      handlePaste(view, event) {
        // Files a block takes went to `mediaFiles`, through core's file handlers; a lone link comes here.
        const data = event.clipboardData;
        if (!data || isCopiedImage(data)) return false;
        const url = pastedURL(data);
        return !!url && pasteURL(view, url);
      },
    },
  });
  return [plugin, keymap(mediaKeys((node) => names.has(node.type.name)).keys)];
}
