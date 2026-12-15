import { undo, union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/basic";
import { setup } from "@editor-components/test-utils";
import { afterEach, expect, test } from "vitest";
import { defineDoc } from "../src/doc";
import { defineHistory } from "../src/history";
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

test("with groupWords, a space that also marks the word (an autolink) still ends it", () => {
  const { type, run, view } = (current = setup(union(defineDoc(), defineText(), defineParagraph(), defineLink(), defineHistory({ groupWords: true }))));
  type("see https://a.com next");
  run(undo);
  expect(view.state.doc.textContent).toBe("see https://a.com");
});

test("with groupWords, undo takes back a word at a time, with the space before it", () => {
  const { type, run, view } = editor({ groupWords: true });
  type("one two  three");
  run(undo);
  expect(view.state.doc.textContent).toBe("one two");
  run(undo);
  expect(view.state.doc.textContent).toBe("one");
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
