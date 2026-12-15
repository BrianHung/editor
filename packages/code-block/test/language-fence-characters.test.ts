import { defineBasicExtension } from "@editor-components/basic";
import { createState, union } from "@editor-components/core";
import { defineExtensionsMarkdown } from "@editor-components/extensions/markdown";
import { markdownOf } from "@editor-components/markdown";
import type { EditorState } from "prosemirror-state";
import { expect, test } from "vitest";
import { setCodeLanguage } from "../src";
import { defineCodeBlockMarkdown } from "../src/markdown";

// Spaces become hyphens; so must every other character a fence's info string can't hold, as the
// fence writes the language bare. A backtick ends a backtick fence's info string, so the block
// reads back as a paragraph and an empty code block: the code is lost to its block. A `{` starts the
// attribute list, so the language reads back cut there.
const roundTrip = (language: string) => {
  const state = createState(union(defineBasicExtension(), defineExtensionsMarkdown(), defineCodeBlockMarkdown()), {
    content: "<pre><code>x</code></pre>",
  });
  let next: EditorState = state;
  setCodeLanguage(language, 0)(state, (tr) => (next = state.apply(tr)));
  const markdown = markdownOf(next);
  return { before: next.doc, after: markdown.parse(markdown.serialize(next.doc)) };
};

test("a language with a backtick keeps its code in a code block through Markdown", () => {
  const { before, after } = roundTrip("a`b");
  expect(after.toString()).toBe(before.toString());
});

test("a language with a brace survives Markdown", () => {
  const { before, after } = roundTrip("c{x}");
  expect(after.firstChild!.attrs.language).toBe(before.firstChild!.attrs.language);
});
