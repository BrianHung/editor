import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions";
import { Plugin } from "prosemirror-state";
import { afterEach, expect, test } from "vitest";
import {
  type Completion,
  type CompletionContext,
  type CompletionSource,
  completionSources,
  completionStatus,
  currentCompletions,
  defineAutocomplete,
  openCompletion,
  selectedCompletion,
} from "../src";
import { setup } from "@editor-components/test-utils";

let current: ReturnType<typeof setup> | undefined;
const editor = (...sources: CompletionSource[]) => (current = setup(union(defineBasicExtension(), defineAutocomplete({ sources }))));
afterEach(() => current?.destroy());

const labels = (state: Parameters<typeof currentCompletions>[0]) => currentCompletions(state).map((o) => o.completion.label);
const text = (view: ReturnType<typeof setup>["view"]) => view.state.doc.textContent;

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
  expect(completionStatus(view.state)).toBeNull();

  type(" /bul");
  expect(selectedCompletion(view.state)?.label).toBe("Bulleted list");
  press("Escape");
  type("l");
  expect(completionStatus(view.state)).toBeNull();
  // Not after a word: `a/b` is a path, not a trigger.
  type(" a/");
  expect(completionStatus(view.state)).toBeNull();
});

test("an edit that only sets an attribute elsewhere, like a block id written after typing, keeps the list open", () => {
  const { view, type, select } = (current = setup(union(defineBasicExtension(), defineAutocomplete({ sources: [slash] })), "<h2>Plan</h2><p></p>"));
  select(view.state.doc.content.size - 1);
  type("/h");
  view.dispatch(view.state.tr.setNodeAttribute(0, "level", 3));
  expect(labels(view.state)).toEqual(["Heading 1", "Heading 2"]);
});

test("a collaborator's edit in another block keeps the list open", () => {
  const { view, type, select } = (current = setup(union(defineBasicExtension(), defineAutocomplete({ sources: [slash] })), "<p>Other</p><p></p>"));
  select(view.state.doc.content.size - 1);
  type("/h");
  view.dispatch(view.state.tr.insertText("x", 1).setMeta("addToHistory", false));
  expect(labels(view.state)).toEqual(["Heading 1", "Heading 2"]);
});

test("an input method replacing the query's last character keeps the list open", () => {
  const { view, type } = editor(slash);
  type("/h");
  const end = view.state.selection.from;
  view.dispatch(view.state.tr.insertText("he", end - 1, end));
  expect(labels(view.state)).toEqual(["Heading 1", "Heading 2"]);
});

test("after Escape, deleting the trigger and typing it again opens the list", () => {
  const { view, type, press } = editor(slash);
  type("/");
  press("Escape");
  const end = view.state.selection.from;
  view.dispatch(view.state.tr.delete(end - 1, end));
  type("/");
  expect(labels(view.state)).toContain("Heading 1");
});

test("a source added with completionSources.of alone turns autocomplete on", () => {
  const { view, type, press } = (current = setup(union(defineBasicExtension(), completionSources.of(slash))));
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
  await Promise.resolve();
  await Promise.resolve();
  // Its answer was for "", and the text is now "ad": it shows while the source is asked again.
  expect(labels(view.state)).toEqual(["Ada", "Alan"]);
  expect(completionStatus(view.state)).toBe("pending");
  expect(people.asked).toEqual(["", "ad"]);
  people.answer(1, ["Ada Lovelace"]);
  await Promise.resolve();
  await Promise.resolve();
  expect(completionStatus(view.state)).toBe("active");
  expect(labels(view.state)).toEqual(["Ada Lovelace"]);

  // Moving out of the query aborts what is in flight, and its answer is dropped.
  type("x");
  select(1);
  people.answer(2, ["late"]);
  await Promise.resolve();
  await Promise.resolve();
  expect(completionStatus(view.state)).toBeNull();
  expect(people.aborted).toContain("adx");
});

test("keepEmpty keeps a list nothing matches open, and Enter closes it without touching the text", () => {
  const { view, type, press } = editor((ctx) => {
    const t = ctx.trigger("/");
    return t && { from: t.from, queryFrom: t.queryFrom, options: BLOCKS, validFor: /^\w*$/, keepEmpty: true };
  });
  type("/zz");
  expect(completionStatus(view.state)).toBe("active");
  expect(labels(view.state)).toEqual([]);
  press("Enter");
  expect(completionStatus(view.state)).toBeNull();
  expect(text(view)).toBe("/zz");
});

test("a close option ends the list: ↑ from the first lands on it, Enter on it closes, and alone it lasts three characters past a match", () => {
  const { view, type, press } = editor((ctx) => {
    const t = ctx.trigger("/");
    return t && { from: t.from, queryFrom: t.queryFrom, options: BLOCKS, validFor: /^\w*$/, keepEmpty: 3, closeOption: true };
  });
  type("/h");
  press("ArrowUp");
  expect(openCompletion(view.state)?.selected).toBe(2);
  expect(selectedCompletion(view.state)).toBeNull();
  press("ArrowDown");
  expect(selectedCompletion(view.state)?.label).toBe("Heading 1");
  press("Home");
  expect(completionStatus(view.state)).toBe("active");
  type("zzz");
  expect(labels(view.state)).toEqual([]);
  expect(openCompletion(view.state)?.selected).toBe(0);
  type("z");
  expect(completionStatus(view.state)).toBeNull();
  const end = view.state.selection.from;
  view.dispatch(view.state.tr.delete(end - 1, end));
  expect(completionStatus(view.state)).toBeNull();
  type(" /h");
  press("ArrowUp");
  press("Enter");
  expect(completionStatus(view.state)).toBeNull();
  expect(text(view)).toBe("/hzzz /h");
});

test("every source is asked, even after one answers nothing", () => {
  const mention: CompletionSource = (ctx) => {
    const t = ctx.trigger("@");
    return t && { from: t.from, queryFrom: t.queryFrom, options: [{ label: "Ada" }] };
  };
  const { view, type } = editor(mention, slash);
  type("/h1");
  expect(labels(view.state)).toEqual(["Heading 1"]);
});

const settle = async () => {
  for (let i = 0; i < 4; i++) await Promise.resolve();
};

test("Enter pressed before a slow source's first answer waits for it, then picks", async () => {
  const people = deferred();
  const { view, type, press } = editor(people.source);
  type("@ad");
  // Nothing shows yet, but Enter is the list's, not the text's.
  expect(completionStatus(view.state)).toBeNull();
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
  expect(completionStatus(view.state)).toBeNull();
});

test("a held Enter goes on to the text when no list opens, and typing lets it go", async () => {
  const people = deferred();
  const { view, type, press } = editor(people.source);
  type("@");
  press("Enter");
  people.answer(0, []);
  await settle();
  expect(view.state.doc.childCount).toBe(2);

  type("@");
  press("Enter");
  type("q");
  people.answer(1, ["Q"]);
  await settle();
  // The answer came for "@", now "@q": asked again, and the Enter, typed over, is gone.
  expect(people.asked).toEqual(["", "", "q"]);
  people.answer(2, ["Qx"]);
  await settle();
  expect(labels(view.state)).toEqual(["Qx"]);
  expect(view.state.doc.lastChild!.textContent).toBe("@q");
});

test("a query in flight survives the editor being reconfigured", async () => {
  const people = deferred();
  const { view, type } = editor(people.source);
  type("@");
  view.updateState(view.state.reconfigure({ plugins: [...view.state.plugins, new Plugin({})] }));
  await settle();
  expect(people.aborted).toEqual([]);
  people.answer(0, ["Ada"]);
  await settle();
  expect(labels(view.state)).toEqual(["Ada"]);
});

test("destroying the editor aborts its queries", async () => {
  const people = deferred();
  const { type, destroy } = editor(people.source);
  type("@a");
  destroy();
  current = undefined;
  await settle();
  expect(people.aborted).toEqual([""]);
});
