import * as A from "@automerge/automerge";
import { basicSchemaAdapter, type DocHandle, pmDocFromSpans, pmNodeToSpans, SchemaAdapter, syncPlugin } from "@automerge/prosemirror";
import { defineMarks, defineNodes, definePlugin, union } from "@editor-components/core";
import { defineBaseKeymap, defineHistory } from "@editor-components/extensions";
import type { Schema } from "prosemirror-model";
import { Plugin } from "prosemirror-state";
import { useState } from "react";
import { Peers } from "./peers";

type Text = { text: string };
const PATH = ["text"];

/**
 * One person's copy of the document, behind the handle the binding reads and changes it through.
 * `receive` applies changes from elsewhere, and `onLocal` hears of each change made here.
 */
function replica(start: A.Doc<Text>) {
  let doc = A.load<Text>(A.save(start));
  const listeners = new Set<Parameters<DocHandle<Text>["on"]>[1]>();
  const local = new Set<(changes: A.Change[]) => void>();
  const commit = (next: A.Doc<Text>, patches: A.Patch[], patchInfo: A.PatchInfo<Text>) => {
    doc = next;
    for (const listener of listeners) listener({ handle, doc, patches, patchInfo });
  };
  const handle = {
    doc: () => doc,
    change(fn: A.ChangeFn<Text>) {
      const before = doc;
      let patches: A.Patch[] = [];
      let info: A.PatchInfo<Text> | undefined;
      const next = A.change(doc, { patchCallback: (p, i) => ((patches = p), (info = i)) }, fn);
      commit(next, patches, info!);
      const changes = A.getChanges(before, next);
      for (const send of local) send(changes);
    },
    receive(changes: A.Change[]) {
      let patches: A.Patch[] = [];
      let info: A.PatchInfo<Text> | undefined;
      const [next] = A.applyChanges(doc, changes, { patchCallback: (p, i) => ((patches = p), (info = i)) });
      if (patches.length) commit(next, patches, info!);
      else doc = next;
    },
    on: (_: "change", listener: Parameters<DocHandle<Text>["on"]>[1]) => void listeners.add(listener),
    off: (_: "change", listener: Parameters<DocHandle<Text>["on"]>[1]) => void listeners.delete(listener),
    onLocal(send: (changes: A.Change[]) => void) {
      local.add(send);
      return () => void local.delete(send);
    },
  };
  return handle;
}
type Replica = ReturnType<typeof replica>;

/**
 * A network in memory. A replica that joins catches up with the others and they with it; while it is
 * in, each change it makes reaches them a moment later (as a network's would: never while the
 * editor that made it is still drawing it).
 */
function room() {
  const online = new Set<Replica>();
  const others = (me: Replica) => [...online].filter((r) => r !== me);
  return (me: Replica) => {
    online.add(me);
    for (const other of others(me)) {
      other.receive(A.getAllChanges(me.doc()));
      me.receive(A.getAllChanges(other.doc()));
    }
    const stop = me.onLocal((changes) => {
      for (const other of others(me)) queueMicrotask(() => other.receive(changes));
    });
    return () => {
      stop();
      online.delete(me);
    };
  };
}

/**
 * The adapter's mappings with the editor's own node and mark types: the binding makes nodes from
 * them, so they must be the editor's, not the copies the adapter made its schema with.
 */
function rebind(adapter: SchemaAdapter, schema: Schema): SchemaAdapter {
  const node = (type: { name: string }) => schema.nodes[type.name]!;
  const mark = (type: { name: string }) => schema.marks[type.name]!;
  return Object.assign(Object.create(SchemaAdapter.prototype), adapter, {
    schema,
    unknownBlock: node(adapter.unknownBlock),
    unknownLeaf: node(adapter.unknownLeaf),
    unknownMark: mark(adapter.unknownMark),
    nodeMappings: adapter.nodeMappings.map((m) => ({ ...m, outer: m.outer && node(m.outer), content: node(m.content) })),
    markMappings: adapter.markMappings.map((m) => ({ ...m, prosemirrorMark: mark(m.prosemirrorMark) })),
  });
}

/**
 * @automerge/prosemirror in an editor. Its blocks are the adapter's schema, so the editor takes
 * that schema's nodes and marks, with ProseMirror's own history. Automerge has no presence, so there
 * are no remote cursors. The plugin is made once, so turning the connection off and on keeps it.
 */
function automerge(handle: Replica) {
  const { nodes, marks } = basicSchemaAdapter.schema.spec;
  let plugin: Plugin | undefined;
  return union(
    defineNodes(nodes),
    defineMarks(marks),
    defineHistory(),
    defineBaseKeymap(),
    definePlugin(({ schema }) => (plugin ??= syncPlugin({ adapter: rebind(basicSchemaAdapter, schema), handle, path: PATH }))),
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

/** A document both start from, as if each had loaded it earlier. */
function start() {
  const { schema } = basicSchemaAdapter;
  const seed = schema.node("doc", null, [
    schema.node("paragraph", null, [schema.text("Two editors, one document: type in either. Turn one offline, edit both, and turn it back on.")]),
  ]);
  return A.change(A.from<Text>({ text: "" }), (d) => A.updateSpans(d, PATH, pmNodeToSpans(basicSchemaAdapter, seed)));
}

export function AutomergeDemo() {
  const [peers] = useState(() => {
    const join = room();
    const doc = start();
    const [ada, grace] = [replica(doc), replica(doc)];
    const content = pmDocFromSpans(basicSchemaAdapter, A.spans(doc, PATH)).toJSON();
    return [
      { binding: automerge(ada), connect: connection(join, ada), content },
      { binding: automerge(grace), connect: connection(join, grace), content },
    ] as const;
  });
  return <Peers peers={peers} />;
}
