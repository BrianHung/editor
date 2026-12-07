import { defineLoroCursors } from "@editor-components/collaboration/loro";
import { defineKeymap, definePlugin, parseContent, Priority, remoteTransactions, union, withPriority } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions/basic";
import { LoroDoc } from "loro-crdt";
import { CursorEphemeralStore, type LoroDocType, LoroSyncPlugin, LoroUndoPlugin, loroSyncPluginKey, redo, undo, updateLoroToPmState } from "loro-prosemirror";
import { EditorState, type Plugin } from "prosemirror-state";
import { useState } from "react";
import { connection, type Person, Peers, people, SEED } from "./shared/peers";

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
 * store (`defineLoroCursors`), and undo takes back only this person's changes. The plugins are made
 * once, so turning the connection off and on keeps their state. `seed` is HTML for a replica that
 * starts with the document.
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
      plugins ??= [LoroSyncPlugin({ doc: r.doc }), LoroUndoPlugin({ doc: r.doc })];
      return plugins;
    }),
    // Another peer's edits, and the shared document's first load, come in as these loro-sync updates.
    remoteTransactions.of((tr) => {
      const type = tr.getMeta(loroSyncPluginKey)?.type;
      return type === "non-local-updates" || type === "update-state";
    }),
    defineLoroCursors({ store: r.cursors, user: r.person }),
    withPriority(defineKeymap({ "Mod-z": undo, "Mod-y": redo, "Mod-Shift-z": redo }), Priority.high),
  );
}

export function LoroDemo() {
  const [peers] = useState(() => {
    const join = room();
    const [ada, grace] = [replica(people[0]), replica(people[1])];
    return [
      { binding: loro(ada, SEED), connect: connection(join, ada) },
      { binding: loro(grace), connect: connection(join, grace) },
    ] as const;
  });
  return <Peers label="Loro" peers={peers} />;
}
