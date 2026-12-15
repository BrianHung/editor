import { defineBasicExtension } from "@editor-components/basic";
import { createState, union } from "@editor-components/core";
import { type EditorState, TextSelection } from "prosemirror-state";
import { expect, test } from "vitest";
import { leaveQuote } from "../src/blockquote";

const extension = union(defineBasicExtension());

function state(html: string, from: number, to = from): EditorState {
  const made = createState(extension, { content: html });
  return made.apply(made.tr.setSelection(TextSelection.create(made.doc, from, to)));
}

function run(before: EditorState) {
  let after: EditorState | null = null;
  const ran = leaveQuote(before, (tr) => {
    after = before.apply(tr);
  });
  return { ran, after: after as EditorState | null };
}

const QUOTE = "<blockquote><p>first</p><p>a quote</p></blockquote>";

test("Enter at the end of a quote's last line starts a text block after the quote", () => {
  const { ran, after } = run(state(QUOTE, 16));
  expect(ran).toBe(true);
  expect(after?.doc.toString()).toBe('doc(blockquote(paragraph("first"), paragraph("a quote")), paragraph)');
  expect(after?.selection.$from.parent.type.name).toBe("paragraph");
  expect(after?.selection.$from.depth).toBe(1);
});

test("Enter inside the last line takes the text after the cursor out, and a selection with it", () => {
  expect(run(state(QUOTE, 11)).after?.doc.toString()).toBe('doc(blockquote(paragraph("first"), paragraph("a ")), paragraph("quote"))');
  expect(run(state(QUOTE, 10, 12)).after?.doc.toString()).toBe('doc(blockquote(paragraph("first"), paragraph("a")), paragraph("uote"))');
});

test("Enter is left its own at a line's start, on an empty line, in an earlier line and outside quotes", () => {
  expect(run(state(QUOTE, 9)).ran).toBe(false);
  expect(run(state("<blockquote><p>first</p><p></p></blockquote>", 9)).ran).toBe(false);
  expect(run(state(QUOTE, 4)).ran).toBe(false);
  expect(run(state("<p>text</p>", 3)).ran).toBe(false);
});
