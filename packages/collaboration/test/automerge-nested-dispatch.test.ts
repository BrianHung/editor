import * as A from "@automerge/automerge";
import { basicSchemaAdapter, type DocHandle, pmDocFromSpans, pmNodeToSpans } from "@automerge/prosemirror";
import { createState, markSpecs, nodeSpecs, plugins, transactionListener, union } from "@editor-components/core";
import { dispatchTransaction, isRemoteTransaction } from "@editor-components/core/binding";
import { Plugin } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { automergeSync } from "../src/automerge";

const path = ["text"];
type Text = { text: string };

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
  return { handle, remote: (fn: (d: Text) => void) => handle.change(fn) };
}

let view: EditorView | undefined;
afterEach(() => view?.destroy());

// `automergeSync` knows a peer's change by a flag set for as long as the binding's listener
// runs, not by the transaction: anything dispatched meanwhile is taken for the peer's. Here a plugin
// view answers the peer's change with an edit of this editor's own (as an upload finishing, or a
// view that fixes what it was drawn with, might), and that edit is called remote too: the suggest
// mode wouldn't record it, comments wouldn't report it, a character limit wouldn't refuse it.
test("an edit dispatched during a remote change is local", () => {
  // an edit dispatched while another peer's Automerge change is drawn is this editor's own
  const { schema } = basicSchemaAdapter;
  const seed = schema.node("doc", null, [schema.node("paragraph", null, [schema.text("Hello")])]);
  const doc = A.change(A.from<Text>({ text: "" }), (d) => A.updateSpans(d, path, pmNodeToSpans(basicSchemaAdapter, seed)));
  const { handle, remote } = handleOf(doc);
  const seen: { text: string; remote: boolean }[] = [];
  let answered = false;
  const answering = new Plugin({
    view: () => ({
      update(view) {
        if (answered || !view.state.doc.textContent.includes("!")) return;
        answered = true;
        view.dispatch(view.state.tr.insertText("?", view.state.doc.content.size - 1));
      },
    }),
  });
  const { nodes, marks } = schema.spec;
  view = new EditorView(document.createElement("div"), {
    state: createState(
      union(
        nodeSpecs.of(nodes.toObject()),
        markSpecs.of(marks.toObject()),
        automergeSync({ handle, path, adapter: basicSchemaAdapter }),
        plugins.of(answering),
        transactionListener.of(({ transactions, state }) => {
          for (const tr of transactions) if (tr.docChanged) seen.push({ text: tr.doc.textContent, remote: isRemoteTransaction(tr, state) });
        }),
      ),
      { content: pmDocFromSpans(basicSchemaAdapter, A.spans(doc, path)).toJSON() },
    ),
    dispatchTransaction,
  });
  remote((d) => A.splice(d, path, 0, 0, "!"));
  expect(view.state.doc.textContent).toBe("!Hello?");
  expect(seen).toEqual([
    { text: "!Hello", remote: true },
    { text: "!Hello?", remote: false },
  ]);
});
