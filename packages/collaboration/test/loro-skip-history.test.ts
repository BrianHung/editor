import { createState, plugins, union } from "@editor-components/core";
import { dispatchTransaction } from "@editor-components/core/binding";
import { skipHistory } from "@editor-components/core/internal";

import { basicSetup } from "@editor-components/basic";
import { LoroDoc } from "loro-crdt";
import { type LoroDocType, LoroUndoPlugin, redo, undo, updateLoroToPmState } from "loro-prosemirror";
import { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { loroSync } from "../src/loro";

let view: EditorView | undefined;
afterEach(() => view?.destroy());
const settle = () => new Promise((resolve) => setTimeout(resolve, 10));

function editor() {
  const doc: LoroDocType = new LoroDoc();
  const state = createState(union(basicSetup(), loroSync({ doc }), plugins.of(LoroUndoPlugin({ doc }))), {
    content: "<p>Keep</p><p>Move me</p><p>Tail</p>",
  });
  // The page as loaded: in the document before the editor binds to it.
  updateLoroToPmState(doc, new Map(), state);
  view = new EditorView(document.createElement("div"), { state, dispatchTransaction });
  return view;
}

const texts = (view: EditorView) => {
  const out: string[] = [];
  view.state.doc.forEach((block) => void out.push(block.textContent));
  return out;
};

// Loro's undo manager records every commit loro-prosemirror makes, whatever `addToHistory` says:
// undo brought back a block Move to had handed to another page, which kept it too.
test("a change kept out of the history is kept out of Loro's undo", async () => {
  const view = editor();
  await settle();
  view.dispatch(view.state.tr.insertText("!", 5));
  await settle();
  const tail = view.state.doc.child(0).nodeSize + view.state.doc.child(1).nodeSize;
  view.dispatch(skipHistory(view.state.tr.delete(tail, view.state.doc.content.size)));
  await settle();
  expect(texts(view)).toEqual(["Keep!", "Move me"]);
  undo(view.state, view.dispatch);
  await settle();
  expect(texts(view)).toEqual(["Keep", "Move me"]);
  redo(view.state, view.dispatch);
  await settle();
  expect(texts(view)).toEqual(["Keep!", "Move me"]);
});

test("an edit made after one kept out of the history is undone alone", async () => {
  const view = editor();
  await settle();
  view.dispatch(skipHistory(view.state.tr.insertText("?", 1)));
  await settle();
  view.dispatch(view.state.tr.insertText("!", 6));
  await settle();
  undo(view.state, view.dispatch);
  await settle();
  expect(texts(view)).toEqual(["?Keep", "Move me", "Tail"]);
});
