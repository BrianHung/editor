import { definePlugin, type Extension } from "@editor-components/core";
import { yCursorPlugin } from "y-prosemirror";
import type { Awareness } from "y-protocols/awareness";
import { Activity, createCaret, DEFAULT_IDLE_AFTER, selectionAttrs } from "./caret";
import { type Collaborator, collaborationPlugin } from "./plugin";
import { presencePlugin } from "./presence";

/** Options for `defineYjsCursors`. */
export interface YjsCursorsOptions {
  /** The awareness (y-protocols) people's cursors travel in. */
  awareness: Awareness;
  /** Who is at this editor, written to the awareness's `user` field. Leave it out if the app sets that field. */
  user?: { name: string; color: string };
  /** How long, in ms, a caret's name stays after its person last moved. Default 3000. */
  idleAfter?: number;
}

interface AwarenessUser {
  name?: string;
  color?: string;
}

/**
 * Other people's cursors from a Yjs awareness, beside y-prosemirror's `ySyncPlugin`. It is
 * y-prosemirror's own `yCursorPlugin`, drawing this package's caret and selection, so it publishes
 * this editor's cursor while it has focus and places others' by Yjs's relative positions.
 * `collaborators(state)` lists who is here (without positions; the carets are y-prosemirror's).
 *
 * ```ts
 * union(defineBasicExtension(), definePlugin(ySyncPlugin(fragment)), defineYjsCursors({ awareness, user: { name: "Ada", color: "#2383e2" } }));
 * ```
 */
export function defineYjsCursors({ awareness, user, idleAfter = DEFAULT_IDLE_AFTER }: YjsCursorsOptions): Extension {
  const activity = new Activity(idleAfter);
  const identity = (u: AwarenessUser | undefined, clientId: number) => ({
    id: String(clientId),
    name: u?.name ?? `User ${clientId}`,
    color: u?.color ?? "#ffa500",
  });
  const cursors = yCursorPlugin(awareness, {
    cursorBuilder: (u: AwarenessUser, clientId: number) => {
      const who = identity(u, clientId);
      return createCaret(who, { idle: activity.isIdle(who.id) });
    },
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
    awareness.on("change", onChange);
    return () => awareness.off("change", onChange);
  });

  return definePlugin([collaborationPlugin(activity), cursors, presence]);
}
