import { defineBasicExtension } from "@editor-components/basic";
import { createState, union } from "@editor-components/core";
import { defineExtensionsMarkdown } from "@editor-components/extensions/markdown";
import { markdownOf } from "@editor-components/markdown";
import type { EditorState } from "prosemirror-state";
import { expect, test } from "vitest";
import { setCodeLanguage } from "../src";
import { defineCodeBlockMarkdown } from "../src/markdown";

// `normalizeCodeLanguage` keeps inner spaces, and the fence writes the language bare, so a language
// with a space ("Objective C", from an agent or a page's `data-language`) reads back as its first word.
test("a language with a space survives a Markdown round trip", () => {
  const state = createState(union(defineBasicExtension(), defineExtensionsMarkdown(), defineCodeBlockMarkdown()), {
    content: "<pre><code>x</code></pre>",
  });
  let next: EditorState = state;
  setCodeLanguage("Objective C", 0)(state, (tr) => (next = state.apply(tr)));
  const markdown = markdownOf(next);
  const back = markdown.parse(markdown.serialize(next.doc));
  expect(back.firstChild!.attrs.language).toBe(next.doc.firstChild!.attrs.language);
});
