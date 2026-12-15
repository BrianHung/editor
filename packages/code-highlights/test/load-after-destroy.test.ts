// @vitest-environment jsdom
import { createState, union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/basic";
import * as highlights from "@pierre/highlights";
import type { Transaction } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { expect, test } from "vitest";
import { defineCodeHighlights } from "../src";

// A plugin view whose plugin the editor no longer has (the plugins reconfigured, the view kept)
// still dispatches into the editor when its Pierre load lands: only `view.isDestroyed` is checked.
test("a load that lands after the plugin view is destroyed dispatches nothing", async () => {
  let resolve!: (h: typeof highlights) => void;
  const pending = new Promise<typeof highlights>((r) => (resolve = r));
  const extension = union(defineBasicExtension(), defineCodeHighlights({ highlights: () => pending }));
  const state = createState(extension, { content: '<pre data-language="typescript"><code>const a = 1;</code></pre>' });
  const dispatched: Transaction[] = [];
  const view: EditorView = new EditorView(document.createElement("div"), {
    state,
    dispatchTransaction(tr) {
      dispatched.push(tr);
      view.updateState(view.state.apply(tr));
    },
  });
  const highlighter = state.plugins.find((p) => (p as unknown as { key: string }).key.startsWith("code-highlights"))!;
  expect(highlighter).toBeDefined();
  view.updateState(view.state.reconfigure({ plugins: view.state.plugins.filter((p) => p !== highlighter) }));
  expect(view.state.plugins).not.toContain(highlighter);
  resolve(highlights);
  await pending;
  await new Promise((r) => setTimeout(r, 0));
  expect(dispatched).toEqual([]);
  view.destroy();
});
