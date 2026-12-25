import { type Extension, plugin, union, skipsHistory } from "@editor-components/core";
import { nodeMarksAsAttrs } from "@editor-components/core/binding";

import type { LoroDoc, PeerID, UndoManager } from "loro-crdt";
import {
  type CursorEphemeralStore,
  LoroEphemeralCursorPlugin,
  LoroSyncPlugin,
  type LoroSyncPluginProps,
  loroSyncPluginKey,
  loroUndoPluginKey,
} from "loro-prosemirror";
import { Plugin, type Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { Activity, DEFAULT_IDLE_AFTER, identify, selectionAttrs, bindingTransactions, type Collaborator, cursorsWith, presencePlugin } from "./plugin";

/** The origin this editor's writes kept out of the undo history (`skipHistory`) are committed to Loro under. */
const SKIPPED_ORIGIN = "editor-components:skip-history";

/** Whether `tr` is a write loro-prosemirror makes to Loro: it appends one after any change to the document. */
const writes = (tr: Transaction) => tr.getMeta(loroSyncPluginKey)?.type === "doc-changed";

/**
 * Loro's undo manager records every commit not excluded by its origin, and loro-prosemirror commits
 * each write under one origin of its own, so `addToHistory: false` would mean nothing to it: an
 * undo would take back an upload's source, or bring back blocks moved to another page while the
 * host keeps them. So the document the plugin writes through commits a write under
 * `SKIPPED_ORIGIN` when every change in it skipped the history, or was the binding's own drawing
 * (another peer's change), and the undo manager of the editor's `LoroUndoPlugin` excludes that
 * origin.
 */
function historyAware<D extends LoroDoc>(doc: D) {
  let skipping = true;
  let committing: string | undefined;
  const commit: D["commit"] = (options) => doc.commit(committing && options ? { ...options, origin: committing } : options);
  const written = new Proxy(doc, {
    get(target, key) {
      if (key === "commit") return commit;
      const value: unknown = Reflect.get(target, key, target);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
  const excluded = new WeakSet<UndoManager>();
  // Before loro-prosemirror's plugin, so its state sees each change before that plugin writes it.
  const plugin = new Plugin({
    state: {
      init: () => null,
      apply(tr) {
        if (writes(tr)) {
          committing = skipping ? SKIPPED_ORIGIN : undefined;
          skipping = true;
        } else if (tr.docChanged) {
          // What a plugin appended follows the transaction it was appended to, as prosemirror-history reads it.
          const root: Transaction = tr.getMeta("appendedTransaction") ?? tr;
          skipping &&= [tr, root].some((t) => skipsHistory(t) || t.getMeta(loroSyncPluginKey) !== undefined);
        }
        return null;
      },
    },
    view(view) {
      const exclude = () => {
        const manager = loroUndoPluginKey.getState(view.state)?.undoManager;
        if (manager && !excluded.has(manager)) {
          excluded.add(manager);
          manager.addExcludeOriginPrefix(SKIPPED_ORIGIN);
        }
      };
      exclude();
      return { update: exclude };
    },
  });
  return { doc: written, plugin };
}

/**
 * loro-prosemirror's `LoroSyncPlugin`, with what it brings in from other peers known as theirs
 * (`isRemoteTransaction`): the updates it applies, and the state it loads. An undo or redo of this
 * editor's own undo manager (`LoroUndoPlugin`), which it applies as it applies a peer's update, is
 * this editor's (`isHistoryTransaction`); another editor's on the same `LoroDoc` is a peer's. A change kept
 * out of the history (`skipHistory`) is kept out of that undo manager's too. loro-prosemirror
 * writes a node's attributes but not its marks, so they go as an attribute (`nodeMarksAsAttrs`).
 */
export function loroSync(options: LoroSyncPluginProps): Extension {
  const { doc, plugin: undoTracker } = historyAware(options.doc);
  return union(
    nodeMarksAsAttrs(),
    plugin.of([undoTracker, LoroSyncPlugin({ ...options, doc })]),
    bindingTransactions(
      (tr) => {
        const type = tr.getMeta(loroSyncPluginKey)?.type;
        return type === "non-local-updates" || type === "update-state";
      },
      (state) => loroUndoPluginKey.getState(state)?.isUndoing.current === true,
    ),
  );
}

/** Options for `loroSync.cursors`. */
export interface LoroCursorsOptions {
  /** The store (loro-prosemirror's `CursorEphemeralStore`) people's cursors travel in. */
  store: CursorEphemeralStore;
  /** Who is at this editor, sent with its cursor. */
  user?: { name: string; color: string } | undefined;
  /** How long, in ms, a caret's name stays after its person last moved or typed. Default 3000. */
  idleAfter?: number | undefined;
}

/** Loro's peer ids are decimal numbers, as its `PeerID` type says; its cursors plugin hands them over as strings. */
const isPeerID = (peer: string): peer is PeerID => /^\d+$/.test(peer);

/**
 * Other people's cursors from a Loro `CursorEphemeralStore`, through loro-prosemirror's
 * `LoroEphemeralCursorPlugin` drawing this package's carets.
 */
function loroCursors({ store, user, idleAfter = DEFAULT_IDLE_AFTER }: LoroCursorsOptions): Extension {
  const activity = new Activity(idleAfter);
  // loro-prosemirror builds a caret with no view to hand: as the view it draws in draws them,
  // which the presence below remembers.
  let drawnIn: EditorView | null = null;
  const identity = (peer: string) => {
    const who = isPeerID(peer) ? store.getAll()[peer]?.user : undefined;
    return identify(peer, who);
  };
  const cursors = LoroEphemeralCursorPlugin(store, {
    ...(user && { user }),
    createCursor: (peer) => activity.caret(identity(peer), drawnIn?.dom.ownerDocument ?? document, drawnIn?.state),
    createSelection: (peer) => selectionAttrs(identity(peer), drawnIn?.state),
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
    drawnIn = view;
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
      // Let go of the view, unless a later view of this extension has taken it.
      if (drawnIn === view) drawnIn = null;
    };
  });

  return union(
    cursorsWith(() => activity),
    plugin.of([cursors, presence]),
  );
}

/** Other people's cursors and selections, from a Loro ephemeral store, and this person's, published to it. */
loroSync.cursors = loroCursors;
