// @vitest-environment jsdom
import { createState, union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { EditorView } from "prosemirror-view";
import { expect, test, vi } from "vitest";
import { codeHighlights } from "../src";
import { loadLanguage } from "../src/languages";

function viewOf(content: string) {
  // Pierre is slow, or offline: it hasn't come.
  const extension = union(basicSetup(), codeHighlights({ highlighter: () => new Promise(() => {}), loadLanguage }));
  const view: EditorView = new EditorView(document.createElement("div"), {
    state: createState(extension, { content }),
  });
  return view;
}

test("a language change before Pierre loads drops old colours", async () => {
  // before Pierre loads, a painted block whose language changes keeps no colours of its old language
  const view = viewOf('<pre><code class="language-ts">const a = "x";</code></pre><pre><code class="language-python">def f(): pass</code></pre>');
  const tokens = (block: number) => view.dom.children[block]!.querySelectorAll("span[data-code-token]").length;
  // Painted once its lexer arrives, whenever the other's does.
  await vi.waitFor(() => expect(tokens(0)).toBeGreaterThan(2));
  // Made plain text: no lexer to paint it with, so it is plain.
  view.dispatch(view.state.tr.setNodeAttribute(0, "language", ""));
  expect(tokens(0)).toBe(0);
  view.destroy();
});
