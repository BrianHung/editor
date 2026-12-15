import { definePlugin, type Extension, union } from "@editor-components/core";
import { yCursorPlugin } from "y-prosemirror";
import type { Awareness } from "y-protocols/awareness";
import type * as Y from "yjs";
import { Activity, DEFAULT_IDLE_AFTER, identify, selectionAttrs } from "./caret";
import { type Collaborator, collaborationCursors } from "./plugin";
import { presencePlugin } from "./presence";

/** Options for `defineYjsCursors`. */
export interface YjsCursorsOptions {
  /** The awareness (y-protocols) people's cursors travel in. */
  awareness: Awareness;
  /** Who is at this editor, written to the awareness's `user` field. Leave it out if the app sets that field. */
  user?: { name: string; color: string };
  /** How long, in ms, a caret's name stays after its person last moved or typed. Default 3000. */
  idleAfter?: number;
}

interface AwarenessUser {
  name?: string;
  color?: string;
}

type ChangeListener = (change: { added: number[]; updated: number[]; removed: number[] }, origin: unknown) => void;

/**
 * `awareness` as y-prosemirror's cursor plugin should hear it: without changes to this client's own
 * state alone. The plugin redraws on every change, and it sets this client's cursor itself as the
 * selection moves, so each move would be redrawn once more after the fact. In a view that commits
 * a redraw later than its transaction (react-prosemirror's), that redraw writes the selection back
 * over a key pressed meanwhile: Shift+ArrowLeft three times selected two characters.
 */
function othersIn(awareness: Awareness): Awareness {
  const heard = new WeakMap<ChangeListener, ChangeListener>();
  const on = (name: string, listener: ChangeListener) => {
    if (name !== "change") return awareness.on(name, listener);
    const filtered: ChangeListener = (change, origin) => {
      if ([...change.added, ...change.updated, ...change.removed].some((id) => id !== awareness.clientID)) listener(change, origin);
    };
    heard.set(listener, filtered);
    awareness.on(name, filtered);
  };
  const off = (name: string, listener: ChangeListener) => awareness.off(name, heard.get(listener) ?? listener);
  return new Proxy(awareness, { get: (target, key, receiver) => (key === "on" ? on : key === "off" ? off : Reflect.get(target, key, receiver)) });
}

/**
 * Other people's cursors from a Yjs awareness, through y-prosemirror's `yCursorPlugin` drawing this
 * package's carets.
 */
export function defineYjsCursors({ awareness, user, idleAfter = DEFAULT_IDLE_AFTER }: YjsCursorsOptions): Extension {
  const activity = new Activity(idleAfter);
  const identity = (u: AwarenessUser | undefined, clientId: number) => identify(String(clientId), u, String(clientId));
  const cursors = yCursorPlugin(othersIn(awareness), {
    // y-prosemirror builds a caret with no view to hand, so in the page's document, as its own caret is.
    cursorBuilder: (u: AwarenessUser, clientId: number) => activity.caret(identity(u, clientId), document),
    selectionBuilder: (u: AwarenessUser, clientId: number) => selectionAttrs(identity(u, clientId)),
  });

  const read = () => {
    const here: Collaborator[] = [];
    awareness.getStates().forEach((state, clientId) => {
      if (clientId !== awareness.clientID) here.push(identity(state.user, clientId));
    });
    return here.sort((a, b) => a.id.localeCompare(b.id));
  };

  const presence = presencePlugin(activity, read, (_view, changed) => {
    if (user) awareness.setLocalStateField("user", user);
    const last = new Map<number, string>();
    const onChange = ({ added, updated, removed }: { added: number[]; updated: number[]; removed: number[] }) => {
      for (const clientId of [...added, ...updated]) {
        if (clientId === awareness.clientID) continue;
        const cursor = JSON.stringify(awareness.getStates().get(clientId)?.cursor ?? null);
        if (cursor !== last.get(clientId)) {
          last.set(clientId, cursor);
          if (cursor !== "null") activity.touch(String(clientId));
        }
      }
      for (const clientId of removed) {
        last.delete(clientId);
        activity.forget(String(clientId));
      }
      changed();
    };
    // Typing at a caret leaves its relative position as it was: whoever wrote to the document is moving too.
    const onTransaction = (tr: Y.Transaction) => {
      if (tr.local) return;
      for (const [clientId, clock] of tr.afterState) {
        if (clientId !== awareness.clientID && clock > (tr.beforeState.get(clientId) ?? 0)) activity.touch(String(clientId));
      }
    };
    awareness.on("change", onChange);
    awareness.doc.on("afterTransaction", onTransaction);
    return () => {
      awareness.off("change", onChange);
      awareness.doc.off("afterTransaction", onTransaction);
    };
  });

  return union(collaborationCursors({ activity }), definePlugin([cursors, presence]));
}
