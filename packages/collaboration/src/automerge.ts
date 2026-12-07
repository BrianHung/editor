import * as A from "@automerge/automerge/slim";
import type { SchemaAdapter } from "@automerge/prosemirror";
import { amSpliceIdxToPmIdx, pmRangeToAmRange } from "@automerge/prosemirror/dist/traversal.js";
import { definePlugin, type Extension } from "@editor-components/core";
import { Plugin } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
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
  on(event: "update" | "snapshot" | "goodbye" | "pruning", listener: () => void): unknown;
  off(event: "update" | "snapshot" | "goodbye" | "pruning", listener: () => void): unknown;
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
  /** How long, in ms, a caret's name stays after its person last moved. Default 3000. */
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
  const toIndex = (doc: A.Doc<unknown>, pos: number) => pmRangeToAmRange(adapter, A.spans(doc, path), { from: pos, to: pos })?.start ?? null;
  const toPos = (doc: A.Doc<unknown>, cursor: A.Cursor) => {
    try {
      return amSpliceIdxToPmIdx(adapter, A.spans(doc, path), A.getCursorPosition(doc, path, cursor));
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
    const events = ["update", "snapshot", "goodbye", "pruning"] as const;
    for (const event of events) presence.on(event, changed);
    return () => {
      for (const event of events) presence.off(event, changed);
    };
  });

  /** This editor's cursor, out on the `cursor` channel while it has focus. */
  const publish = new Plugin({
    view(view) {
      let sent: string | null = null;
      const send = (cursor: AutomergeCursor | null) => {
        const key = cursor && `${cursor.anchor}|${cursor.head}`;
        if (key === sent) return;
        sent = key;
        presence.broadcast("cursor", cursor);
      };
      const update = () => {
        const doc = handle.doc();
        if (!doc) return;
        if (!view.hasFocus()) return send(null);
        const { anchor, head } = view.state.selection;
        const a = toIndex(doc, anchor);
        const h = anchor === head ? a : toIndex(doc, head);
        if (a == null || h == null) return;
        try {
          send({ anchor: A.getCursor(doc, path, a), head: A.getCursor(doc, path, h) });
        } catch {
          // An index past the text's end, while the binding catches up.
        }
      };
      view.dom.addEventListener("focusin", update);
      view.dom.addEventListener("focusout", update);
      return {
        update(view, prev) {
          if (!view.state.selection.eq(prev.selection) || view.state.doc !== prev.doc) update();
        },
        destroy() {
          view.dom.removeEventListener("focusin", update);
          view.dom.removeEventListener("focusout", update);
          send(null);
        },
      };
    },
  });

  return definePlugin([collaborationPlugin(activity), listen, publish]);
}
