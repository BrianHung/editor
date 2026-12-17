import * as A from "@automerge/automerge";
import { basicSchemaAdapter, type DocHandle, pmDocFromSpans, pmNodeToSpans } from "@automerge/prosemirror";
import { addComment, comments } from "@editor-components/comments";
import { createState, markSpecs, nodeSpecs, transactionListener, union } from "@editor-components/core";
import { dispatchTransaction, isRemoteTransaction } from "@editor-components/core/binding";
import { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { type AutomergePresence, automergeCursors, automergeSync } from "../src/automerge";

const path = ["text"];
type Text = { text: string };

/** A handle of the shape @automerge/prosemirror's `syncPlugin` edits through, and a way for another peer to change it. */
function handleOf(doc: A.Doc<Text>) {
  const listeners = new Set<Parameters<DocHandle<A.Doc<Text>>["on"]>[1]>();
  const handle: DocHandle<A.Doc<Text>> = {
    doc: () => doc,
    change: (fn) => {
      const before = doc;
      let patches: A.Patch[] = [];
      doc = A.change(doc, { patchCallback: (p) => void (patches = p) }, fn);
      for (const listener of listeners) listener({ handle, doc, patches, patchInfo: { before, after: doc, source: "change" } });
    },
    on: (_, listener) => void listeners.add(listener),
    off: (_, listener) => void listeners.delete(listener),
  };
  // Another peer's edit, as a sync message merged into this replica.
  return { handle, remote: (fn: (d: Text) => void) => handle.change(fn) };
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
// `addToHistory: false`), with nothing on it an app could test. Through `automergeSync` it is
// known as remote, as Yjs's and Loro's are: comments don't report it to `onChange` (to be stored as
// this peer's), block ids aren't written over it, and the suggest mode doesn't rewrite it as this
// person's suggestion.
test("automergeSync marks peer changes remote, own changes local", async () => {
  // with automergeSync, another peer's Automerge change is known as remote, and this editor's own isn't
  const { schema } = basicSchemaAdapter;
  const seed = schema.node("doc", null, [schema.node("paragraph", null, [schema.text("Hello world")])]);
  const doc = A.change(A.from<Text>({ text: "" }), (d) => A.updateSpans(d, path, pmNodeToSpans(basicSchemaAdapter, seed)));
  const { handle, remote } = handleOf(doc);
  const { nodes, marks } = schema.spec;
  const reported: unknown[] = [];
  const remoteSeen: boolean[] = [];
  const extension = union(
    nodeSpecs.of(nodes.toObject()),
    markSpecs.of(marks.toObject()),
    automergeSync({ handle, path, adapter: basicSchemaAdapter }),
    automergeCursors({ handle, path, adapter: basicSchemaAdapter, presence }),
    comments({ onChange: (comments) => void reported.push(comments) }),
    transactionListener.of(({ transactions, state }) => {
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
  expect({ remote: remoteSeen, reportedToOnChange: reported.length }).toEqual({ remote: [true], reportedToOnChange: 0 });
  // Typed here, and written to the handle: this editor's own.
  view.dispatch(view.state.tr.insertText("!", view.state.doc.content.size - 1));
  expect(remoteSeen).toEqual([true, false]);
  expect(A.spans(handle.doc(), path).some((span) => span.type === "text" && span.value.includes("world!"))).toBe(true);
});
