import { redo, undo, union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { flatListSetup } from "@editor-components/test-utils/flat-list-setup";
import { setup, tagged } from "@editor-components/test-utils";
import { afterEach, expect, test } from "vitest";
import { baseKeymap } from "../src/base-keymap";
import { bold } from "../src/bold";
import { doc } from "../src/doc";
import { flatList } from "../src/flat-list";
import { history } from "../src/history";
import { link } from "../src/link";
import { paragraph } from "../src/paragraph";

let current: ReturnType<typeof setup> | undefined;
afterEach(() => current?.destroy());
const burst = tagged(union(doc(), paragraph(), bold()));
const editor = (options?: Parameters<typeof history>[0]) => (current = setup(union(doc(), paragraph(), history(options))));

test("typing undoes as one step, however many words", () => {
  const { type, run, view } = editor();
  type("one two three");
  run(undo);
  expect(view.state.doc.textContent).toBe("");
});

test('group "word": an autolinking space still ends a word', () => {
  const { type, run, view } = (current = setup(union(doc(), paragraph(), link(), history({ group: history.grouping.word }))));
  type("see https://a.com next");
  run(undo);
  expect(view.state.doc.textContent).toBe("see https://a.com");
});

test('group "word": undo takes back a word at a time', () => {
  const { type, run, view } = editor({ group: history.grouping.word });
  type("one two  three");
  run(undo);
  expect(view.state.doc.textContent).toBe("one two");
  run(undo);
  expect(view.state.doc.textContent).toBe("one");
  run(undo);
  expect(view.state.doc.textContent).toBe("");
});

test('group "typing": typing groups, other edits stand alone', () => {
  // group "typing": typing undoes together, and each other edit on its own, however quick, as a page undoes
  const { type, press, run, view, select } = (current = setup(
    union(doc(), paragraph(), flatList(), history({ group: history.grouping.typing }), baseKeymap()),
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

test('group "burst": typing and formatting undo as one', () => {
  const { type, press, run, view, select } = (current = setup(
    union(doc(), paragraph(), bold(), history({ group: history.grouping.burst })),
    burst.doc(burst.p()),
  ));
  type("one **two** three");
  select(1, 4);
  press("Mod-b");
  expect(view.state.doc.toString()).toBe('doc(paragraph(strong("one"), " ", strong("two"), " three"))');
  run(undo);
  expect(view.state.doc.textContent).toBe("");
});

test("history.join: far-apart edits undo and redo as one step, until an isolate", () => {
  const { run, view } = editor();
  const edit = (pos: number, text: string, mark = history.join) => view.dispatch(mark(view.state.tr.insertText(text, pos)));
  edit(1, "end", (tr) => tr);
  edit(1, "start ");
  edit(10, " middle");
  edit(1, "next ", history.isolate);
  expect(view.state.doc.textContent).toBe("next start end middle");
  expect(history.undoDepth(view.state)).toBe(2);
  run(undo);
  expect(view.state.doc.textContent).toBe("start end middle");
  run(undo);
  expect([view.state.doc.textContent, history.undoDepth(view.state), history.redoDepth(view.state)]).toEqual(["", 0, 2]);
  run(redo);
  expect(view.state.doc.textContent).toBe("start end middle");
  // After an undo there is no step to join: the joined edit starts one.
  run(undo);
  edit(1, "again");
  run(undo);
  expect(view.state.doc.textContent).toBe("");
});

test.each([
  ["nested", "- Details"],
  ["flat", "- Details"],
  ["flat", "> Details"],
  ["nested", "> Details"],
] as const)("a Markdown shortcut is its own undo step (%s, %s)", (lists, typed) => {
  // a Markdown shortcut is an undo step of its own (%s lists, %s): undo takes back what was typed after it, then the shortcut, as Notion's
  const { type, run, view } = (current = setup(union(lists === "flat" ? flatListSetup() : basicSetup(), history())));
  type(typed);
  const shortcut = view.state.doc.toString().replace('("Details")', "");
  expect(view.state.doc.textContent).toBe("Details");
  run(undo);
  expect(view.state.doc.toString()).toBe(shortcut);
  run(undo);
  expect(view.state.doc.firstChild?.type.name).toBe("paragraph");
});
