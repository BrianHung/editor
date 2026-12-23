// @vitest-environment jsdom
import { basicSetup } from "@editor-components/basic";
import { setup, tagged } from "@editor-components/test-utils";
import { TextSelection } from "prosemirror-state";
import { expect, test } from "vitest";
import { codeBlock } from "../src";

const b = tagged(basicSetup());

// `pasteOneLine` reads the slice's text with `textBetween` and no leaf text, so a hard break
// (Shift+Enter in a paragraph) reads as nothing and its words run together.
test("a hard break pasted in a caption keeps words apart", () => {
  const { view, destroy } = setup(basicSetup(), b.doc(b.pre("x"), b.p("one", b.br(), "two")));
  codeBlock.setCaption("", 0)(view.state, view.dispatch);
  const figure = view.state.doc.firstChild!;
  const para = view.state.doc.child(1);
  const paraStart = figure.nodeSize + 1;
  const slice = view.state.doc.slice(paraStart - 1, paraStart + para.content.size + 1);
  expect(slice.content.firstChild!.type.name).toBe("paragraph");
  const captionStart = 1 + figure.firstChild!.nodeSize + 1;
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, captionStart)));
  view.someProp("handlePaste", (f) => f(view, new Event("paste") as ClipboardEvent, slice, false));
  expect(view.state.doc.firstChild!.lastChild!.textContent).toBe("one two");
  destroy();
});
