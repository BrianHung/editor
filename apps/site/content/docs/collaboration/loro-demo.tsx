import { defineKeymap, definePlugin, parseContent, Priority, union, withPriority } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions";
import { LoroDoc } from "loro-crdt";
import {
  CursorEphemeralStore,
  type LoroDocType,
  LoroEphemeralCursorPlugin,
  LoroSyncPlugin,
  LoroUndoPlugin,
  redo,
  undo,
  updateLoroToPmState,
} from "loro-prosemirror";
import { EditorState, Plugin } from "prosemirror-state";
import { useState } from "react";
import { type Person, Peers, people } from "./peers";

/** One person's copy of the document, and the cursors: theirs, and the others' as they last heard. */
function replica(person: Person) {
  const doc = new LoroDoc() as LoroDocType;
  return { person, doc, cursors: new CursorEphemeralStore(doc.peerIdStr) };
}
type Replica = ReturnType<typeof replica>;

/**
 * A network in memory. A replica that joins catches up with the others and they with it; while it is
 * in, each change it commits reaches them a moment later (as a network's would: never while the
 * editor that made it is still drawing it). Leaving takes its cursor away.
 */
function room() {
  const online = new Set<Replica>();
  const others = (me: Replica) => [...online].filter((r) => r !== me);
  return (me: Replica) => {
    online.add(me);
    for (const other of others(me)) {
      other.doc.import(me.doc.export({ mode: "update", from: other.doc.oplogVersion() }));
      me.doc.import(other.doc.export({ mode: "update", from: me.doc.oplogVersion() }));
      other.cursors.apply(me.cursors.encodeAll());
      me.cursors.apply(other.cursors.encodeAll());
    }
    const stopDoc = me.doc.subscribeLocalUpdates((update) => {
      for (const other of others(me)) queueMicrotask(() => other.doc.import(update));
    });
    const stopCursors = me.cursors.subscribeLocalUpdates((update) => {
      for (const other of others(me)) queueMicrotask(() => other.cursors.apply(update));
    });
    return () => {
      stopDoc();
      stopCursors();
      online.delete(me);
      for (const other of online) {
        other.cursors.delete(me.doc.peerIdStr);
        me.cursors.delete(other.doc.peerIdStr);
      }
    };
  };
}

/**
 * loro-prosemirror in an editor: the document is the replica's, cursors come from its ephemeral
 * store, and undo takes back only this person's changes. The plugins are made once, so turning the
 * connection off and on keeps their state. `seed` is HTML for a replica that starts with the document.
 */
function loro(r: Replica, seed?: string) {
  let plugins: Plugin[] | undefined;
  return union(
    defineBasicExtension(),
    definePlugin(({ schema }) => {
      if (seed && r.doc.getMap("doc").size === 0) {
        updateLoroToPmState(r.doc, new Map(), EditorState.create({ doc: parseContent(schema, seed) }));
        r.doc.commit();
      }
      plugins ??= [LoroSyncPlugin({ doc: r.doc }), LoroUndoPlugin({ doc: r.doc }), LoroEphemeralCursorPlugin(r.cursors, {
          user: r.person,
          createSelection: (peer) => ({ style: `background-color: ${r.cursors.getAll()[peer]?.user?.color ?? "#999999"}40` }),
        })];
      return plugins;
    }),
    withPriority(defineKeymap({ "Mod-z": undo, "Mod-y": redo, "Mod-Shift-z": redo }), Priority.high),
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

export function LoroDemo() {
  const [peers] = useState(() => {
    const join = room();
    const [ada, grace] = [replica(people[0]), replica(people[1])];
    return [
      { binding: loro(ada, SEED), connect: connection(join, ada) },
      { binding: loro(grace), connect: connection(join, grace) },
    ] as const;
  });
  return <Peers peers={peers} />;
}
