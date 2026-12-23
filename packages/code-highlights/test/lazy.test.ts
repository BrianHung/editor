import { stateOf } from "@editor-components/test-utils";
// @vitest-environment jsdom
import { createState, StateEffect, plugin, union, effectsIn } from "@editor-components/core";

import { basicSetup } from "@editor-components/basic";
import * as highlights from "@pierre/highlights";
import { type EditorState, Plugin, type Transaction } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { codeHighlights } from "../src";
import { loadLanguage } from "../src/languages";

// Time is the test's: a load settles, and an idle moment comes, when it says.
beforeEach(() => vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "requestIdleCallback", "cancelIdleCallback"] }));
afterEach(() => vi.useRealTimers());
/** Let pending promises settle and what waits for an idle moment run. */
const settled = () => vi.runAllTimersAsync();

/**
 * A view whose next transaction can be waited for: what a load dispatches when it arrives. A lexer
 * and a highlighter are built by Pierre's own asynchronous work, which no clock of the test's runs.
 * `hold` keeps a transaction from the view when it returns true.
 */
function watched(state: EditorState, editable: boolean, hold?: (tr: Transaction) => boolean) {
  let waiting: (() => void)[] = [];
  const view: EditorView = new EditorView(document.createElement("div"), {
    state,
    editable: () => editable,
    dispatchTransaction(tr) {
      if (!hold?.(tr)) view.updateState(view.state.apply(tr));
      const woken = waiting;
      waiting = [];
      for (const wake of woken) wake();
    },
  });
  return { view, next: () => new Promise<void>((resolve) => waiting.push(resolve)) };
}

test("Pierre loads once on first language, again after failure", async () => {
  // Pierre loads the first time a block has a language, once, and again after a failed load
  let fail = true;
  const load = vi.fn(async () => {
    if (fail) throw new Error("offline");
    return highlights;
  });
  const extension = union(basicSetup(), codeHighlights({ highlighter: load }));
  const state = stateOf(extension, ({ doc, p, pre }) => doc(p("Intro"), pre("plain")));
  const view = new EditorView(document.createElement("div"), { state });
  const spans = () => view.dom.querySelectorAll("span[data-code-token]").length;
  expect(load).not.toHaveBeenCalled();

  view.dispatch(view.state.tr.setNodeAttribute(7, "language", "typescript"));
  await settled();
  expect(load).toHaveBeenCalledTimes(1);
  expect(spans()).toBe(0);

  fail = false;
  view.dispatch(view.state.tr.insertText("const a = 1; ", 8));
  await settled();
  expect(spans()).toBeGreaterThan(3);
  view.dispatch(view.state.tr.insertText("let b = 2;", 8));
  expect(load).toHaveBeenCalledTimes(2);
  view.destroy();
});

test("loadLanguage highlights alone; read-only never loads Pierre", async () => {
  // with `loadLanguage`, blocks are highlighted from their language alone; an editable editor then loads Pierre, a read-only one never does
  const content = '<p>Intro</p><pre><code class="language-ts">const a = 1;</code></pre>';
  const open = (editable: boolean) => {
    const load = vi.fn(async () => highlights);
    const extension = union(basicSetup(), codeHighlights({ highlighter: load, loadLanguage }));
    const { view, next } = watched(createState(extension, { content }), editable);
    return { load, view, next, spans: () => view.dom.querySelectorAll("span[data-code-token]").length };
  };

  const reader = open(false);
  await reader.next();
  expect(reader.spans()).toBeGreaterThan(3);
  // Whatever would load it while idle has had its turn.
  await settled();
  expect(reader.load).not.toHaveBeenCalled();
  reader.view.destroy();

  const writer = open(true);
  await writer.next();
  await settled();
  expect(writer.load).toHaveBeenCalledTimes(1);
  // Pierre is here: an edit is highlighted as it is made.
  writer.view.dispatch(writer.view.state.tr.insertText("let b = 2; ", 8));
  expect([...writer.view.dom.querySelectorAll("span[data-code-token]")].some((span) => span.textContent === "let ")).toBe(true);
  writer.view.destroy();
});

/** Pierre with a tokenizer that counts how many are made and freed. */
function counting() {
  const count = { made: 0, disposed: 0 };
  class Counting extends highlights.LiveTokenizer {
    constructor(options: ConstructorParameters<typeof highlights.LiveTokenizer>[0]) {
      super(options);
      count.made++;
    }
    dispose() {
      count.disposed++;
      super.dispose();
    }
  }
  return { count, extension: union(basicSetup(), codeHighlights({ highlighter: { ...highlights, LiveTokenizer: Counting } })) };
}

/** Let a microtask run. */
const tick = () => Promise.resolve();

test("two editors keep their own tokenizers", async () => {
  // two editors made from one extension each keep their own tokenizers: destroying one leaves the other's
  const { count, extension } = counting();
  const content = '<p>Intro</p><pre><code class="language-ts">const a = 1;</code></pre>';
  const open = () => new EditorView(document.createElement("div"), { state: createState(extension, { content }) });
  const a = open();
  const b = open();
  expect([count.made, count.disposed]).toEqual([2, 0]);
  a.destroy();
  await tick();
  expect(count.disposed).toBe(1);
  // The other's tokenizer is still there: an edit is sent to it, not tokenized afresh.
  b.dispatch(b.state.tr.insertText("let b = 2; ", 8));
  expect(count.made).toBe(2);
  expect([...b.dom.querySelectorAll("span[data-code-token]")].some((span) => span.textContent === "let ")).toBe(true);
  b.destroy();
  await tick();
  expect(count.disposed).toBe(2);
});

test("a destroyed view frees only its own state's tokenizers", async () => {
  // the plugin view going frees the tokenizers of the state it drew, never the live state's
  const { count, extension } = counting();
  const content = '<p>Intro</p><pre><code class="language-ts">const a = 1;</code></pre>';
  const view = new EditorView(document.createElement("div"), { state: createState(extension, { content }) });
  const edited = () => {
    view.dispatch(view.state.tr.insertText("x", 8));
    return count.made;
  };
  // The plugins reconfigured, this one's state kept: its tokenizer goes on, sent each edit.
  view.updateState(view.state.reconfigure({ plugins: [...view.state.plugins, new Plugin({})] }));
  await tick();
  expect([edited(), count.disposed]).toEqual([1, 0]);
  // Another state, with its own tokenizers and other plugins: the first one's is freed, the new one's kept.
  view.updateState(createState(union(extension, plugin.of(new Plugin({}))), { content }));
  await tick();
  expect([count.made, count.disposed]).toEqual([2, 1]);
  expect(edited()).toBe(2);
  view.destroy();
  await tick();
  expect(count.disposed).toBe(2);
});

test("two languages painted in one transaction both show", async () => {
  // each of a transaction's effects is read, in order: two languages painted in one transaction both show
  const content = '<pre><code class="language-ts">const a = 1;</code></pre><pre><code class="language-css">a { color: red }</code></pre>';
  const extension = union(basicSetup(), codeHighlights({ highlighter: () => new Promise(() => {}), loadLanguage }));
  const effects: StateEffect<unknown>[] = [];
  // Each language's paint, held back, to come in one transaction.
  const { view, next } = watched(createState(extension, { content }), false, (tr) => (effects.push(...effectsIn(tr)), true));
  await next();
  await next();
  expect(effects.length).toBe(2);
  view.updateState(view.state.apply(StateEffect.add(view.state.tr, ...effects)));
  const painted = [...view.dom.querySelectorAll("pre")].map((pre) => pre.querySelectorAll("span[data-code-token]").length > 0);
  expect(painted).toEqual([true, true]);
  view.destroy();
});
