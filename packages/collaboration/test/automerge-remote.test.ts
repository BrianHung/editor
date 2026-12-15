import * as A from "@automerge/automerge";
import { basicSchemaAdapter, pmDocFromSpans, pmNodeToSpans, SchemaAdapter, syncPlugin } from "@automerge/prosemirror";
import type { Schema } from "prosemirror-model";
import { addComment, defineComments } from "@editor-components/comments";
import { createState, defineMarks, defineNodes, definePlugin, dispatchTransaction, isRemoteTransaction, transactionListeners, union } from "@editor-components/core";
import { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { defineAutomergeCursors, type AutomergePresence } from "../src/automerge";

const path = ["text"];
type Text = { text: string };

/** A handle of the shape @automerge/prosemirror's `syncPlugin` edits through, and a way for another peer to change it. */
function handleOf(doc: A.Doc<Text>) {
  const listeners = new Set<(e: unknown) => void>();
  const change = (fn: (d: Text) => void) => {
    const before = doc;
    let patches: A.Patch[] = [];
    doc = A.change(doc, { patchCallback: (p) => void (patches = p) }, fn);
    for (const listener of listeners) listener({ doc, patches, patchInfo: { before, after: doc, source: "change" } });
  };
  return {
    handle: {
      doc: () => doc,
      change,
      on: (_: string, l: (e: unknown) => void) => void listeners.add(l),
      off: (_: string, l: (e: unknown) => void) => void listeners.delete(l),
    },
    // Another peer's edit, as a sync message merged into this replica.
    remote: (fn: (d: Text) => void) => change(fn),
  };
}

/** The adapter with the editor's own node and mark types, as the collaboration guide's demo makes it. */
function rebind(adapter: SchemaAdapter, schema: Schema): SchemaAdapter {
  const node = ({ name }: { name: string }) => schema.nodes[name]!;
  const mark = ({ name }: { name: string }) => schema.marks[name]!;
  return Object.assign(Object.create(SchemaAdapter.prototype), adapter, {
    schema,
    unknownBlock: node(adapter.unknownBlock),
    unknownLeaf: node(adapter.unknownLeaf),
    unknownMark: mark(adapter.unknownMark),
    nodeMappings: adapter.nodeMappings.map((m) => ({ ...m, outer: m.outer && node(m.outer), content: node(m.content) })),
    markMappings: adapter.markMappings.map((m) => ({ ...m, prosemirrorMark: mark(m.prosemirrorMark) })),
  });
}

const presence: AutomergePresence = {
  broadcast: () => {},
  getLocalState: () => ({}),
  getPeerStates: () => ({ value: {} }),
  on: () => {},
  off: () => {},
};

let view: EditorView | undefined;
afterEach(() => view?.destroy());

// @automerge/prosemirror dispatches another peer's change as a plain transaction (only
// `addToHistory: false`), with no plugin key to know it by. The Yjs and Loro guides register
// `remoteTransactions` for their bindings; the Automerge adapter neither does nor documents it, and
// there is nothing on the transaction an app could test. So every package that tells a peer's edit
// from this person's takes it for this person's: comments report it to `onChange` (to be stored as
// this peer's), block ids are written over it, and the suggest mode rewrites it as this person's
// suggestion, which `syncPlugin` (ignoring transactions while it dispatches) never writes back.
test("with defineAutomergeCursors, another peer's Automerge change is known as remote", async () => {
  const { schema } = basicSchemaAdapter;
  const seed = schema.node("doc", null, [schema.node("paragraph", null, [schema.text("Hello world")])]);
  const doc = A.change(A.from<Text>({ text: "" }), (d) => A.updateSpans(d, path, pmNodeToSpans(basicSchemaAdapter, seed)));
  const { handle, remote } = handleOf(doc);
  const { nodes, marks } = schema.spec;
  const reported: unknown[] = [];
  const remoteSeen: boolean[] = [];
  const extension =
    union(
      defineNodes(nodes),
      defineMarks(marks),
      definePlugin(({ schema }) => syncPlugin({ adapter: rebind(basicSchemaAdapter, schema), handle: handle as never, path })),
      defineAutomergeCursors({ handle, path, adapter: basicSchemaAdapter, presence }),
      defineComments({ onChange: (comments) => void reported.push(comments) }),
      transactionListeners.of(({ transactions, state }) => {
        for (const tr of transactions) if (tr.docChanged) remoteSeen.push(isRemoteTransaction(tr, state));
      }),
    );
  view = new EditorView(document.createElement("div"), {
    state: createState(extension, { content: pmDocFromSpans(basicSchemaAdapter, A.spans(doc, path)).toJSON() }),
    dispatchTransaction,
  });
  addComment("c", { from: 7, to: 12 })(view.state, view.dispatch);
  reported.length = 0;
  // Another peer types at the start.
  remote((d) => A.splice(d, path, 0, 0, "Oh, "));
  expect(view.state.doc.textContent).toBe("Oh, Hello world");
  // Actual: [false], and the comment's move reported as this peer's.
  expect({ remote: remoteSeen, reportedToOnChange: reported.length }).toEqual({ remote: [true], reportedToOnChange: 0 });
});
