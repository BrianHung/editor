import { StateEffect, mode, ViewPlugin, skipHistory, changedRanges } from "@editor-components/core";
import { type EditorState, Plugin, type PluginView } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { optionalTextAttr } from "./schema";
import { applyMediaState, blocksIn, type MediaState, mediaKey, peerUploads } from "./upload-state";
import { type UploadPresence, type UploadPresenceStatus, uploadPresence } from "./uploader";
import { SETTLED, Uploads, runUpload, setAttrs } from "./uploads";
import { isCopiedImage, pasteMediaURL, pastedURL } from "./paste";

// The media plugin and its view: the uploads the view runs, and the presence it tells peers of them.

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

export const mediaViews = ViewPlugin.define((view) => new MediaView(view), { name: "mediaViews" });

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
      apply: (tr, prev, _old, state) => applyMediaState(tr, prev, state),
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
