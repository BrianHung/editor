import { defineKeymap, definePlugin, parseContent, Priority, union, withPriority } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions";
import { Plugin } from "prosemirror-state";
import { useState } from "react";
import { prosemirrorToYXmlFragment, redoCommand, undoCommand, yCursorPlugin, ySyncPlugin, yUndoPlugin } from "y-prosemirror";
import { Awareness, applyAwarenessUpdate, encodeAwarenessUpdate, removeAwarenessStates } from "y-protocols/awareness";
import * as Y from "yjs";
import { type Person, Peers, people } from "./peers";

/** One person's copy of the document, and their presence: who they are and where their cursor is. */
function replica(person: Person) {
  const doc = new Y.Doc();
  const awareness = new Awareness(doc);
  awareness.setLocalStateField("user", person);
  return { doc, awareness, fragment: doc.getXmlFragment("prosemirror") };
}
type Replica = ReturnType<typeof replica>;

/**
 * A network in memory. A replica that joins catches up with the others and they with it; while it is
 * in, each change it makes reaches them a moment later (as a network's would: never while the
 * editor that made it is still drawing it). Leaving takes its cursor away.
 */
function room() {
  const online = new Set<Replica>();
  const others = (me: Replica) => [...online].filter((r) => r !== me);
  return (me: Replica) => {
    const send = (update: Uint8Array, origin: unknown) => {
      if (origin !== online) for (const other of others(me)) queueMicrotask(() => Y.applyUpdate(other.doc, update, online));
    };
    const sendPresence = ({ added, updated, removed }: Record<string, number[]>, origin: unknown) => {
      if (origin === online) return;
      const update = encodeAwarenessUpdate(me.awareness, [...added!, ...updated!, ...removed!]);
      for (const other of others(me)) queueMicrotask(() => applyAwarenessUpdate(other.awareness, update, online));
    };
    online.add(me);
    me.awareness.setLocalState(me.awareness.getLocalState());
    for (const other of others(me)) {
      Y.applyUpdate(other.doc, Y.encodeStateAsUpdate(me.doc, Y.encodeStateVector(other.doc)), online);
      Y.applyUpdate(me.doc, Y.encodeStateAsUpdate(other.doc, Y.encodeStateVector(me.doc)), online);
      applyAwarenessUpdate(other.awareness, encodeAwarenessUpdate(me.awareness, [me.doc.clientID]), online);
      applyAwarenessUpdate(me.awareness, encodeAwarenessUpdate(other.awareness, [other.doc.clientID]), online);
    }
    me.doc.on("update", send);
    me.awareness.on("update", sendPresence);
    return () => {
      me.doc.off("update", send);
      me.awareness.off("update", sendPresence);
      for (const other of others(me)) {
        removeAwarenessStates(other.awareness, [me.doc.clientID], online);
        removeAwarenessStates(me.awareness, [other.doc.clientID], online);
      }
      online.delete(me);
    };
  };
}

/**
 * y-prosemirror in an editor: the document is the replica's, cursors come from its awareness, and
 * undo takes back only this person's changes. The plugins are made once, so turning the connection
 * off and on keeps their state. `seed` is HTML for a replica that starts with the document.
 */
function yjs(r: Replica, seed?: string) {
  let plugins: Plugin[] | undefined;
  return union(
    defineBasicExtension(),
    definePlugin(({ schema }) => {
      if (seed && r.fragment.length === 0) prosemirrorToYXmlFragment(parseContent(schema, seed), r.fragment);
      plugins ??= [ySyncPlugin(r.fragment), yCursorPlugin(r.awareness), yUndoPlugin()];
      return plugins;
    }),
    withPriority(defineKeymap({ "Mod-z": undoCommand, "Mod-y": redoCommand, "Mod-Shift-z": redoCommand }), Priority.high),
  );
}

/**
 * The replica's place in the room, for as long as the plugin is in the editor. It joins after the
 * editor is drawn, since joining changes the other editor.
 */
const connection = (join: ReturnType<typeof room>, r: Replica) => () =>
  definePlugin(
    new Plugin({
      view() {
        let leave: (() => void) | undefined;
        let gone = false;
        queueMicrotask(() => {
          if (!gone) leave = join(r);
        });
        return {
          destroy() {
            gone = true;
            leave?.();
          },
        };
      },
    }),
  );

const SEED = "<p>Two editors, one document: type in either. Turn one offline, edit both, and turn it back on.</p>";

export function YjsDemo() {
  const [peers] = useState(() => {
    const join = room();
    const [ada, grace] = [replica(people[0]), replica(people[1])];
    return [
      { binding: yjs(ada, SEED), connect: connection(join, ada) },
      { binding: yjs(grace), connect: connection(join, grace) },
    ] as const;
  });
  return <Peers peers={peers} />;
}
