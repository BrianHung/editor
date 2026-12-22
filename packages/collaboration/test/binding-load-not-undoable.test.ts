import { createState, parseContent, union, undo } from "@editor-components/core";
import { dispatchTransaction } from "@editor-components/core/binding";

import { basicSetup } from "@editor-components/basic";
import { LoroDoc } from "loro-crdt";
import { type LoroDocType, updateLoroToPmState } from "loro-prosemirror";
import { EditorState } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { loroSync } from "../src/loro";

let view: EditorView | undefined;
afterEach(() => view?.destroy());
const settle = () => new Promise((resolve) => setTimeout(resolve, 10));

// loro-prosemirror draws the shared document's first load, and every peer's change, as an ordinary
// transaction, which prosemirror-history records: ⌘Z under `basicSetup`'s history took the whole
// shared document back. A binding's drawing is never this editor's edit, whichever library drew it.
test("history undoes typing, not the shared document's load", async () => {
  const doc: LoroDocType = new LoroDoc();
  const setup = basicSetup();
  const shared = EditorState.create({ doc: parseContent(createState(setup).schema, "<p>Shared</p>") });
  updateLoroToPmState(doc, new Map(), shared);
  doc.commit();
  view = new EditorView(document.createElement("div"), { state: createState(union(setup, loroSync({ doc }))), dispatchTransaction });
  await settle();
  expect(view.state.doc.textContent).toBe("Shared");
  view.dispatch(view.state.tr.insertText("!", 7));
  await settle();
  while (undo(view.state, view.dispatch)) await settle();
  expect(view.state.doc.textContent).toBe("Shared");
});
