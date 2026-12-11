import * as A from "@automerge/automerge/slim";
import type { SchemaAdapter } from "@automerge/prosemirror";
import { definePlugin, type Extension, isRemoteTransaction, transactionListeners, union } from "@editor-components/core";
import { Plugin } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { editorPosAt, textIndexAt } from "./automerge-positions";
import { Activity, DEFAULT_IDLE_AFTER } from "./caret";
import { type Collaborator, collaborationPlugin } from "./plugin";
import { presencePlugin } from "./presence";

/** Where a person's cursor is, as Automerge cursors into the text: what travels in presence. */
export interface AutomergeCursor {
  anchor: A.Cursor;
  head: A.Cursor;
}

/** What `defineAutomergeCursors` reads from presence: each person's `user` and `cursor` channels. */
export interface AutomergeCursorPresence {
  user?: { name: string; color: string };
  cursor?: AutomergeCursor | null;
}

/**
 * The part of automerge-repo's `Presence` this uses, so any version with it (or a presence of your
 * own of the same shape) fits.
 */
export interface PresenceLike {
  broadcast(channel: string, value: unknown): void;
  getLocalState(): Record<string, unknown> | undefined;
  getPeerStates(): { value: Record<string, { value: AutomergeCursorPresence }> };
  on(event: "update", listener: (e: PresenceEvent) => void): unknown;
  on(event: "snapshot" | "goodbye" | "pruning", listener: () => void): unknown;
  off(event: "update", listener: (e: PresenceEvent) => void): unknown;
  off(event: "snapshot" | "goodbye" | "pruning", listener: () => void): unknown;
}

/** What a presence event says: an `update` names the peer and the channel it changed. */
export interface PresenceEvent {
  peerId?: string;
  channel?: string;
  value?: unknown;
}

/** The document the text is in: a `DocHandle`, or anything with its `doc()`. */
export interface DocLike {
  doc(): A.Doc<unknown> | undefined;
}

/** Options for `defineAutomergeCursors`. */
export interface AutomergeCursorsOptions {
  /** The handle @automerge/prosemirror's `syncPlugin` edits through. */
  handle: DocLike;
  /** The path to the text in the document, as given to `syncPlugin`. */
  path: A.Prop[];
  /** The schema adapter given to `syncPlugin`. */
  adapter: SchemaAdapter;
  /** automerge-repo's `Presence` for the document (started by the app). */
  presence: PresenceLike;
  /** Who is at this editor, broadcast on the `user` channel. Leave it out if the app broadcasts it. */
  user?: { name: string; color: string };
  /** How long, in ms, a caret's name stays after its person last moved or typed. Default 3000. */
  idleAfter?: number;
}

/**
 * Other people's cursors from automerge-repo's `Presence`, beside @automerge/prosemirror's
 * `syncPlugin`. While this editor has focus, its selection goes out on the `cursor` channel as
 * Automerge cursors, which stay with the text through others' edits; everyone else's are read back
 * into this document and drawn by `defineCollaborationCursors`. On blur the cursor is withdrawn.
 *
 * ```ts
 * const presence = new Presence({ handle });
 * presence.start({ initialState: { user: { name: "Ada", color: "#2383e2" } } });
 * union(definePlugin(syncPlugin({ adapter, handle, path })), defineAutomergeCursors({ handle, path, adapter, presence }));
 * ```
 */
export function defineAutomergeCursors({ handle, path, adapter, presence, user, idleAfter = DEFAULT_IDLE_AFTER }: AutomergeCursorsOptions): Extension {
  const activity = new Activity(idleAfter);

  /** A position in the editor as an index into the text, and back. */
  const toIndex = (doc: A.Doc<unknown>, pos: number) => textIndexAt(adapter, A.spans(doc, path), pos);
  const toPos = (doc: A.Doc<unknown>, cursor: A.Cursor) => {
    try {
      return editorPosAt(adapter, A.spans(doc, path), A.getCursorPosition(doc, path, cursor));
    } catch {
      // A cursor into text this replica hasn't received yet.
      return null;
    }
  };

  const read = (view: EditorView) => {
    const doc = handle.doc();
    const here: Collaborator[] = [];
    for (const [id, { value }] of Object.entries(presence.getPeerStates().value)) {
      const who = { id, name: value.user?.name ?? `User ${id.slice(0, 6)}`, color: value.user?.color ?? "#ffa500" };
      const anchor = doc && value.cursor ? toPos(doc, value.cursor.anchor) : null;
      const head = doc && value.cursor ? toPos(doc, value.cursor.head) : null;
      const size = view.state.doc.content.size;
      here.push(anchor != null && head != null && head <= size && anchor <= size ? { ...who, anchor, head } : who);
    }
    return here.sort((a, b) => a.id.localeCompare(b.id));
  };

  const listen = presencePlugin(activity, read, (_view, changed) => {
    if (user) presence.broadcast("user", user);
    // A cursor sent again unchanged is someone typing at it: their name shows.
    const typed = ({ peerId, channel, value }: PresenceEvent) => {
      if (peerId && channel === "cursor" && value) activity.touch(peerId);
    };
    const events = ["snapshot", "goodbye", "pruning"] as const;
    const update = (e: PresenceEvent) => {
      typed(e);
      changed();
    };
    presence.on("update", update);
    for (const event of events) presence.on(event, changed);
    return () => {
      presence.off("update", update);
      for (const event of events) presence.off(event, changed);
    };
  });

  /** Each view's `update`, which sends its cursor; `again` sends it even when it hasn't moved. */
  const publishers = new WeakMap<EditorView, (again?: boolean) => void>();

  /**
   * This editor's cursor, out on the `cursor` channel while it has focus: again after each edit made
   * here, though an Automerge cursor doesn't change as text is typed before it, so others see this
   * person is typing. Another peer's edits arrive outside history, and only move it.
   */
  const publish = new Plugin({
    view(view) {
      let sent: string | null = null;
      const send = (cursor: AutomergeCursor | null, again = false) => {
        const key = cursor && `${cursor.anchor}|${cursor.head}`;
        if (key === sent && !again) return;
        sent = key;
        presence.broadcast("cursor", cursor);
      };
      const update = (again = false) => {
        const doc = handle.doc();
        if (!doc) return;
        if (!view.hasFocus()) return send(null);
        const { anchor, head } = view.state.selection;
        const a = toIndex(doc, anchor);
        const h = anchor === head ? a : toIndex(doc, head);
        if (a == null || h == null) return;
        try {
          send({ anchor: A.getCursor(doc, path, a), head: A.getCursor(doc, path, h) }, again);
        } catch {
          // An index past the text's end, while the binding catches up.
        }
      };
      const onFocus = () => update();
      view.dom.addEventListener("focusin", onFocus);
      view.dom.addEventListener("focusout", onFocus);
      publishers.set(view, update);
      return {
        destroy() {
          publishers.delete(view);
          view.dom.removeEventListener("focusin", onFocus);
          view.dom.removeEventListener("focusout", onFocus);
          send(null);
        },
      };
    },
  });
  const published = transactionListeners.of(({ view, transactions, startState, state }) => {
    const typed = transactions.some((tr) => tr.docChanged && tr.getMeta("addToHistory") !== false && !isRemoteTransaction(tr, state));
    if (typed || startState.doc !== state.doc || !state.selection.eq(startState.selection)) publishers.get(view)?.(typed);
  });

  return union(definePlugin([collaborationPlugin(activity), listen, publish]), published);
}
