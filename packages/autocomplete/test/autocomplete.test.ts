import { Command, Compartment, StateEffect, mode, nodeSpecs, phrases, union } from "@editor-components/core";

import { basicSetup } from "@editor-components/basic";
import { setup, tagged } from "@editor-components/test-utils";
import { type EditorState, Plugin } from "prosemirror-state";
import { afterEach, expect, test, vi } from "vitest";
import {
  autocompletionOf,
  type Completion,
  type CompletionContext,
  CompletionContext as Context,
  type CompletionResult,
  type CompletionSource,
  completionSource,
  autocompletion,
} from "../src";
import { closeCompletionSubmenu, openCompletionSubmenu } from "../src/view";
import { valid } from "../src/state";
import { remoteEffect } from "@editor-components/core/binding";

let current: ReturnType<typeof setup> | undefined;
const editor = (...sources: CompletionSource[]) => (current = setup(union(basicSetup(), autocompletion({ sources }))));
afterEach(() => current?.destroy());

const labels = (state: EditorState) => autocompletionOf(state)?.options.map((o) => o.completion.label) ?? [];
const highlighted = (state: EditorState) => {
  const list = autocompletionOf(state);
  return list ? (list.options[list.highlighted]?.completion.label ?? list.highlighted) : null;
};
const status = (state: EditorState) => {
  const list = autocompletionOf(state);
  return list ? (list.pending ? "pending" : "active") : null;
};
const text = (view: ReturnType<typeof setup>["view"]) => view.state.doc.textContent;
/** Let every answer in flight arrive. */
const settle = () => new Promise((resolve) => setTimeout(resolve));

const basic = { name: "Basic blocks", rank: 1 };
const BLOCKS: Completion[] = [
  { label: "Heading 1", keywords: ["h1"], section: basic, apply: "# " },
  { label: "Heading 2", keywords: ["h2"], section: basic },
  { label: "Bulleted list", section: basic },
  { label: "Notetaker", section: { name: "Suggested", rank: 0 } },
];
const slash: CompletionSource = (ctx) => {
  const t = ctx.trigger("/");
  return t && { from: t.from, queryFrom: t.queryFrom, options: BLOCKS, validFor: /^\w*$/, placeholder: "Type to search" };
};

test("a trigger opens options that filter, apply and close", async () => {
  // a trigger opens grouped options; typing filters by label and keyword; Enter applies; Escape stays closed for the word
  const { view, type, press } = editor(slash);
  type("/");
  // Asked once the dispatch is over, not while the view updates.
  expect(status(view.state)).toBeNull();
  await settle();
  expect(labels(view.state)).toEqual(["Notetaker", "Heading 1", "Heading 2", "Bulleted list"]);
  type("h");
  expect(labels(view.state)).toEqual(["Heading 1", "Heading 2"]);
  type("1");
  expect(labels(view.state)).toEqual(["Heading 1"]);
  press("Enter");
  expect(text(view)).toBe("# ");
  expect(status(view.state)).toBeNull();

  type(" /bul");
  await settle();
  expect(highlighted(view.state)).toBe("Bulleted list");
  press("Escape");
  type("l");
  await settle();
  expect(status(view.state)).toBeNull();
  // Deleting the trigger leaves the word; typing it again opens the list.
  const end = view.state.selection.from;
  view.dispatch(view.state.tr.delete(end - 5, end));
  type("/");
  await settle();
  expect(labels(view.state)).toContain("Heading 1");
  // Not after a word: `a/b` is a path, not a trigger.
  type(" a/");
  await settle();
  expect(status(view.state)).toBeNull();
});

test("keywords match at word starts, labels inside words", async () => {
  // a keyword matches from the start of one of its words, so /red finds no list by its alias 'unordered'; a label still matches inside a word
  const { view, type } = editor((ctx) => {
    const t = ctx.trigger("/");
    const options: Completion[] = [
      { label: "Red", keywords: ["color"] },
      { label: "Numbered list", keywords: ["ol", "ordered"] },
      { label: "Bulleted list", keywords: ["ul", "unordered"] },
      { label: "Quote", keywords: ["blockquote", "pull quote"] },
    ];
    return t && { from: t.from, queryFrom: t.queryFrom, options, validFor: /^\w*$/ };
  });
  type("/red");
  await settle();
  expect(labels(view.state)).toEqual(["Red", "Numbered list"]);
  type(" /unord");
  await settle();
  expect(labels(view.state)).toEqual(["Bulleted list"]);
  type(" /pull");
  await settle();
  expect(labels(view.state)).toEqual(["Quote"]);
});

test("edits that keep the cursor in the query keep the list open", async () => {
  // edits that leave the cursor in the query keep the list open: an attribute set elsewhere, another peer's text, an input method's rewrite
  const { view, type, select } = (current = setup(union(basicSetup(), autocompletion({ sources: [slash] })), ({ doc, h2, p }) => doc(h2("Plan"), p())));
  select(view.state.doc.content.size - 1);
  type("/h");
  await settle();
  view.dispatch(view.state.tr.setNodeAttribute(0, "level", 3));
  view.dispatch(StateEffect.add(view.state.tr.insertText("x", 1), remoteEffect.of(true)));
  const end = view.state.selection.from;
  view.dispatch(view.state.tr.insertText("he", end - 1, end));
  await settle();
  expect(labels(view.state)).toEqual(["Heading 1", "Heading 2"]);
});

test("acceptCompletion answers without dispatch", async () => {
  // acceptCompletion answers without dispatch, and a completion that applies itself needs the view
  const applied: string[] = [];
  const { view, type } = editor((ctx) => {
    const t = ctx.trigger("/");
    return t && { from: t.from, queryFrom: t.queryFrom, options: [{ label: "Date", apply: (_view, c) => void applied.push(c.label) }] };
  });
  type("/d");
  await settle();
  expect(autocompletion.accept(view.state, undefined, view)).toBe(true);
  expect(autocompletion.accept(view.state, view.dispatch)).toBe(false);
  expect(applied).toEqual([]);
  expect(autocompletion.accept(view.state, view.dispatch, view)).toBe(true);
  expect(applied).toEqual(["Date"]);
  expect(status(view.state)).toBeNull();
});

test("a source added alone turns autocomplete on", async () => {
  // a source added with completionSources.of alone turns autocomplete on, and every source is asked
  const mention: CompletionSource = (ctx) => {
    const t = ctx.trigger("@");
    return t && { from: t.from, queryFrom: t.queryFrom, options: [{ label: "Ada" }] };
  };
  const { view, type, press } = (current = setup(union(basicSetup(), completionSource.of(mention), completionSource.of(slash))));
  type("/h1");
  await settle();
  expect(labels(view.state)).toEqual(["Heading 1"]);
  press("Enter");
  expect(text(view)).toBe("# ");
});

/** A source that answers when told to, recording what it was asked and what was aborted. */
function deferred() {
  const asked: string[] = [];
  const aborted: string[] = [];
  const answers: ((options: string[]) => void)[] = [];
  const source: CompletionSource = (ctx: CompletionContext) => {
    const t = ctx.trigger("@");
    if (!t) return null;
    asked.push(t.query);
    ctx.addEventListener("abort", () => aborted.push(t.query));
    return new Promise((resolve) => {
      answers.push((options) => resolve({ from: t.from, queryFrom: t.queryFrom, options: options.map((label) => ({ label })), filter: false }));
    });
  };
  return { source, asked, aborted, answer: (i: number, options: string[]) => answers[i]!(options) };
}

test("an async source answers once, mapped to later text", async () => {
  // an async source: one query in flight, the last options stay up while it answers, and its answer is mapped to the text since
  const people = deferred();
  const { view, type, select } = editor(people.source);
  type("@");
  await settle();
  expect(people.asked).toEqual([""]);
  type("a");
  type("d");
  // Still the first query: typing doesn't pile up requests.
  expect(people.asked).toEqual([""]);
  people.answer(0, ["Ada", "Alan"]);
  await settle();
  // Its answer was for "", and the text is now "ad": it shows while the source is asked again.
  expect(labels(view.state)).toEqual(["Ada", "Alan"]);
  expect(status(view.state)).toBe("pending");
  expect(people.asked).toEqual(["", "ad"]);
  people.answer(1, ["Ada Lovelace"]);
  await settle();
  expect(status(view.state)).toBe("active");
  expect(labels(view.state)).toEqual(["Ada Lovelace"]);

  // Moving out of the query aborts what is in flight, and its answer is dropped.
  type("x");
  await settle();
  select(1);
  people.answer(2, ["late"]);
  await settle();
  expect(status(view.state)).toBeNull();
  expect(people.aborted).toContain("adx");
});

test("a close option ends the list and lasts three characters", async () => {
  // a close option ends the list: ↑ from the first lands on it, Enter on it closes, and alone it lasts three characters past a match
  const { view, type, press } = editor((ctx) => {
    const t = ctx.trigger("/");
    return t && { from: t.from, queryFrom: t.queryFrom, options: BLOCKS, validFor: /^\w*$/, keepEmpty: 3, closeOption: true };
  });
  type("/h");
  await settle();
  press("ArrowUp");
  expect(autocompletionOf(view.state)?.highlighted).toBe(2);
  press("ArrowDown");
  expect(highlighted(view.state)).toBe("Heading 1");
  press("Home");
  expect(status(view.state)).toBe("active");
  type("zzz");
  expect(labels(view.state)).toEqual([]);
  expect(autocompletionOf(view.state)?.highlighted).toBe(0);
  type("z");
  expect(status(view.state)).toBeNull();
  const end = view.state.selection.from;
  view.dispatch(view.state.tr.delete(end - 1, end));
  expect(status(view.state)).toBeNull();
  type(" /h");
  await settle();
  press("ArrowUp");
  press("Enter");
  expect(status(view.state)).toBeNull();
  expect(text(view)).toBe("/hzzz /h");
});

test("a list with its own keys gets them from the DOM", async () => {
  // a list that takes its own keys gets ↑ ↓ and Enter from the editor's DOM, untouched by the plugin and the editor; Escape still closes
  const { view, type, run } = editor(slash);
  // A grid listening on the editor, as emoji-components' `keyboardTarget` does, after the editor's own handler.
  const heard: string[] = [];
  view.dom.addEventListener("keydown", (event) => heard.push(event.key));
  const key = (k: string) => {
    const event = new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true });
    view.dom.dispatchEvent(event);
    return event.defaultPrevented;
  };
  run(autocompletion.setList("grid", { ownKeys: true }));
  type("/h");
  await settle();
  expect(highlighted(view.state)).toBe("Heading 1");
  // Every key reaches the grid; the plugin moves nothing and picks nothing, and Enter splits no block.
  expect(["ArrowDown", "PageDown", "ArrowUp", "Enter", "Tab"].map(key)).toEqual([true, true, true, true, true]);
  expect(heard).toEqual(["ArrowDown", "PageDown", "ArrowUp", "Enter", "Tab"]);
  expect(highlighted(view.state)).toBe("Heading 1");
  expect(view.state.doc.toString()).toBe('doc(paragraph("/h"))');
  // The grid names itself and its active option, so the text names neither.
  expect(view.dom.getAttribute("aria-autocomplete")).toBe("list");
  expect(view.dom.hasAttribute("aria-controls")).toBe(false);
  expect(view.dom.hasAttribute("aria-activedescendant")).toBe(false);
  // It picks by index, and Escape is still the plugin's.
  run(autocompletion.acceptAt(1));
  expect(text(view)).toBe("Heading 2");
  type(" /bul");
  await settle();
  expect(key("Escape")).toBe(true);
  expect(status(view.state)).toBeNull();

  // Once it goes, the list's keys are the plugin's again, and the text names a list once more.
  run(autocompletion.setList(null, { ifCurrent: "grid" }));
  run(autocompletion.setList("list"));
  type(" /h");
  await settle();
  key("ArrowDown");
  expect(highlighted(view.state)).toBe("Heading 2");
  expect(view.dom.getAttribute("aria-activedescendant")).toBe("list-1");
  key("Enter");
  expect(text(view)).toBe("Heading 2 /bul Heading 2");
});

test("grid arrows move rows and options; list arrows move caret", async () => {
  // in a grid ↑ ↓ move a row, stopping at its edges, and ← → an option; in a list ← → stay the caret's
  const { view, type, press, run } = editor(slash);
  run(autocompletion.setList("grid", { columns: 2 }));
  type("/");
  await settle();
  // Notetaker, Heading 1 / Heading 2, Bulleted list: two to a row.
  expect(highlighted(view.state)).toBe("Notetaker");
  press("ArrowDown");
  expect(highlighted(view.state)).toBe("Heading 2");
  press("ArrowDown");
  expect(highlighted(view.state)).toBe("Bulleted list");
  press("ArrowLeft");
  expect(highlighted(view.state)).toBe("Heading 2");
  press("ArrowUp");
  press("ArrowUp");
  expect(highlighted(view.state)).toBe("Notetaker");
  press("ArrowRight");
  expect(highlighted(view.state)).toBe("Heading 1");

  run(autocompletion.setList("list"));
  expect(press("ArrowLeft")).toBe(false);
});

test("an open list is announced and pointed at by the text", async () => {
  // while a named list is open the text points into it and stays a textbox, and the editor's live region says the count, then the option the highlight rests on
  const { view, type, press, run } = editor(slash);
  const region = document.querySelector("[data-slot=editor-announcer]");
  // On the page before any list opens, so a screen reader is listening when one does.
  expect(region?.getAttribute("role")).toBe("status");
  type("/h");
  await settle();
  // No list on screen yet: nothing to point at.
  expect(view.dom.hasAttribute("aria-autocomplete")).toBe(false);
  vi.useFakeTimers();
  try {
    run(autocompletion.setList("menu", { label: "Blocks" }));
    expect(view.dom.getAttribute("aria-autocomplete")).toBe("list");
    expect(view.dom.getAttribute("aria-controls")).toBe("menu");
    expect(view.dom.getAttribute("aria-activedescendant")).toBe("menu-0");
    for (const name of ["aria-expanded", "aria-haspopup", "role"]) expect(view.dom.hasAttribute(name)).toBe(false);
    vi.advanceTimersByTime(150);
    expect(region?.textContent).toBe("Blocks, 2 results");
    // Arrowing past an option says only where the highlight rests.
    press("ArrowDown");
    press("ArrowDown");
    press("ArrowDown");
    vi.advanceTimersByTime(150);
    expect(view.dom.getAttribute("aria-activedescendant")).toBe("menu-1");
    expect(region?.textContent).toBe("Heading 2, 2 of 2");
    // Escape closes it quietly; a query that matches nothing says so as the list closes on it, kept open (keepEmpty) or not.
    press("Escape");
    vi.advanceTimersByTime(150);
    expect(region?.textContent).toBe("");
    type(" /h");
    await vi.advanceTimersByTimeAsync(150);
    expect(region?.textContent).toBe("Blocks, 2 results");
    type("zq");
    vi.advanceTimersByTime(150);
    expect(region?.textContent).toBe("Blocks, no results");
    for (const name of ["aria-autocomplete", "aria-controls", "aria-activedescendant"]) expect(view.dom.hasAttribute(name)).toBe(false);
  } finally {
    vi.useRealTimers();
  }
  current?.destroy();
  current = undefined;
  await settle();
  expect(region?.isConnected).toBe(false);
});

test("announcements are said in the editor's phrases", async () => {
  const { type, press, run } = (current = setup(
    union(basicSetup(), autocompletion({ sources: [slash] }), phrases.of({ "$1, $2 results": "$2 in $1", "$1, $2 of $3": "$1 ($2/$3)" })),
  ));
  const said = () => document.querySelector("[data-slot=editor-announcer]")?.textContent;
  type("/h");
  await settle();
  vi.useFakeTimers();
  try {
    run(autocompletion.setList("menu", { label: "Blocks" }));
    vi.advanceTimersByTime(150);
    expect(said()).toBe("2 in Blocks");
    press("ArrowDown");
    vi.advanceTimersByTime(150);
    expect(said()).toBe("Heading 2 (2/2)");
  } finally {
    vi.useRealTimers();
  }
});

test("Enter before any list shows is the text's", async () => {
  // Enter pressed before any list shows is the text's: no key is held, so none is pressed again
  const people = deferred();
  const { view, type, press } = editor(people.source);
  type("@");
  await settle();
  type("ad");
  expect(status(view.state)).toBeNull();
  expect(press("Enter")).toBe(true);
  expect(view.state.doc.childCount).toBe(2);
  people.answer(0, ["Ada", "Alan"]);
  await settle();
  expect(text(view)).toBe("@ad");
  expect(status(view.state)).toBeNull();
});

test("Enter on a list that answers nothing goes to the text", async () => {
  // Enter held on a waiting list that answers with nothing closes it and goes on to the text, as it would have with no source
  const people = deferred();
  const { view, type, press } = editor(people.source);
  type("@");
  await settle();
  people.answer(0, []);
  await settle();
  type("g");
  await settle();
  people.answer(1, []);
  await settle();
  type("r");
  await settle();
  expect(press("Enter")).toBe(true);
  // Held: nothing happens until the answer.
  expect(view.state.doc.childCount).toBe(1);
  people.answer(2, []);
  await settle();
  expect(status(view.state)).toBeNull();
  expect(text(view)).toBe("@gr");
  expect(view.state.doc.childCount).toBe(2);
});

test("Enter on a list whose source answers null goes to the text", async () => {
  // Enter held on a waiting list whose source answers null goes on to the text too; a list kept open empty is dismissed
  let answer: ((result: CompletionResult | null) => void) | undefined;
  const later: CompletionSource = (ctx) => {
    const t = ctx.trigger("@");
    if (!t) return null;
    return new Promise((resolve) => {
      answer = resolve;
    });
  };
  const first = editor(later);
  first.type("@");
  await settle();
  answer!({ from: 1, queryFrom: 2, options: [], keepEmpty: true });
  await settle();
  first.type("x");
  await settle();
  expect(first.press("Enter")).toBe(true);
  answer!(null);
  await settle();
  expect(first.view.state.doc.childCount).toBe(2);
  expect(status(first.view.state)).toBeNull();
  first.destroy();

  const second = editor(later);
  current = second;
  second.type("@");
  await settle();
  answer!({ from: 1, queryFrom: 2, options: [], keepEmpty: true });
  await settle();
  second.type("x");
  await settle();
  expect(second.press("Enter")).toBe(true);
  answer!({ from: 1, queryFrom: 2, options: [], keepEmpty: true });
  await settle();
  // The empty list was there for the key: it goes, and the key with it.
  expect(status(second.view.state)).toBeNull();
  expect(second.view.state.doc.childCount).toBe(1);
});

test("a query in flight survives reconfiguring, aborts on destroy", async () => {
  // a query in flight survives the editor being reconfigured, and destroying the editor aborts it
  const people = deferred();
  const { view, type } = editor(people.source);
  type("@");
  view.updateState(view.state.reconfigure({ plugins: [...view.state.plugins, new Plugin({})] }));
  await settle();
  expect(people.aborted).toEqual([]);
  people.answer(0, ["Ada"]);
  await settle();
  expect(labels(view.state)).toEqual(["Ada"]);
  type("x");
  await settle();
  current!.destroy();
  current = undefined;
  await settle();
  expect(people.aborted).toEqual(["x"]);
});

test("no source is asked until a view owns the state", async () => {
  // applying a transaction without a view asks no source; the view asks once the state is its own
  let asked = 0;
  const counting: CompletionSource = (ctx) => {
    asked++;
    return slash(ctx);
  };
  const { view } = editor(counting);
  // A dry run, as a command asked whether it applies: the state says the source is waiting, and nothing runs.
  const next = view.state.apply(view.state.tr.insertText("/"));
  expect(status(next)).toBeNull();
  expect(asked).toBe(0);
  view.updateState(next);
  // Not while the view updates: once the update is over.
  expect(asked).toBe(0);
  await settle();
  expect(asked).toBe(1);
  expect(labels(view.state)).toContain("Heading 1");
});

test.each(["view", "comment"] as const)("in the %s mode the slash menu does nothing", async (editorMode) => {
  // in the %s mode the slash menu neither opens nor inserts, and the text is unchanged
  const { view, type, press } = (current = setup(union(basicSetup(), autocompletion({ sources: [slash] }), mode({ mode: editorMode })), ({ doc, p }) =>
    doc(p()),
  ));
  type("/h1");
  expect(autocompletionOf(view.state)).toBeNull();
  press("Enter");
  expect(text(view)).toBe("");
  // A list left open when the mode changed: picking from it changes nothing.
  mode.set("edit")(view.state, view.dispatch);
  type("/h1");
  await settle();
  expect(labels(view.state)).toEqual(["Heading 1"]);
  mode.set(editorMode)(view.state, view.dispatch);
  autocompletion.accept(view.state, view.dispatch, view);
  press("Enter");
  expect(text(view)).toBe("/h1");
});

test("submenuKeys open and close an option's submenu", async () => {
  // with submenuKeys, → opens an option's submenu in the list's place and ← or Escape goes back to it; picking from it applies over the query
  const model: Completion = { label: "Model", submenu: [{ label: "Instant" }, { label: "High", apply: "high" }] };
  const source: CompletionSource = (ctx) => {
    const t = ctx.trigger("/");
    return t && { from: t.from, queryFrom: t.queryFrom, options: [{ label: "Dictate" }, model] };
  };
  const { view, type, press } = (current = setup(union(basicSetup(), autocompletion({ sources: [source], submenuKeys: true }))));
  type("/");
  await settle();
  press("ArrowRight");
  expect(autocompletionOf(view.state)?.parent).toBeNull();
  press("ArrowDown");
  press("ArrowRight");
  expect(labels(view.state)).toEqual(["Instant", "High"]);
  expect(autocompletionOf(view.state)?.path).toEqual([1]);
  press("ArrowLeft");
  expect(highlighted(view.state)).toBe("Model");
  press("Enter");
  press("ArrowDown");
  press("Escape");
  expect(labels(view.state)).toEqual(["Dictate", "Model"]);
  press("ArrowRight");
  press("ArrowDown");
  press("Enter");
  expect(text(view)).toBe("high");
  expect(status(view.state)).toBeNull();
});

test("a submenu closes with its list when sources change", async () => {
  // a submenu open when the sources change goes with the list, so Escape isn't taken by a submenu no list shows
  const model: Completion = { label: "Model", submenu: [{ label: "Instant" }] };
  const source: CompletionSource = (ctx) => {
    const t = ctx.trigger("/");
    return t && { from: t.from, queryFrom: t.queryFrom, options: [model] };
  };
  const more = Compartment.define("more");
  const { view, type, press } = (current = setup(union(basicSetup(), autocompletion({ sources: [source], submenuKeys: true }), more.of(union()))));
  type("/");
  await settle();
  press("ArrowRight");
  expect(labels(view.state)).toEqual(["Instant"]);
  view.dispatch(StateEffect.add(view.state.tr, more.reconfigure(completionSource.of(() => null))));
  expect(autocompletionOf(view.state)).toBeNull();
  expect(closeCompletionSubmenu(view.state)).toBe(false);
});

test("sources are matched by identity", async () => {
  // sources are matched by identity: one swapped for another closes the list and its submenu; one kept keeps its answer
  const model: Completion = { label: "Model", submenu: [{ label: "Instant" }] };
  const source: CompletionSource = (ctx) => {
    const t = ctx.trigger("/");
    return t && { from: t.from, queryFrom: t.queryFrom, options: [model] };
  };
  const swapped = Compartment.define("swapped");
  const { view, type, press } = (current = setup(union(basicSetup(), autocompletion({ submenuKeys: true }), swapped.of(completionSource.of(source)))));
  type("/");
  await settle();
  // Configured again with the same source: the list stays.
  view.dispatch(StateEffect.add(view.state.tr, swapped.reconfigure(completionSource.of(source))));
  expect(labels(view.state)).toEqual(["Model"]);
  press("ArrowRight");
  expect(labels(view.state)).toEqual(["Instant"]);
  // Another source in its place, the count the same.
  view.dispatch(StateEffect.add(view.state.tr, swapped.reconfigure(completionSource.of(() => null))));
  expect(autocompletionOf(view.state)).toBeNull();
  expect(closeCompletionSubmenu(view.state)).toBe(false);
});

test("a moved source's answer lands where it now is", async () => {
  const people = deferred();
  const slot = Compartment.define("slot");
  const { view, type } = (current = setup(union(basicSetup(), autocompletion(), slot.of(completionSource.of(people.source)))));
  type("@");
  await settle();
  // Another source added ahead of it, which moves it from first to second.
  view.dispatch(
    StateEffect.add(
      view.state.tr,
      slot.reconfigure(
        union(
          completionSource.of(() => null),
          completionSource.of(people.source),
        ),
      ),
    ),
  );
  people.answer(0, ["Ada"]);
  await settle();
  expect(labels(view.state)).toEqual(["Ada"]);
  expect(status(view.state)).toBe("active");
});

test("a source is asked from the state's own list", async () => {
  // a source is asked from the state's own list, even when the configuration changed before the state took it in
  const people = deferred();
  let other = 0;
  const slot = Compartment.define("slot");
  const { view, type } = (current = setup(union(basicSetup(), autocompletion(), slot.of(completionSource.of(people.source)))));
  type("@");
  // Reconfigured before the view asks for what was typed: only the source that was there is asked.
  view.dispatch(
    StateEffect.add(
      view.state.tr,
      slot.reconfigure(
        union(
          completionSource.of(() => {
            other++;
            return null;
          }),
          completionSource.of(people.source),
        ),
      ),
    ),
  );
  await settle();
  expect(other).toBe(0);
  expect(people.asked).toEqual([""]);
});

test("autocompletion.openWith types the trigger and opens the list", async () => {
  // autocompletion.openWith(trigger) types the trigger, after a space past a word, and opens the list its sources answer
  const people: CompletionSource = (ctx) => {
    const t = ctx.trigger("@");
    return t && { from: t.from, queryFrom: t.queryFrom, options: [{ label: "Ada" }] };
  };
  const { view, type, run, press } = editor(slash, people);
  type("see");
  expect(run(autocompletion.openWith("/"))).toBe(true);
  await settle();
  expect(text(view)).toBe("see /");
  expect(labels(view.state)).toEqual(["Notetaker", "Heading 1", "Heading 2", "Bulleted list"]);
  press("Escape");
  // Another trigger is another source's: which menu opens is the sources' to say, not the button's.
  type(" ");
  run(autocompletion.openWith("@"));
  await settle();
  expect(text(view)).toBe("see / @");
  expect(labels(view.state)).toEqual(["Ada"]);
  // Only where the editor can edit.
  current?.destroy();
  current = undefined;
  const ro = setup(union(basicSetup(), autocompletion({ sources: [slash] }), mode({ mode: "view" })));
  expect(autocompletion.openWith("/")(ro.view.state)).toBe(false);
  ro.destroy();
});

test("the list's keys are named commands, rebindable", async () => {
  // the list's keys are named commands: one can be rebound or taken off, and its key then goes on past the list
  current = setup(union(basicSetup(), autocompletion({ sources: [slash] }), autocompletion.accept.keys(["Mod-Enter"]), autocompletion.next.keys([])));
  const { view, type, press } = current;
  type("/h");
  await settle();
  expect(labels(view.state)).toEqual(["Heading 1", "Heading 2"]);
  // ↓ is off: the list doesn't take it, and the highlight stays.
  expect(press("ArrowDown")).toBe(false);
  expect(highlighted(view.state)).toBe("Heading 1");
  // Enter and Tab no longer pick; Mod-Enter does, the key the list names for a hint.
  expect(Command.keysOf(view.state, autocompletion.accept)).toEqual(["Mod-Enter"]);
  expect(Command.keysOf(view.state, autocompletion.next)).toEqual([]);
  press("Tab");
  expect(text(view)).toBe("/h");
  expect(labels(view.state)).toEqual(["Heading 1", "Heading 2"]);
  expect(autocompletion.accept(view.state)).toBe(true);
});

test("Enter on a waiting empty list waits, then picks", async () => {
  // Enter on an open list that is waiting with nothing to pick waits for the answer, then picks
  const people = deferred();
  const { view, type, press } = editor(people.source);
  type("@");
  await settle();
  people.answer(0, []);
  await settle();
  type("g");
  await settle();
  people.answer(1, []);
  await settle();
  type("r");
  await settle();
  // Open, asked again, nothing yet to pick.
  expect(press("Enter")).toBe(true);
  expect(text(view)).toBe("@gr");
  expect(view.state.doc.childCount).toBe(1);
  people.answer(2, ["Grace"]);
  await settle();
  expect(text(view)).toBe("Grace");
});

test("Enter on a waiting list with an option picks it now", async () => {
  // Enter on a waiting list with an option to pick picks it now, also when the option applies itself with the view
  const people = deferred();
  const applied: string[] = [];
  const now: CompletionSource = (ctx) => {
    const t = ctx.trigger("@");
    return (
      t && {
        from: t.from,
        queryFrom: t.queryFrom,
        options: [{ label: "Grace", apply: (view, _c, from, to) => (applied.push("Grace"), view.dispatch(view.state.tr.insertText("Grace", from, to))) }],
      }
    );
  };
  const { view, type, press } = editor(now, people.source);
  type("@g");
  await settle();
  expect(status(view.state)).toBe("pending");
  expect(press("Enter")).toBe(true);
  expect(applied).toEqual(["Grace"]);
  expect(text(view)).toBe("Grace");
});

test("a transaction's effects apply in order", async () => {
  // a transaction's effects apply in its order: closing then opening opens, two submenus nest
  const inner: Completion = { label: "Inner", submenu: [{ label: "Deepest" }] };
  const source: CompletionSource = (ctx) => {
    const t = ctx.trigger("/");
    return t && { from: t.from, queryFrom: t.queryFrom, options: [{ label: "Outer", submenu: [inner] }] };
  };
  const { view, type, run } = (current = setup(union(basicSetup(), autocompletion({ sources: [source] }))));
  type("/");
  await settle();
  expect(run(Command.sequence(autocompletion.close, autocompletion.open))).toBe(true);
  expect(status(view.state)).toBe("pending");
  await settle();
  expect(run(Command.sequence(openCompletionSubmenu(0), openCompletionSubmenu(0)))).toBe(true);
  expect(labels(view.state)).toEqual(["Deepest"]);
  expect(autocompletionOf(view.state)?.path).toEqual([0, 0]);
  expect(run(Command.sequence(autocompletion.open, autocompletion.close))).toBe(true);
  expect(status(view.state)).toBeNull();
});

test("validFor is anchored at each open end", () => {
  const { view } = editor();
  const state = view.state.apply(view.state.tr.insertText("ab c", 1));
  const result = { from: 1, options: [] };
  expect(valid({ ...result, validFor: /^\w*/ }, state, 5)).toBe(false);
  expect(valid({ ...result, validFor: /\w*$/ }, state, 5)).toBe(false);
  expect(valid({ ...result, validFor: /^\w*$/ }, state, 3)).toBe(true);
  expect(valid({ ...result, validFor: /[\w ]*/ }, state, 5)).toBe(true);
});

test("typing that also marks the text keeps the list going", async () => {
  // typing whose transaction also marks the text (the suggest mode's insertion) keeps a list going
  const { view } = editor(slash);
  const typeMarked = (text: string) => {
    const { from } = view.state.selection;
    view.dispatch(view.state.tr.insertText(text, from).addMark(from, from + text.length, view.state.schema.mark("strong")));
  };
  typeMarked("/");
  await settle();
  expect(labels(view.state)).toContain("Heading 1");
  typeMarked("h1");
  expect(labels(view.state)).toEqual(["Heading 1"]);
});

test("a trigger after a hard break opens the list", async () => {
  const ext = union(basicSetup(), autocompletion({ sources: [slash] }));
  const { doc, p, br } = tagged(ext);
  const { view, type } = (current = setup(ext, doc(p("hi", br(), "<a>"))));
  type("/h");
  await settle();
  expect(labels(view.state)).toEqual(["Heading 1", "Heading 2"]);
  expect(autocompletionOf(view.state)?.from).toBe(4);
});

test("a trigger in an inline node's content opens nothing", async () => {
  // an inline node's content is no text: a trigger in an equation's source opens nothing
  const equation = nodeSpecs.of({ equation: { group: "inline", inline: true, content: "text*", atom: true, toDOM: () => ["span", 0] } });
  const { view, type } = (current = setup(union(basicSetup(), equation, autocompletion({ sources: [slash] }))));
  const { schema } = view.state;
  view.dispatch(view.state.tr.insert(1, schema.node("equation", null, schema.text("x /"))));
  expect(new Context(view.state, 6, false).textBefore()).toBe("￼".repeat(5));
  type("b");
  await settle();
  expect(autocompletionOf(view.state)).toBeNull();
});

test("trigger is null in inline code; an escaped $ is literal", () => {
  // trigger is null in inline code, and matchBefore reads an escaped $ ending a pattern as the character
  const { doc, p, schema } = tagged(basicSetup());
  const { view } = (current = setup(basicSetup(), doc(p("x ", schema.text("a :sm", [schema.mark("code")])))));
  expect(new Context(view.state, 8, false).trigger(":")).toBeNull();
  const other = setup(basicSetup(), doc(p("US$ 5<a>")));
  expect(new Context(other.view.state, other.view.state.selection.from, false).matchBefore(/US\$/)).toBeNull();
  expect(new Context(other.view.state, other.view.state.selection.from, false).matchBefore(/US\$ \d/)?.text).toBe("US$ 5");
  other.destroy();
});

test("matchLabel ranges index the label across case folding", () => {
  const found = autocompletion.matchLabel("İstanbul", "stan");
  const [from, to] = found?.ranges[0] ?? [0, 0];
  expect("İstanbul".slice(from, to)).toBe("stan");
  expect(autocompletion.matchLabel("İstanbul", "ist")?.ranges).toEqual([[0, 3]]);
});

test("a closing list restores the one it was mounted over", async () => {
  // a list that goes brings back the one it was mounted over, so a grid kept mounted keeps its keys
  const { view, type, run } = editor(slash);
  const key = (name: string) => view.someProp("handleKeyDown", (f) => f(view, new KeyboardEvent("keydown", { key: name })));
  run(autocompletion.setList("grid", { ownKeys: true }));
  run(autocompletion.setList("menu"));
  run(autocompletion.setList(null, { ifCurrent: "menu" }));
  type("/");
  await settle();
  // The grid's again: the plugin leaves it the arrows.
  key("ArrowDown");
  expect(autocompletionOf(view.state)?.highlighted).toBe(0);
  // A list under another goes without showing.
  run(autocompletion.setList("menu"));
  expect(run(autocompletion.setList(null, { ifCurrent: "grid" }))).toBe(true);
  expect(run(autocompletion.setList(null, { ifCurrent: "grid" }))).toBe(false);
  run(autocompletion.setList(null, { ifCurrent: "menu" }));
  expect(view.dom.hasAttribute("aria-controls")).toBe(false);
});

test("textBefore reads at most 250 characters back", () => {
  // textBefore reads at most 250 characters back, as CodeMirror's matchBefore; a trigger and a match near the cursor are found as before
  const { doc, p } = tagged(basicSetup());
  const long = "x".repeat(1000);
  const { view } = (current = setup(basicSetup(), doc(p(`${long} @ad<a>`))));
  const at = view.state.selection.from;
  const context = new Context(view.state, at, false);
  expect(context.textBefore()).toHaveLength(250);
  expect(context.textBefore().endsWith(" @ad")).toBe(true);
  expect(context.trigger("@")).toEqual({ from: at - 3, queryFrom: at - 2, to: at, query: "ad" });
  expect(context.matchBefore(/@\w*/)).toEqual({ from: at - 3, to: at, text: "@ad" });
});

test("a spaced query stops at a line break", () => {
  const { doc, p, br } = tagged(basicSetup());
  const { view } = (current = setup(basicSetup(), doc(p("@Ada", br(), "Love<a>"))));
  const context = new Context(view.state, view.state.selection.from, false);
  expect(context.trigger("@", { spaced: true })).toBeNull();
  const same = setup(basicSetup(), doc(p("@Ada Love<a>")));
  expect(new Context(same.view.state, same.view.state.selection.from, false).trigger("@", { spaced: true })?.query).toBe("Ada Love");
  same.destroy();
});

test("a picked option is an undo event of its own", async () => {
  // undo after picking an option and typing on takes back the typing, then the pick, then the query
  const { view, type, press } = editor(slash);
  type("/h1");
  await settle();
  press("Enter");
  type("Plan");
  expect(text(view)).toBe("# Plan");
  press("Mod-z");
  expect(text(view)).toBe("# ");
  press("Mod-z");
  expect(text(view)).toBe("/h1");
});
