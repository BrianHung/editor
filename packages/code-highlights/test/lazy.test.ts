// @vitest-environment jsdom
import { addEffects, createState, type Effect, effectsIn, union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/basic";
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

test("two editors made from one extension each keep their own tokenizers: destroying one leaves the other's", () => {
  let made = 0;
  let disposed = 0;
  class Counting extends highlights.LiveTokenizer {
    constructor(options: ConstructorParameters<typeof highlights.LiveTokenizer>[0]) {
      super(options);
      made++;
    }
    dispose() {
      disposed++;
      super.dispose();
    }
  }
  const extension = union(defineBasicExtension(), defineCodeHighlights({ highlights: { ...highlights, LiveTokenizer: Counting } }));
  const content = '<p>Intro</p><pre><code class="language-ts">const a = 1;</code></pre>';
  const open = () => new EditorView(document.createElement("div"), { state: createState(extension, { content }) });
  const a = open();
  const b = open();
  expect([made, disposed]).toEqual([2, 0]);
  a.destroy();
  expect(disposed).toBe(1);
  // The other's tokenizer is still there: an edit is sent to it, not tokenized afresh.
  b.dispatch(b.state.tr.insertText("let b = 2; ", 8));
  expect(made).toBe(2);
  expect([...b.dom.querySelectorAll("span[data-code-token]")].some((span) => span.textContent === "let ")).toBe(true);
  b.destroy();
  expect(disposed).toBe(2);
});

test("each of a transaction's effects is read, in order: two languages painted in one transaction both show", async () => {
  const content = '<pre><code class="language-ts">const a = 1;</code></pre><pre><code class="language-css">a { color: red }</code></pre>';
  const extension = union(defineBasicExtension(), defineCodeHighlights({ highlights: () => new Promise(() => {}), loadLanguage: pierreLanguage }));
  const effects: Effect<unknown>[] = [];
  const view = new EditorView(document.createElement("div"), {
    state: createState(extension, { content }),
    editable: () => false,
    // Each language's paint, held back, to come in one transaction.
    dispatchTransaction: (tr) => effects.push(...effectsIn(tr)),
  });
  await vi.waitFor(() => expect(effects.length).toBe(2));
  view.updateState(view.state.apply(addEffects(view.state.tr, ...effects)));
  const painted = [...view.dom.querySelectorAll("pre")].map((pre) => pre.querySelectorAll("span[data-code-token]").length > 0);
  expect(painted).toEqual([true, true]);
  view.destroy();
});
