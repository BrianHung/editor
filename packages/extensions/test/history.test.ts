import { createState, redo, undo, union, StateEffect } from "@editor-components/core";
import type { Transaction } from "prosemirror-state";
import { pageSetup } from "./setup";
import { setup, tagged } from "@editor-components/test-utils";
import { afterEach, expect, test, describe } from "vitest";
import { baseKeymap } from "../src/base-keymap";
import { doc } from "../src/doc";
import { flatList } from "../src/flat-list";
import { history } from "../src/history";
import { link } from "../src/link";
import { paragraph } from "../src/paragraph";
import { remoteEffect } from "@editor-components/core/binding";

let current: ReturnType<typeof setup> | undefined;
afterEach(() => current?.destroy());
const editor = (options?: Parameters<typeof history>[0]) => (current = setup(union(doc(), paragraph(), history(options))));

test("typing undoes as one step, however many words", () => {
  const { type, run, view } = editor();
  type("one two three");
  run(undo);
  expect(view.state.doc.textContent).toBe("");
});

test('split "word": an autolinking space still ends a word', () => {
  const { type, run, view } = (current = setup(union(doc(), paragraph(), link(), history({ split: history.split.word }))));
  type("see https://a.com next");
  run(undo);
  expect(view.state.doc.textContent).toBe("see https://a.com");
});

test('split "word": undo takes back a word at a time', () => {
  const { type, run, view } = editor({ split: history.split.word });
  type("one two  three");
  run(undo);
  expect(view.state.doc.textContent).toBe("one two");
  run(undo);
  expect(view.state.doc.textContent).toBe("one");
  run(undo);
  expect(view.state.doc.textContent).toBe("");
});

test('split "typing": typing groups, other edits stand alone', () => {
  // split "typing": typing undoes together, and each other edit on its own, however quick, as a page undoes
  const { type, press, run, view, select } = (current = setup(
    union(doc(), paragraph(), flatList(), history({ split: history.split.typing }), baseKeymap()),
    "<ul><li><p>a</p><ul><li><p>b</p></li></ul></li></ul>",
  ));
  const outline = () => view.state.doc.toString();
  const start = outline();
  select(6); // the start of "b"
  press("Backspace"); // "b" becomes a line under "a"
  const lifted = outline();
  press("Backspace"); // and joins it
  type("cd");
  run(undo);
  expect(view.state.doc.textContent).toBe("ab");
  run(undo);
  expect(outline()).toBe(lifted);
  run(undo);
  expect(outline()).toBe(start);
});

test("history.isolate starts an event; two configs must agree", () => {
  const { run, view } = editor();
  const edit = (text: string, mark = (tr: Transaction) => tr) => view.dispatch(mark(view.state.tr.insertText(text, 1)));
  edit("one");
  edit("two");
  edit("three", history.isolate);
  expect([history.undoDepth(view.state), view.state.doc.textContent]).toEqual([2, "threetwoone"]);
  run(undo);
  expect(view.state.doc.textContent).toBe("twoone");
  run(redo);
  expect(view.state.doc.textContent).toBe("threetwoone");
  expect(() => createState(union(doc(), paragraph(), history({ depth: 10 }), history({ depth: 20 })))).toThrow(/depth/);
});

test("split holds in state.apply, without a view", () => {
  let state = createState(union(doc(), paragraph(), history({ split: () => true })));
  for (const text of ["a", "b"]) state = state.apply(state.tr.insertText(text, 1));
  expect(history.undoDepth(state)).toBe(2);
});

test.each([
  ["nested", "- Details"],
  ["flat", "- Details"],
  ["flat", "> Details"],
  ["nested", "> Details"],
] as const)("a Markdown shortcut is its own undo step (%s, %s)", (lists, typed) => {
  // a Markdown shortcut is an undo step of its own (%s lists, %s): undo takes back what was typed after it, then the shortcut, as Notion's
  const { type, run, view } = (current = setup(union(lists === "flat" ? pageSetup({ lists: "flat" }) : pageSetup(), history())));
  type(typed);
  const shortcut = view.state.doc.toString().replace('("Details")', "");
  expect(view.state.doc.textContent).toBe("Details");
  run(undo);
  expect(view.state.doc.toString()).toBe(shortcut);
  run(undo);
  expect(view.state.doc.firstChild?.type.name).toBe("paragraph");
});

describe("another peer's typing", () => {
  test("another peer's space doesn't split my undo step", () => {
    const extension = union(doc(), paragraph(), history({ split: history.split.word }));
    const b = tagged(extension);
    const ed = setup(extension, b.doc(b.p("x"), b.p("<a>")));
    ed.type("ab");
    // Another peer types a space after their word, in the first paragraph.
    ed.view.dispatch(StateEffect.add(ed.view.state.tr.insertText(" ", 2), remoteEffect.of(true)).setMeta("addToHistory", false));
    ed.type("c");
    expect(ed.view.state.doc.child(1).textContent).toBe("abc");
    undo(ed.view.state, ed.view.dispatch);
    expect(ed.view.state.doc.child(1).textContent).toBe("");
    ed.destroy();
  });
});
