import { addEffects, defineMode, remote, setMode, union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions/basic";
import { setup } from "@editor-components/test-utils";
import { type EditorState, Plugin } from "prosemirror-state";
import { afterEach, expect, test } from "vitest";
import {
  acceptCompletion,
  autocompleteState,
  type Completion,
  type CompletionContext,
  type CompletionSource,
  completionSources,
  defineAutocomplete,
} from "../src";

let current: ReturnType<typeof setup> | undefined;
const editor = (...sources: CompletionSource[]) => (current = setup(union(defineBasicExtension(), defineAutocomplete({ sources }))));
afterEach(() => current?.destroy());

const labels = (state: EditorState) => autocompleteState(state)?.options.map((o) => o.completion.label) ?? [];
const highlighted = (state: EditorState) => {
  const list = autocompleteState(state);
  return list ? (list.options[list.highlighted]?.completion.label ?? list.highlighted) : null;
};
const status = (state: EditorState) => {
  const list = autocompleteState(state);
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

test("a trigger opens grouped options; typing filters by label and keyword; Enter applies; Escape stays closed for the word", () => {
  const { view, type, press } = editor(slash);
  type("/");
  expect(labels(view.state)).toEqual(["Notetaker", "Heading 1", "Heading 2", "Bulleted list"]);
  type("h");
  expect(labels(view.state)).toEqual(["Heading 1", "Heading 2"]);
  type("1");
  expect(labels(view.state)).toEqual(["Heading 1"]);
  press("Enter");
  expect(text(view)).toBe("# ");
  expect(status(view.state)).toBeNull();

  type(" /bul");
  expect(highlighted(view.state)).toBe("Bulleted list");
  press("Escape");
  type("l");
  expect(status(view.state)).toBeNull();
  // Deleting the trigger leaves the word; typing it again opens the list.
  const end = view.state.selection.from;
  view.dispatch(view.state.tr.delete(end - 5, end));
  type("/");
  expect(labels(view.state)).toContain("Heading 1");
  // Not after a word: `a/b` is a path, not a trigger.
  type(" a/");
  expect(status(view.state)).toBeNull();
});

test("edits that leave the cursor in the query keep the list open: an attribute set elsewhere, another peer's text, an input method's rewrite", () => {
  const { view, type, select } = (current = setup(union(defineBasicExtension(), defineAutocomplete({ sources: [slash] })), "<h2>Plan</h2><p></p>"));
  select(view.state.doc.content.size - 1);
  type("/h");
  view.dispatch(view.state.tr.setNodeAttribute(0, "level", 3));
  view.dispatch(addEffects(view.state.tr.insertText("x", 1), remote.of(true)));
  const end = view.state.selection.from;
  view.dispatch(view.state.tr.insertText("he", end - 1, end));
  expect(labels(view.state)).toEqual(["Heading 1", "Heading 2"]);
});

test("acceptCompletion answers without dispatch, and a completion that applies itself needs the view", () => {
  const applied: string[] = [];
  const { view, type } = editor((ctx) => {
    const t = ctx.trigger("/");
    return t && { from: t.from, queryFrom: t.queryFrom, options: [{ label: "Date", apply: (_view, c) => void applied.push(c.label) }] };
  });
  type("/d");
  expect(acceptCompletion()(view.state, undefined, view)).toBe(true);
  expect(acceptCompletion()(view.state, view.dispatch)).toBe(false);
  expect(applied).toEqual([]);
  expect(acceptCompletion()(view.state, view.dispatch, view)).toBe(true);
  expect(applied).toEqual(["Date"]);
  expect(status(view.state)).toBeNull();
});

test("a source added with completionSources.of alone turns autocomplete on, and every source is asked", () => {
  const mention: CompletionSource = (ctx) => {
    const t = ctx.trigger("@");
    return t && { from: t.from, queryFrom: t.queryFrom, options: [{ label: "Ada" }] };
  };
  const { view, type, press } = (current = setup(union(defineBasicExtension(), completionSources.of(mention), completionSources.of(slash))));
  type("/h1");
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

test("an async source: one query in flight, the last options stay up while it answers, and its answer is mapped to the text since", async () => {
  const people = deferred();
  const { view, type, select } = editor(people.source);
  type("@");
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
  select(1);
  people.answer(2, ["late"]);
  await settle();
  expect(status(view.state)).toBeNull();
  expect(people.aborted).toContain("adx");
});

test("a close option ends the list: ↑ from the first lands on it, Enter on it closes, and alone it lasts three characters past a match", () => {
  const { view, type, press } = editor((ctx) => {
    const t = ctx.trigger("/");
    return t && { from: t.from, queryFrom: t.queryFrom, options: BLOCKS, validFor: /^\w*$/, keepEmpty: 3, closeOption: true };
  });
  type("/h");
  press("ArrowUp");
  expect(autocompleteState(view.state)?.highlighted).toBe(2);
  press("ArrowDown");
  expect(highlighted(view.state)).toBe("Heading 1");
  press("Home");
  expect(status(view.state)).toBe("active");
  type("zzz");
  expect(labels(view.state)).toEqual([]);
  expect(autocompleteState(view.state)?.highlighted).toBe(0);
  type("z");
  expect(status(view.state)).toBeNull();
  const end = view.state.selection.from;
  view.dispatch(view.state.tr.delete(end - 1, end));
  expect(status(view.state)).toBeNull();
  type(" /h");
  press("ArrowUp");
  press("Enter");
  expect(status(view.state)).toBeNull();
  expect(text(view)).toBe("/hzzz /h");
});

test("Enter pressed before a slow source's first answer waits for it, then picks, or goes on to the text when no list opens", async () => {
  const people = deferred();
  const { view, type, press } = editor(people.source);
  type("@ad");
  // Nothing shows yet, but Enter is the list's, not the text's.
  expect(status(view.state)).toBeNull();
  expect(press("Enter")).toBe(true);
  expect(text(view)).toBe("@ad");
  // Its first answer is for "@", so it is asked again for "@ad"; Enter still waits.
  people.answer(0, ["Ada", "Alan"]);
  await settle();
  expect(people.asked).toEqual(["", "ad"]);
  expect(text(view)).toBe("@ad");
  people.answer(1, ["Ada"]);
  await settle();
  expect(text(view)).toBe("Ada");
  expect(status(view.state)).toBeNull();

  const others = deferred();
  const more = editor(others.source);
  more.type("@");
  more.press("Enter");
  others.answer(0, []);
  await settle();
  expect(more.view.state.doc.childCount).toBe(2);
});

test("a query in flight survives the editor being reconfigured, and destroying the editor aborts it", async () => {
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
  current!.destroy();
  current = undefined;
  await settle();
  expect(people.aborted).toEqual(["x"]);
});

test("applying a transaction without a view asks no source; the view asks once the state is its own", () => {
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
  expect(asked).toBe(1);
  expect(labels(view.state)).toContain("Heading 1");
});

test.each(["view", "comment"] as const)("in the %s mode the slash menu neither opens nor inserts, and the text is unchanged", (mode) => {
  const { view, type, press } = (current = setup(union(defineBasicExtension(), defineAutocomplete({ sources: [slash] }), defineMode(mode)), "<p></p>"));
  type("/h1");
  expect(autocompleteState(view.state)).toBeNull();
  press("Enter");
  expect(text(view)).toBe("");
  // A list left open when the mode changed: picking from it changes nothing.
  view.updateState(setMode(view.state, "edit"));
  type("/h1");
  expect(labels(view.state)).toEqual(["Heading 1"]);
  view.updateState(setMode(view.state, mode));
  acceptCompletion()(view.state, view.dispatch, view);
  press("Enter");
  expect(text(view)).toBe("/h1");
});
