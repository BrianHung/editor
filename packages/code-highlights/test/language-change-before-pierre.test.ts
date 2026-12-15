// @vitest-environment jsdom
import { createState, union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/basic";
import { EditorView } from "prosemirror-view";
import { expect, test } from "vitest";
import { defineCodeHighlights } from "../src";
import { loadLanguage } from "../src/languages";

/** Until the view's next transaction: what a lexer arriving dispatches. */
function viewOf(content: string) {
  let wake: (() => void) | null = null;
  // Pierre is slow, or offline: it hasn't come.
  const extension = union(defineBasicExtension(), defineCodeHighlights({ highlights: () => new Promise(() => {}), loadLanguage }));
  const view: EditorView = new EditorView(document.createElement("div"), {
    state: createState(extension, { content }),
    dispatchTransaction(tr) {
      view.updateState(view.state.apply(tr));
      wake?.();
    },
  });
  return { view, next: () => new Promise<void>((resolve) => (wake = resolve)) };
}

test("before Pierre loads, a painted block whose language changes keeps no colours of its old language", async () => {
  const { view, next } = viewOf('<pre><code class="language-ts">const a = "x";</code></pre><pre><code class="language-python">def f(): pass</code></pre>');
  await next();
  await next();
  const tokens = (block: number) => view.dom.children[block]!.querySelectorAll("span[data-code-token]").length;
  expect(tokens(0)).toBeGreaterThan(2);
  // Made plain text: no lexer to paint it with, so it should be plain.
  view.dispatch(view.state.tr.setNodeAttribute(0, "language", ""));
  // Observed: the TypeScript colours stay, mapped, until Pierre comes (never, offline).
  expect(tokens(0)).toBe(0);
  view.destroy();
});
