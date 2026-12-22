import { mode, setMode, union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { commentsOf, comments } from "@editor-components/comments";
import { setup } from "@editor-components/test-utils";
import { TextSelection } from "prosemirror-state";
import { findWrapping } from "prosemirror-transform";
import { afterEach, expect, test } from "vitest";
import { suggestions, review } from "../src";

let editor: ReturnType<typeof setup> | undefined;
afterEach(() => editor?.destroy());

/** An editor in the suggest mode with a comment on "world". */
function commented(html: Parameters<typeof setup>[1]) {
  editor = setup(union(basicSetup(), suggestions(), comments(), mode({ mode: "edit" })), html);
  const { view } = editor;
  let from = -1;
  view.state.doc.descendants((node, pos) => {
    if (from < 0 && node.text?.includes("world")) from = pos + node.text.indexOf("world");
  });
  comments.add("c", { from, to: from + 5 })(view.state, view.dispatch);
  setMode("suggest")(view.state, view.dispatch);
  return view;
}
const commentedText = (view: ReturnType<typeof commented>) => {
  const [c] = commentsOf(view.state).comments;
  return c && { text: view.state.doc.textBetween(c.from, c.to), orphaned: c.orphaned };
};

// An edit the library can't record exactly is recorded as the blocks replaced (`replacingBlocks`):
// the edit runs, then a struck copy of the old blocks is inserted before what it made. A comment
// maps with the edit into the new, inserted blocks, never onto the struck copy, so rejecting the
// suggestion (which should leave the document, comments included, as before) orphans it for good.
test("a comment survives a rejected quote suggestion", () => {
  // a comment on text a suggestion wraps in a quote is still on that text after the suggestion is rejected
  const view = commented(({ doc, p }) => doc(p("Hello world"), p("next")));
  const range = view.state.doc.resolve(3).blockRange()!;
  view.dispatch(view.state.tr.wrap(range, findWrapping(range, view.state.schema.nodes.blockquote!)!));
  setMode("edit")(view.state, view.dispatch);
  review.rejectAll(view.state, view.dispatch);
  expect(view.state.doc.toString()).toBe('doc(paragraph("Hello world"), paragraph("next"))');
  expect(commentedText(view)).toEqual({ text: "world", orphaned: false });
});

// Worse, a plain Delete over a selection across two paragraphs takes the same path: suggesting the
// deletion, which changes nothing until someone accepts it, already orphans the comment on the
// struck text (and `onChange` reports it orphaned). In one paragraph the same deletion keeps it.
test("a suggested cross-paragraph delete keeps the comment", () => {
  const view = commented(({ doc, p }) => doc(p("Hello world"), p("next one")));
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 3, 17)).deleteSelection());
  expect(commentedText(view)).toEqual({ text: "world", orphaned: false });
});
