// @vitest-environment jsdom
import { createState, union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions/basic";
import * as highlights from "@pierre/highlights";
import { EditorView } from "prosemirror-view";
import { expect, test, vi } from "vitest";
import { defineCodeHighlights } from "../src";
import { pierreLanguage } from "../src/languages";

test("Pierre loads the first time a block has a language, once, and again after a failed load", async () => {
  let fail = true;
  const load = vi.fn(async () => {
    if (fail) throw new Error("offline");
    return highlights;
  });
  const extension = union(defineBasicExtension(), defineCodeHighlights({ highlights: load }));
  const state = createState(extension, { content: "<p>Intro</p><pre><code>plain</code></pre>" });
  const view = new EditorView(document.createElement("div"), { state });
  const spans = () => view.dom.querySelectorAll("span[data-code-token]").length;
  expect(load).not.toHaveBeenCalled();

  view.dispatch(view.state.tr.setNodeAttribute(7, "language", "typescript"));
  await vi.waitFor(() => expect(load).toHaveBeenCalledTimes(1));
  expect(spans()).toBe(0);

  fail = false;
  view.dispatch(view.state.tr.insertText("const a = 1; ", 8));
  await vi.waitFor(() => expect(spans()).toBeGreaterThan(3));
  view.dispatch(view.state.tr.insertText("let b = 2;", 8));
  expect(load).toHaveBeenCalledTimes(2);
  view.destroy();
});

test("with `loadLanguage`, blocks are highlighted from their language alone; an editable editor then loads Pierre, a read-only one never does", async () => {
  const content = '<p>Intro</p><pre><code class="language-ts">const a = 1;</code></pre>';
  const open = (editable: boolean) => {
    const load = vi.fn(async () => highlights);
    const extension = union(defineBasicExtension(), defineCodeHighlights({ highlights: load, loadLanguage: pierreLanguage }));
    const view = new EditorView(document.createElement("div"), { state: createState(extension, { content }), editable: () => editable });
    return { load, view, spans: () => view.dom.querySelectorAll("span[data-code-token]").length };
  };

  const reader = open(false);
  await vi.waitFor(() => expect(reader.spans()).toBeGreaterThan(3));
  // Whatever would load it while idle has had its turn.
  vi.useFakeTimers({ toFake: ["setTimeout", "requestIdleCallback"] });
  vi.runAllTimers();
  vi.useRealTimers();
  expect(reader.load).not.toHaveBeenCalled();
  reader.view.destroy();

  const writer = open(true);
  await vi.waitFor(() => expect(writer.load).toHaveBeenCalledTimes(1));
  writer.view.dispatch(writer.view.state.tr.insertText("let b = 2; ", 8));
  await vi.waitFor(() => expect([...writer.view.dom.querySelectorAll("span[data-code-token]")].some((span) => span.textContent === "let ")).toBe(true));
  writer.view.destroy();
});
