import { undo, union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/basic";
import { setup } from "@editor-components/test-utils";
import { afterEach, expect, test } from "vitest";
import { defineDoc } from "../src/doc";
import { defineHistory, undoGrouping } from "../src/history";
import { defineLink } from "../src/link";
import { defineParagraph } from "../src/paragraph";
import { defineText } from "../src/text";

let current: ReturnType<typeof setup> | undefined;
afterEach(() => current?.destroy());
const editor = (options?: Parameters<typeof defineHistory>[0]) =>
  (current = setup(union(defineDoc(), defineText(), defineParagraph(), defineHistory(options))));

test("typing undoes as one step, however many words", () => {
  const { type, run, view } = editor();
  type("one two three");
  run(undo);
  expect(view.state.doc.textContent).toBe("");
});

test('group "word": a space that also marks the word (an autolink) still ends it', () => {
  const { type, run, view } = (current = setup(union(defineDoc(), defineText(), defineParagraph(), defineLink(), defineHistory({ group: undoGrouping.word }))));
  type("see https://a.com next");
  run(undo);
  expect(view.state.doc.textContent).toBe("see https://a.com");
});

test('group "word": undo takes back a word at a time, with the space before it', () => {
  const { type, run, view } = editor({ group: undoGrouping.word });
  type("one two  three");
  run(undo);
  expect(view.state.doc.textContent).toBe("one two");
  run(undo);
  expect(view.state.doc.textContent).toBe("one");
  run(undo);
  expect(view.state.doc.textContent).toBe("");
});

test('group "typing": typing undoes together, and each other edit on its own, however quick, as a page undoes', () => {
  const { type, press, run, view, select } = (current = setup(
    defineBasicExtension({ lists: "flat", history: { group: undoGrouping.typing } }),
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

test('group "burst": typing and the formatting between, anywhere in it, undo as one', () => {
  const { type, press, run, view, select } = (current = setup(defineBasicExtension({ history: { group: undoGrouping.burst } }), "<p></p>"));
  type("one **two** three");
  select(1, 4);
  press("Mod-b");
  expect(view.state.doc.toString()).toBe('doc(paragraph(strong("one"), " ", strong("two"), " three"))');
  run(undo);
  expect(view.state.doc.textContent).toBe("");
});

test.each([
  ["nested", "- Details"],
  ["flat", "- Details"],
  ["flat", "> Details"],
  ["nested", "> Details"],
] as const)(
  "a Markdown shortcut is an undo step of its own (%s lists, %s): undo takes back what was typed after it, then the shortcut, as Notion's",
  (lists, typed) => {
    const { type, run, view } = (current = setup(union(defineBasicExtension({ lists }), defineHistory())));
    type(typed);
    const shortcut = view.state.doc.toString().replace('("Details")', "");
    expect(view.state.doc.textContent).toBe("Details");
    run(undo);
    expect(view.state.doc.toString()).toBe(shortcut);
    run(undo);
    expect(view.state.doc.firstChild?.type.name).toBe("paragraph");
  },
);
