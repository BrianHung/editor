import { addEffects, changedRanges, effectOf, isRemoteTransaction } from "@editor-components/core";
import { keymap } from "prosemirror-keymap";
import type { Node } from "prosemirror-model";
import { type EditorState, NodeSelection, Plugin, type Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { isMedia, type MediaBlockSpec, mediaSpec } from "./blocks";
import { mediaKeys } from "./keymap";
import { pastedURL, pasteURL } from "./paste";
import { optionalTextAttr } from "./schema";
import {
  addUploads,
  blockOfUpload,
  type MediaState,
  mediaKey,
  type PendingUpload,
  pickerEffect,
  type Upload,
  uploadDone,
  uploadFailed,
  uploadProgress,
  uploadRetried,
  uploadSettled,
  uploadsStale,
} from "./state";
import { controllersOf, LEASE_TIMEOUT, sizeAttrs } from "./upload";

/** The most sources waiting to be measured, and uploads remembered for redo. */
const MEASURE_LIMIT = 32;
const SETTLED_LIMIT = 200;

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
 * Where an upload's block is after `tr`: found by its id, which it holds while it uploads, or
 * mapped, for a failed one or a block without `upload`. Null when it is gone: deleted, undone, or
 * given another source (another peer's link).
 */
function locate(upload: Upload, tr: Transaction, state: EditorState): Upload | null {
  const mapped = tr.mapping.mapResult(upload.pos);
  const node = mapped.deleted ? null : state.doc.nodeAt(mapped.pos);
  const marked = (n: Node | null | undefined) => !!n && "upload" in n.attrs;
  if (upload.failed || (node && !marked(node))) return node && isMedia(state, node) ? { ...upload, pos: mapped.pos } : null;
  if (node?.attrs.upload === upload.id) return mapped.pos === upload.pos ? upload : { ...upload, pos: mapped.pos };
  // A binding that rewrites the document (y-prosemirror) moves it without a mapping: look for it.
  const pos = blockOfUpload(state.doc, upload.id);
  return pos === null ? null : { ...upload, pos };
}

/** The upload a block marks, with its lease, or null. */
function marked(node: Node, pos: number): [string, PendingUpload] | null {
  const id: unknown = node.attrs.upload;
  const lease: unknown = node.attrs.uploadLease;
  return typeof id === "string" ? [id, { pos, lease: typeof lease === "number" ? lease : null }] : null;
}

/** Every upload `doc` marks, by id. */
function pendingIn(state: EditorState): Map<string, PendingUpload> {
  const pending = new Map<string, PendingUpload>();
  blocksIn(state, [{ from: 0, to: state.doc.content.size }], (node, pos) => {
    const mark = marked(node, pos);
    if (mark) pending.set(...mark);
  });
  return pending;
}

/**
 * The uploads marked after `tr`, from those before: each known one mapped and read again, and the
 * blocks `tr` wrote looked at for new ones. The same map when nothing changed.
 */
function trackPending(prev: ReadonlyMap<string, PendingUpload>, tr: Transaction, state: EditorState): ReadonlyMap<string, PendingUpload> {
  let next: Map<string, PendingUpload> | null = null;
  const write = () => (next ??= new Map(prev));
  for (const [id, { pos, lease }] of prev) {
    const at = tr.mapping.map(pos);
    const node = state.doc.nodeAt(at);
    const mark = node && marked(node, at);
    if (mark?.[0] !== id) write().delete(id);
    else if (at !== pos || mark[1].lease !== lease) write().set(id, mark[1]);
  }
  blocksIn(state, changedRanges([tr]), (node, pos) => {
    const mark = marked(node, pos);
    const known = mark && (next ?? prev).get(mark[0]);
    if (mark && (known?.pos !== pos || known.lease !== mark[1].lease)) write().set(...mark);
  });
  return next ?? prev;
}

function apply(tr: Transaction, prev: MediaState, state: EditorState): MediaState {
  let { uploads, settled, picker, measure, pending, stale } = prev;
  const update = (id: string, change: Partial<Upload>) => (uploads = uploads.map((u) => (u.id === id ? { ...u, ...change } : u)));
  // Marked failed first: the same step takes its id off the block, and a failed one is found by mapping.
  const failed = effectOf(tr, uploadFailed);
  if (failed !== undefined) update(failed, { failed: true, progress: null });
  if (tr.docChanged && uploads.length) {
    const next = uploads.flatMap((u) => locate(u, tr, state) ?? []);
    if (next.length !== uploads.length || next.some((u, i) => u !== uploads[i])) uploads = next;
  }
  const remember = (id: string, attrs: Record<string, unknown>) => {
    const next = new Map(settled);
    next.set(id, { ...next.get(id), ...attrs });
    const oldest = next.keys().next();
    if (next.size > SETTLED_LIMIT && !oldest.done) next.delete(oldest.value);
    settled = next;
  };
  const added = effectOf(tr, addUploads);
  if (added) {
    uploads = [...uploads, ...added];
    for (const u of added) remember(u.id, {});
  }
  const progress = effectOf(tr, uploadProgress);
  if (progress) update(progress.id, { progress: progress.progress });
  const retried = effectOf(tr, uploadRetried);
  if (retried !== undefined) update(retried, { failed: false, progress: null });
  const done = effectOf(tr, uploadDone);
  if (done) {
    uploads = uploads.filter((u) => u.id !== done.id);
    if (done.settle) remember(done.id, done.settle);
  }
  const given = effectOf(tr, uploadSettled);
  if (given) remember(given.id, given.attrs);

  const picked = effectOf(tr, pickerEffect);
  if (picked !== undefined) picker = picked;
  else if (picker !== null) {
    const mapped = tr.mapping.mapResult(picker);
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

  // Uploads marked in the document; one whose lease moves again, or that is gone, isn't stale.
  if (tr.docChanged) pending = trackPending(pending, tr, state);
  const abandoned = effectOf(tr, uploadsStale);
  if (abandoned || (pending !== prev.pending && stale.size)) {
    const next = new Set([...stale].filter((id) => pending.get(id)?.lease === prev.pending.get(id)?.lease));
    for (const id of abandoned ?? []) if (pending.has(id)) next.add(id);
    if (next.size !== stale.size || [...next].some((id) => !stale.has(id))) stale = next;
  }

  const same =
    uploads === prev.uploads &&
    settled === prev.settled &&
    picker === prev.picker &&
    measure === prev.measure &&
    pending === prev.pending &&
    stale === prev.stale;
  return same ? prev : { uploads, settled, picker, measure, pending, stale };
}

/** Give each block of `src` that has no shape the one it loaded at, outside the history. */
function applySize(view: EditorView, src: string, size: { width: number; height: number }) {
  const tr = view.state.tr;
  view.state.doc.descendants((node, pos) => {
    const spec = mediaSpec(view.state, node.type.name);
    if (spec && node.attrs[spec.source ?? "src"] === src && node.attrs.aspectRatio === null)
      for (const [name, value] of Object.entries(sizeAttrs(node, size))) tr.setNodeAttribute(pos, name, value);
    return node.isBlock && !node.isTextblock;
  });
  if (tr.docChanged) view.dispatch(tr.setMeta("addToHistory", false));
}

/** An upload this view no longer has: stop it if it still runs, and let its preview go. */
function letGo(view: EditorView, upload: Upload) {
  const controller = controllersOf(view).get(upload.id);
  if (controller) {
    controller.abort();
    controllersOf(view).delete(upload.id);
  }
  // A finished upload lets its own preview go, once its block has drawn the new source.
  if (controller || upload.failed) URL.revokeObjectURL(upload.preview);
}

/** What a block keeps of an upload that is over. */
const SETTLED = { upload: null, uploadName: null, uploadLease: null };

/**
 * A timer per upload under way that the document marks: one whose lease isn't renewed within
 * `LEASE_TIMEOUT` of this peer seeing it last change is taken as abandoned (its uploader closed the
 * page, or lost its connection for good). Only the change is timed, never the lease's value against
 * this peer's clock, which may not agree with the uploader's.
 */
class LeaseWatch {
  private timers = new Map<string, { lease: number; timer: ReturnType<typeof setTimeout> }>();
  constructor(private view: EditorView) {}

  update(pending: ReadonlyMap<string, PendingUpload> | undefined) {
    for (const [id, { timer }] of this.timers)
      if (!pending?.get(id)?.lease) {
        clearTimeout(timer);
        this.timers.delete(id);
      }
    for (const [id, { lease }] of pending ?? []) {
      const known = this.timers.get(id);
      if (lease === null || known?.lease === lease) continue;
      if (known) clearTimeout(known.timer);
      const timer = setTimeout(() => {
        this.timers.delete(id);
        if (!this.view.isDestroyed) this.view.dispatch(addEffects(this.view.state.tr, uploadsStale.of([id])));
      }, LEASE_TIMEOUT);
      this.timers.set(id, { lease, timer });
    }
  }

  destroy() {
    for (const { timer } of this.timers.values()) clearTimeout(timer);
    this.timers.clear();
  }
}

/** The shared plugins of media blocks: uploads, links pasted, the picker's state, measuring, and the keys. */
export function mediaPlugins(specs: readonly MediaBlockSpec[]): Plugin[] {
  const names = new Set(specs.map((spec) => spec.name));
  const plugin: Plugin<MediaState> = new Plugin<MediaState>({
    key: mediaKey,
    state: {
      init: (_config, state) => ({ uploads: [], settled: new Map(), picker: null, measure: [], pending: pendingIn(state), stale: new Set() }),
      apply: (tr, prev, _old, state) => apply(tr, prev, state),
    },
    // A block this peer's upload put in, undone and then redone, comes back as it went in: still
    // uploading. Give it what its upload gave it, or let it go.
    appendTransaction(trs, _old, state) {
      const media = mediaKey.getState(state);
      if (!media) return null;
      const { settled, uploads } = media;
      const local = (tr: Transaction) => tr.docChanged && !isRemoteTransaction(tr, state);
      if (!settled.size || !trs.some(local)) return null;
      const tr = state.tr;
      blocksIn(state, changedRanges(trs, local), (node, pos) => {
        const id = optionalTextAttr(node, "upload");
        const attrs = id && !uploads.some((u) => u.id === id) ? settled.get(id) : undefined;
        if (!attrs) return;
        for (const [name, value] of Object.entries({ ...attrs, ...SETTLED })) if (name in node.attrs) tr.setNodeAttribute(pos, name, value);
      });
      return tr.docChanged ? tr.setMeta("addToHistory", false) : null;
    },
    view(view) {
      let measured = mediaKey.getState(view.state)?.measure.at(-1)?.serial ?? 0;
      const leases = new LeaseWatch(view);
      leases.update(mediaKey.getState(view.state)?.pending);
      return {
        update(view, prevState) {
          const before = mediaKey.getState(prevState);
          const now = mediaKey.getState(view.state);
          if (!before || !now) return;
          if (before.pending !== now.pending) leases.update(now.pending);
          if (before.uploads !== now.uploads) for (const u of before.uploads) if (!now.uploads.some((n) => n.id === u.id)) letGo(view, u);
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
          leases.destroy();
          // A view whose plugins change (a compartment reconfigured) draws them again at once, and
          // its uploads go on; only a view that is gone lets them go.
          const uploads = mediaKey.getState(view.state)?.uploads ?? [];
          if (uploads.length)
            queueMicrotask(() => {
              if (view.isDestroyed) for (const u of uploads) letGo(view, u);
            });
        },
      };
    },
    props: {
      handlePaste(view, event) {
        // Files a block takes went to `mediaFiles`, through core's file handlers; a lone link comes here.
        const data = event.clipboardData;
        if (!data || /<img[\s>]/i.test(data.getData("text/html"))) return false;
        const url = pastedURL(data);
        return !!url && pasteURL(view, url);
      },
    },
  });
  return [plugin, keymap(mediaKeys((node) => names.has(node.type.name)).keys)];
}
