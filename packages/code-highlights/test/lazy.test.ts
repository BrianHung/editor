// @vitest-environment jsdom
import { createState, union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions";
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
  const spans = () => view.dom.querySelectorAll("span.highlights").length;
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

test("with `language`, a block is highlighted from its language alone, and Pierre loads on the first edit to code", async () => {
  const load = vi.fn(async () => highlights);
  const language = vi.fn(pierreLanguage);
  const extension = union(defineBasicExtension(), defineCodeHighlights({ highlights: load, language }));
  const state = createState(extension, { content: '<p>Intro</p><pre><code class="language-ts">const a = 1;</code></pre>' });
  const view = new EditorView(document.createElement("div"), { state });
  const spans = () => view.dom.querySelectorAll("span.highlights").length;
  await vi.waitFor(() => expect(spans()).toBeGreaterThan(3));
  expect(language).toHaveBeenCalledWith("typescript");

  view.dispatch(view.state.tr.insertText("Hello ", 1));
  expect(load).not.toHaveBeenCalled();

  view.dispatch(view.state.tr.insertText("let b = 2; ", 14));
  await vi.waitFor(() => expect(load).toHaveBeenCalledTimes(1));
  await vi.waitFor(() => expect(view.dom.querySelector("pre")!.textContent).toBe("let b = 2; const a = 1;"));
  await vi.waitFor(() => expect([...view.dom.querySelectorAll("span.highlights")].some((span) => span.textContent === "let ")).toBe(true));
  view.destroy();
});
