import { basicSetup } from "@editor-components/basic";
import { createState, union } from "@editor-components/core";
import { type EditorState, TextSelection } from "prosemirror-state";
import { setup } from "@editor-components/test-utils";
import { expect, test } from "vitest";
import { baseKeymap } from "../src/base-keymap";
import { blockquote, leaveQuote } from "../src/blockquote";
import { doc } from "../src/doc";
import { paragraph } from "../src/paragraph";

const extension = basicSetup();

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

test("Enter at a quote's end starts a block after it", () => {
  const { ran, after } = run(state(QUOTE, 16));
  expect(ran).toBe(true);
  expect(after?.doc.toString()).toBe('doc(blockquote(paragraph("first"), paragraph("a quote")), paragraph)');
  expect(after?.selection.$from.parent.type.name).toBe("paragraph");
  expect(after?.selection.$from.depth).toBe(1);
});

test("Enter in the last line moves the rest out", () => {
  // Enter inside the last line takes the text after the cursor out, and a selection with it
  expect(run(state(QUOTE, 11)).after?.doc.toString()).toBe('doc(blockquote(paragraph("first"), paragraph("a ")), paragraph("quote"))');
  expect(run(state(QUOTE, 10, 12)).after?.doc.toString()).toBe('doc(blockquote(paragraph("first"), paragraph("a")), paragraph("uote"))');
});

test("Enter stays default at line starts and empty lines", () => {
  // Enter is left its own at a line's start, on an empty line, in an earlier line and outside quotes
  expect(run(state(QUOTE, 9)).ran).toBe(false);
  expect(run(state("<blockquote><p>first</p><p></p></blockquote>", 9)).ran).toBe(false);
  expect(run(state(QUOTE, 4)).ran).toBe(false);
  expect(run(state("<p>text</p>", 3)).ran).toBe(false);
});

test("blockquote.enter continue or leave", () => {
  // blockquote.enter "continue" goes on quoting line by line, and an empty line leaves; "leave" ends the quote at once
  const quote = (enter: "continue" | "leave") => {
    const { type, press, view } = setup(union(doc(), paragraph(), blockquote({ trigger: ">", enter }), baseKeymap()));
    type("> one");
    press("Enter");
    type("two");
    press("Enter");
    press("Enter");
    type("after");
    const content = view.state.doc.toString();
    view.destroy();
    return content;
  };
  expect(quote("continue")).toBe('doc(blockquote(paragraph("one"), paragraph("two")), paragraph("after"))');
  expect(quote("leave")).toBe('doc(blockquote(paragraph("one")), paragraph("two"), paragraph, paragraph("after"))');
});
