import * as A from "@automerge/automerge";
import { Presence } from "@automerge/automerge-repo/slim";
import { basicSchemaAdapter, type DocHandle, pmDocFromSpans, pmNodeToSpans, SchemaAdapter, syncPlugin } from "@automerge/prosemirror";
import { defineAutomergeCursors } from "@editor-components/collaboration/automerge";
import { defineMarks, defineNodes, definePlugin, union } from "@editor-components/core";
import { defineBaseKeymap } from "@editor-components/extensions/base-keymap";
import { defineHistory } from "@editor-components/extensions/history";
import type { Schema } from "prosemirror-model";
import type { Plugin } from "prosemirror-state";
import { useState } from "react";
import { connection, type Person, Peers, people } from "./shared/peers";

type Text = { text: string };
const PATH = ["text"];

/** A message one replica sends the others outside the document: presence, here. */
type Ephemeral = { senderId: string; message: unknown };

/**
 * One person's copy of the document, behind the handle the binding reads and changes it through,
 * and their presence on it. `receive` applies changes from elsewhere, `onLocal` hears of each change
 * made here, and `broadcast` and the `ephemeral-message` event carry presence, as a `DocHandle`'s do.
 */
function replica(person: Person, start: A.Doc<Text>) {
  const id = person.name.toLowerCase();
  let doc = A.load<Text>(A.save(start));
  const listeners = new Set<Parameters<DocHandle<Text>["on"]>[1]>();
  const local = new Set<(changes: A.Change[]) => void>();
  const ephemeral = new Set<(e: Ephemeral) => void>();
  const outbox = new Set<(message: unknown) => void>();
  const commit = (next: A.Doc<Text>, patches: A.Patch[], patchInfo: A.PatchInfo<Text>) => {
    doc = next;
    for (const listener of listeners) listener({ handle, doc, patches, patchInfo });
  };
  const handle = {
    id,
    person,
    doc: () => doc,
    change(fn: A.ChangeFn<Text>) {
      const before = doc;
      let patches: A.Patch[] = [];
      let info: A.PatchInfo<Text> | undefined;
      const next = A.change(doc, { patchCallback: (p, i) => ((patches = p), (info = i)) }, fn);
      if (info) commit(next, patches, info);
      else doc = next;
      const changes = A.getChanges(before, next);
      for (const send of local) send(changes);
    },
    receive(changes: A.Change[]) {
      let patches: A.Patch[] = [];
      let info: A.PatchInfo<Text> | undefined;
      const [next] = A.applyChanges(doc, changes, { patchCallback: (p, i) => ((patches = p), (info = i)) });
      if (patches.length && info) commit(next, patches, info);
      else doc = next;
    },
    // biome-ignore lint/suspicious/noExplicitAny: one signature for the binding's "change" and presence's "ephemeral-message".
    on(event: "change" | "ephemeral-message", listener: any) {
      (event === "change" ? listeners : ephemeral).add(listener);
    },
    // biome-ignore lint/suspicious/noExplicitAny: as `on`.
    off(event: "change" | "ephemeral-message", listener: any) {
      (event === "change" ? listeners : ephemeral).delete(listener);
    },
    onLocal(send: (changes: A.Change[]) => void) {
      local.add(send);
      return () => void local.delete(send);
    },
    broadcast(message: unknown) {
      for (const send of outbox) send(message);
    },
    onBroadcast(send: (message: unknown) => void) {
      outbox.add(send);
      return () => void outbox.delete(send);
    },
    hear(e: Ephemeral) {
      for (const listener of ephemeral) listener(e);
    },
  };
  // biome-ignore lint/suspicious/noExplicitAny: the handle has the part of a DocHandle that Presence uses.
  const presence = new Presence<{ user: Person }>({ handle: handle as any });
  return Object.assign(handle, { presence });
}
type Replica = ReturnType<typeof replica>;

/**
 * A network in memory. A replica that joins catches up with the others and they with it, and its
 * presence starts; while it is in, each change it makes and its presence reach them a moment later
 * (as a network's would: never while the editor that made it is still drawing it). Leaving stops its
 * presence, which takes its cursor away.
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
    const stopDoc = me.onLocal((changes) => {
      for (const other of others(me)) queueMicrotask(() => other.receive(changes));
    });
    const stopPresence = me.onBroadcast((message) => {
      for (const other of others(me)) queueMicrotask(() => other.hear({ senderId: me.id, message }));
    });
    me.presence.start({ initialState: { ...me.presence.getLocalState(), user: me.person } });
    return () => {
      me.presence.stop();
      stopDoc();
      stopPresence();
      online.delete(me);
    };
  };
}

/**
 * The adapter's mappings with the editor's own node and mark types: the binding makes nodes from
 * them, so they must be the editor's, not the copies the adapter made its schema with.
 */
function rebind(adapter: SchemaAdapter, schema: Schema): SchemaAdapter {
  const missing = (name: string): never => {
    throw new RangeError(`"${name}" isn't in the editor's schema.`);
  };
  const node = ({ name }: { name: string }) => schema.nodes[name] ?? missing(name);
  const mark = ({ name }: { name: string }) => schema.marks[name] ?? missing(name);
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
 * that schema's nodes and marks, with ProseMirror's own history. Cursors travel in automerge-repo's
 * `Presence` (`defineAutomergeCursors`). The plugins are made once, so turning the connection off
 * and on keeps them.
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
    defineAutomergeCursors({ handle, path: PATH, adapter: basicSchemaAdapter, presence: handle.presence }),
  );
}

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
    const [ada, grace] = [replica(people[0], doc), replica(people[1], doc)];
    const content = pmDocFromSpans(basicSchemaAdapter, A.spans(doc, PATH)).toJSON();
    return [
      { binding: automerge(ada), connect: connection(join, ada), content },
      { binding: automerge(grace), connect: connection(join, grace), content },
    ] as const;
  });
  return <Peers label="Automerge" peers={peers} />;
}
