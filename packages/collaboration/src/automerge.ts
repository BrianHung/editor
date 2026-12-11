import * as A from "@automerge/automerge/slim";
import type { SchemaAdapter } from "@automerge/prosemirror";
import { definePlugin, type Extension, isRemoteTransaction, transactionListeners, union } from "@editor-components/core";
import { Plugin, type PluginView } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { editorPosAt, textIndexAt } from "./automerge-positions";
import { Activity, DEFAULT_IDLE_AFTER, identify } from "./caret";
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

/** Where the text is: the handle, the path to it, and the adapter, as given to `syncPlugin`. */
type Text = Pick<AutomergeCursorsOptions, "handle" | "path" | "adapter">;

/** The people in `presence`, by id, each placed where their cursor points in a document of `size`. */
function peersIn({ handle, path, adapter }: Text, presence: PresenceLike, size: number): Collaborator[] {
  const doc = handle.doc();
  const spans = doc && A.spans(doc, path);
  const place = (cursor: A.Cursor) => {
    if (!doc || !spans) return null;
    try {
      return editorPosAt(adapter, spans, A.getCursorPosition(doc, path, cursor));
    } catch {
      // A cursor into text this replica hasn't received yet.
      return null;
    }
  };
  const here: Collaborator[] = [];
  for (const [id, { value }] of Object.entries(presence.getPeerStates().value)) {
    const who = identify(id, value.user);
    const anchor = value.cursor ? place(value.cursor.anchor) : null;
    const head = value.cursor ? place(value.cursor.head) : null;
    here.push(anchor != null && head != null && anchor <= size && head <= size ? { ...who, anchor, head } : who);
  }
  return here.sort((a, b) => a.id.localeCompare(b.id));
}

/** `view`'s selection as Automerge cursors, or null where it has none in the text yet. */
function cursorOf({ handle, path, adapter }: Text, view: EditorView): AutomergeCursor | null {
  const doc = handle.doc();
  if (!doc) return null;
  const spans = A.spans(doc, path);
  const { anchor, head } = view.state.selection;
  const a = textIndexAt(adapter, spans, anchor);
  const h = anchor === head ? a : textIndexAt(adapter, spans, head);
  if (a == null || h == null) return null;
  try {
    return { anchor: A.getCursor(doc, path, a), head: A.getCursor(doc, path, h) };
  } catch {
    // An index past the text's end, while the binding catches up.
    return null;
  }
}

/** Sends a view's cursor on the `cursor` channel while it has focus, and null when it hasn't. */
class CursorPublisher implements PluginView {
  private sent: string | null = null;

  constructor(
    private readonly view: EditorView,
    private readonly text: Text,
    private readonly presence: PresenceLike,
  ) {
    view.dom.addEventListener("focusin", this.focus);
    view.dom.addEventListener("focusout", this.focus);
  }

  /** Send the cursor if it moved, or anyway with `again`. */
  publish(again = false) {
    if (!this.text.handle.doc()) return;
    if (!this.view.hasFocus()) return this.send(null);
    const cursor = cursorOf(this.text, this.view);
    if (cursor) this.send(cursor, again);
  }

  private send(cursor: AutomergeCursor | null, again = false) {
    const key = cursor && `${cursor.anchor}|${cursor.head}`;
    if (key === this.sent && !again) return;
    this.sent = key;
    this.presence.broadcast("cursor", cursor);
  }

  private focus = () => this.publish();

  destroy() {
    this.view.dom.removeEventListener("focusin", this.focus);
    this.view.dom.removeEventListener("focusout", this.focus);
    this.send(null);
  }
}

const PRESENCE_EVENTS = ["snapshot", "goodbye", "pruning"] as const;

/**
 * Other people's cursors from automerge-repo's `Presence`, beside @automerge/prosemirror's
 * `syncPlugin`. While this editor has focus its selection goes out on the `cursor` channel as
 * Automerge cursors, which stay with the text through others' edits; everyone else's are read back
 * and drawn by `defineCollaborationCursors`. On blur the cursor is withdrawn.
 *
 * ```ts
 * const presence = new Presence({ handle });
 * presence.start({ initialState: { user: { name: "Ada", color: "#2383e2" } } });
 * union(definePlugin(syncPlugin({ adapter, handle, path })), defineAutomergeCursors({ handle, path, adapter, presence }));
 * ```
 */
export function defineAutomergeCursors({ handle, path, adapter, presence, user, idleAfter = DEFAULT_IDLE_AFTER }: AutomergeCursorsOptions): Extension {
  const activity = new Activity(idleAfter);
  const text: Text = { handle, path, adapter };

  const listen = presencePlugin(
    activity,
    (view) => peersIn(text, presence, view.state.doc.content.size),
    (_view, changed) => {
      if (user) presence.broadcast("user", user);
      const update = (e: PresenceEvent) => {
        // A cursor sent again unchanged is someone typing at it: their name shows.
        if (e.peerId && e.channel === "cursor" && e.value) activity.touch(e.peerId);
        changed();
      };
      presence.on("update", update);
      for (const event of PRESENCE_EVENTS) presence.on(event, changed);
      return () => {
        presence.off("update", update);
        for (const event of PRESENCE_EVENTS) presence.off(event, changed);
      };
    },
  );

  const publishers = new WeakMap<EditorView, CursorPublisher>();
  const publish = new Plugin({
    view(view) {
      const publisher = new CursorPublisher(view, text, presence);
      publishers.set(view, publisher);
      return publisher;
    },
  });
  // Sent again after each edit made here, though an Automerge cursor doesn't move as text is typed
  // before it, so others see this person typing. Another peer's edits only move it.
  const published = transactionListeners.of(({ view, transactions, startState, state }) => {
    const typed = transactions.some((tr) => tr.docChanged && tr.getMeta("addToHistory") !== false && !isRemoteTransaction(tr, state));
    if (typed || startState.doc !== state.doc || !state.selection.eq(startState.selection)) publishers.get(view)?.publish(typed);
  });

  return union(definePlugin([collaborationPlugin({ activity }), listen, publish]), published);
}
