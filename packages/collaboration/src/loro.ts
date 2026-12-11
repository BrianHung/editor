import { definePlugin, type Extension } from "@editor-components/core";
import type { PeerID } from "loro-crdt";
import { type CursorEphemeralStore, LoroEphemeralCursorPlugin, loroSyncPluginKey } from "loro-prosemirror";
import { Activity, DEFAULT_IDLE_AFTER, identify, selectionAttrs } from "./caret";
import { type Collaborator, collaborationPlugin } from "./plugin";
import { presencePlugin } from "./presence";

/** Options for `defineLoroCursors`. */
export interface LoroCursorsOptions {
  /** The store (loro-prosemirror's `CursorEphemeralStore`) people's cursors travel in. */
  store: CursorEphemeralStore;
  /** Who is at this editor, sent with its cursor. */
  user?: { name: string; color: string };
  /** How long, in ms, a caret's name stays after its person last moved or typed. Default 3000. */
  idleAfter?: number;
}

/** Loro's peer ids are decimal numbers, as its `PeerID` type says; its cursors plugin hands them over as strings. */
const isPeerID = (peer: string): peer is PeerID => /^\d+$/.test(peer);

/**
 * Other people's cursors from a Loro `CursorEphemeralStore`, beside loro-prosemirror's
 * `LoroSyncPlugin`. It is loro-prosemirror's own `LoroEphemeralCursorPlugin`, drawing this package's
 * caret and selection, so it publishes this editor's cursor while it has focus and places others' by
 * Loro's cursors. `collaboratorsOf(state)` lists who is here (without positions; the carets are
 * loro-prosemirror's).
 *
 * ```ts
 * union(defineBasicExtension(), definePlugin(LoroSyncPlugin({ doc })), defineLoroCursors({ store, user: { name: "Ada", color: "#2383e2" } }));
 * ```
 */
export function defineLoroCursors({ store, user, idleAfter = DEFAULT_IDLE_AFTER }: LoroCursorsOptions): Extension {
  const activity = new Activity(idleAfter);
  const identity = (peer: string) => {
    const who = isPeerID(peer) ? store.getAll()[peer]?.user : undefined;
    return identify(peer, who);
  };
  const cursors = LoroEphemeralCursorPlugin(store, {
    user,
    // loro-prosemirror builds a caret with no view to hand, so in the page's document, as its own caret is.
    createCursor: (peer) => activity.caret(identity(peer), document),
    createSelection: (peer) => selectionAttrs(identity(peer)),
  });

  const self = (view: { state: Parameters<typeof loroSyncPluginKey.getState>[0] }) => loroSyncPluginKey.getState(view.state)?.doc.peerIdStr;

  const read = (view: Parameters<typeof self>[0]) => {
    const me = self(view);
    const here: Collaborator[] = Object.keys(store.getAll())
      .filter((peer) => peer !== me)
      .map(identity);
    return here.sort((a, b) => a.id.localeCompare(b.id));
  };

  const presence = presencePlugin(activity, read, (view, changed) => {
    const last = new Map<string, string>();
    const key = (peer: string) => {
      const state = isPeerID(peer) ? store.get(peer) : undefined;
      return state?.focus ? `${state.anchor?.join()}|${state.focus.join()}` : "";
    };
    // Typing at a caret leaves its Loro cursor as it was: whoever wrote to the document is moving too.
    const doc = loroSyncPluginKey.getState(view.state)?.doc;
    let version = doc?.oplogVersion().toJSON() ?? new Map<PeerID, number>();
    const stopDoc = doc?.subscribe((batch) => {
      if (batch.by !== "import") return;
      const next = doc.oplogVersion().toJSON();
      for (const [peer, counter] of next) if (peer !== doc.peerIdStr && counter > (version.get(peer) ?? 0)) activity.touch(peer);
      version = next;
    });
    const stopStore = store.subscribe(({ added, updated, removed }) => {
      const me = self(view);
      for (const peer of [...added, ...updated]) {
        if (peer === me) continue;
        const cursor = key(peer);
        if (cursor !== last.get(peer)) {
          last.set(peer, cursor);
          if (cursor) activity.touch(peer);
        }
      }
      for (const peer of removed) {
        last.delete(peer);
        activity.forget(peer);
      }
      changed();
    });
    return () => {
      stopDoc?.();
      stopStore();
    };
  });

  return definePlugin([collaborationPlugin({ activity }), cursors, presence]);
}
