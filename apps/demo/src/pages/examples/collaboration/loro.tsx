import { loroSync } from "@editor-components/collaboration/loro";
import { parseContent, plugin, Prec, redo, undo, union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { LoroDoc } from "loro-crdt";
import { CursorEphemeralStore, type LoroDocType, LoroUndoPlugin, redo as loroRedo, undo as loroUndo, updateLoroToPmState } from "loro-prosemirror";
import { EditorState, type Plugin } from "prosemirror-state";
import { useState } from "react";
import { connection, only, type Person, Peers, people, SEED } from "./shared/peers";
import { editorText } from "@/components/editor-text";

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
 * store (`loroSync.cursors`), and undo takes back only this person's changes. The plugins are made
 * once, so turning the connection off and on keeps their state. `seed` is HTML for a replica that
 * starts with the document.
 */
function loro(r: Replica, seed?: string) {
  let undoPlugin: Plugin | undefined;
  return union(
    basicSetup(),
    editorText,
    plugin.compute([], ({ schema }) => {
      if (seed && r.doc.getMap("doc").size === 0) {
        updateLoroToPmState(r.doc, new Map(), EditorState.create({ doc: parseContent(schema, seed) }));
        r.doc.commit();
      }
      return [];
    }),
    // Another peer's edits, and the shared document's first load, are known as theirs.
    loroSync({ doc: r.doc }),
    plugin.compute([], () => (undoPlugin ??= LoroUndoPlugin({ doc: r.doc }))),
    loroSync.cursors({ store: r.cursors, user: r.person }),
    // ⌘Z and the undo command are Loro's, the only history: ahead of the one `basicSetup` brings, and
    // with nothing left to undo they stop rather than reach it.
    Prec.highest(union(undo.handler.of(only(loroUndo)), redo.handler.of(only(loroRedo)))),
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
