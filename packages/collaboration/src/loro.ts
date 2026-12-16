import {
  addEffects,
  defineEffect,
  definePlugin,
  effectOf,
  type Extension,
  facets,
  historyTransactions,
  Priority,
  remoteTransactions,
  union,
  withPriority,
} from "@editor-components/core";
import type { PeerID } from "loro-crdt";
import { type CursorEphemeralStore, LoroEphemeralCursorPlugin, LoroSyncPlugin, type LoroSyncPluginProps, loroSyncPluginKey } from "loro-prosemirror";
import type { Transaction } from "prosemirror-state";
import { Activity, DEFAULT_IDLE_AFTER, identify, selectionAttrs } from "./caret";
import { type Collaborator, collaborationCursors } from "./plugin";
import { presencePlugin } from "./presence";

/** Marks loro-prosemirror's drawing of this editor's own Loro undo or redo. */
const undoneEffect = defineEffect<true>({ set: true });

/**
 * loro-prosemirror's `LoroSyncPlugin`, with what it brings in from other peers known as theirs
 * (`isRemoteTransaction`): the updates it applies, and the state it loads. Its own undo and redo
 * (`LoroUndoPlugin`), which it applies as it applies a peer's update, is this editor's edit, an undo
 * (`isHistoryTransaction`), as Loro's event says (`by: "local"`, `origin: "undo"`): the plugin keeps
 * that as its state's `changedBy` while it dispatches.
 */
export function defineLoroSync(options: LoroSyncPluginProps): Extension<never, never> {
  const typeOf = (tr: Transaction): string | undefined => tr.getMeta(loroSyncPluginKey)?.type;
  const undone = (tr: Transaction) => effectOf(tr, undoneEffect) === true;
  return union(
    definePlugin(LoroSyncPlugin(options)),
    withPriority(
      facets.dispatchFilters.of((tr, state) =>
        typeOf(tr) === "non-local-updates" && loroSyncPluginKey.getState(state)?.changedBy === "local" ? addEffects(tr, undoneEffect.of(true)) : tr,
      ),
      Priority.highest,
    ),
    remoteTransactions.of((tr) => (typeOf(tr) === "non-local-updates" && !undone(tr)) || typeOf(tr) === "update-state"),
    historyTransactions.of(undone),
  );
}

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
 * Other people's cursors from a Loro `CursorEphemeralStore`, through loro-prosemirror's
 * `LoroEphemeralCursorPlugin` drawing this package's carets.
 */
export function defineLoroCursors({ store, user, idleAfter = DEFAULT_IDLE_AFTER }: LoroCursorsOptions): Extension<never, never> {
  const activity = new Activity(idleAfter);
  // loro-prosemirror builds a caret with no view to hand: in the document of the view it draws in,
  // which the presence below remembers.
  let ownerDocument: Document | null = null;
  const identity = (peer: string) => {
    const who = isPeerID(peer) ? store.getAll()[peer]?.user : undefined;
    return identify(peer, who);
  };
  const cursors = LoroEphemeralCursorPlugin(store, {
    user,
    createCursor: (peer) => activity.caret(identity(peer), ownerDocument ?? document),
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
    ownerDocument = view.dom.ownerDocument;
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
      // Let go of the document with the view, unless a later view of this extension has taken it.
      if (ownerDocument === view.dom.ownerDocument) ownerDocument = null;
    };
  });

  return union(collaborationCursors({ activity }), definePlugin([cursors, presence]));
}
