import { defineBasicExtension } from "@editor-components/basic";
import { createState, union } from "@editor-components/core";
import { markdownOf } from "@editor-components/markdown";
import { defineExtensionsMarkdown } from "@editor-components/extensions/markdown";
import { collabPeers, setup } from "@editor-components/test-utils";
import { closeHistory } from "prosemirror-history";
import { TextSelection, type Transaction } from "prosemirror-state";
import { expect, test } from "vitest";
import { codeBlockToParagraph, setCodeCaption } from "../src";
import { defineCodeBlockMarkdown } from "../src/markdown";

const extension = defineBasicExtension();

/** A page with code "a\nb", captioned `caption`, the cursor at the code's start. */
function captioned(caption: string) {
  const t = setup(extension, "<p>x</p><pre><code>a\nb</code></pre>");
  t.run(setCodeCaption(caption, 3));
  t.view.dispatch(closeHistory(t.view.state.tr));
  t.select(5);
  return t;
}

test("Backspace at the start of captioned code makes it a paragraph, its caption the next; undo puts the figure back", () => {
  const t = captioned("cap");
  const before = t.view.state.doc;
  expect(t.doc()).toBe('doc(paragraph("x"), code_figure(code_block("a\\nb"), code_caption("cap")))');
  expect(t.press("Backspace")).toBe(true);
  expect(t.doc()).toBe('doc(paragraph("x"), paragraph("a", hard_break, "b"), paragraph("cap"))');
  expect(t.view.state.selection.from).toBe(4);
  t.press("Mod-z");
  expect(t.view.state.doc.toString()).toBe(before.toString());
  t.destroy();
});

test("an empty caption goes with the figure", () => {
  const t = captioned("");
  t.press("Backspace");
  expect(t.doc()).toBe('doc(paragraph("x"), paragraph("a", hard_break, "b"))');
  t.destroy();
});

test("what it makes reads back from Markdown", () => {
  const t = captioned("cap");
  t.press("Backspace");
  const markdown = markdownOf(createState(union(extension, defineExtensionsMarkdown(), defineCodeBlockMarkdown())));
  expect(markdown.parse(markdown.serialize(t.view.state.doc)).toString()).toBe(t.doc());
  t.destroy();
});

test("with two peers, text typed in the code meanwhile stays", () => {
  const {
    peers: [a, b],
    sync,
  } = collabPeers("<p>x</p><pre><code>a\nb</code></pre>", { a: extension, b: extension });
  const run = (command: typeof codeBlockToParagraph) => (state: Parameters<typeof codeBlockToParagraph>[0]) => {
    let made: Transaction | undefined;
    command(state, (tr) => void (made = tr));
    if (!made) throw new Error("The command didn't run");
    return made;
  };
  a!.edit(run(setCodeCaption("cap", 3)));
  sync();
  a!.edit((state) => state.tr.setSelection(TextSelection.create(state.doc, 5)));
  a!.edit(run(codeBlockToParagraph));
  b!.edit((state) => state.tr.insertText("!", 6));
  sync();
  expect(a!.state.doc.toString()).toBe(b!.state.doc.toString());
  expect(a!.state.doc.toString()).toBe('doc(paragraph("x"), paragraph("a!", hard_break, "b"), paragraph("cap"))');
});
