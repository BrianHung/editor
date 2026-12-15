// @vitest-environment jsdom
import { defineBasicExtension } from "@editor-components/basic";
import { setup } from "@editor-components/test-utils";
import { TextSelection } from "prosemirror-state";
import { expect, test } from "vitest";
import { setCodeCaption } from "../src";

// `pasteOneLine` reads the slice's text with `textBetween` and no leaf text, so a hard break
// (Shift+Enter in a paragraph) reads as nothing and its words run together.
test("a paragraph with a hard break pasted in a caption keeps its words apart", () => {
  const { view, destroy } = setup(defineBasicExtension(), "<pre><code>x</code></pre><p>one<br>two</p>");
  setCodeCaption("", 0)(view.state, view.dispatch);
  const figure = view.state.doc.firstChild!;
  const para = view.state.doc.child(1);
  const paraStart = figure.nodeSize + 1;
  const slice = view.state.doc.slice(paraStart - 1, paraStart + para.content.size + 1);
  expect(slice.content.firstChild!.type.name).toBe("paragraph");
  const captionStart = 1 + figure.firstChild!.nodeSize + 1;
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, captionStart)));
  view.someProp("handlePaste", (f) => f(view, new Event("paste") as ClipboardEvent, slice));
  expect(view.state.doc.firstChild!.lastChild!.textContent).toBe("one two");
  destroy();
});
