import { defineBasicExtension } from "@editor-components/basic";
import { defineMode, union } from "@editor-components/core";
import { setup } from "@editor-components/test-utils";
import { afterEach, expect, test } from "vitest";
import { defineSuggestions } from "../src";

let current: ReturnType<typeof setup> | undefined;
afterEach(() => current?.destroy());

/** Paste `html` as the browser hands it over. */
function paste(view: ReturnType<typeof setup>["view"], html: string) {
  const event = new Event("paste", { bubbles: true, cancelable: true });
  const clipboardData = { getData: (type: string) => (type === "text/html" ? html : ""), types: ["text/html"], files: [], items: [] };
  Object.defineProperty(event, "clipboardData", { value: clipboardData });
  view.dom.dispatchEvent(event);
}

// docs/api-conventions.md, Remote edits, rule 3: "One that returns false during IME composition
// breaks typing in Chinese, Japanese and Korean." The suggest mode's dispatch filter swaps a
// composing transaction for a selection-only one when it lands in a struck block: the composed
// text is in the DOM and never in the state.
test("the suggest mode never refuses a transaction ProseMirror dispatches during composition", () => {
  current = setup(
    union(defineBasicExtension(), defineSuggestions({ generateId: () => "s" }), defineMode({ mode: "suggest" })),
    "<p>hello world</p><p>next</p>",
  );
  const { view, select } = current;
  select(6);
  paste(view, "<p>one</p><p>two</p>");
  expect(view.state.doc.firstChild?.marks.map((m) => m.type.name)).toEqual(["deletion"]);
  const before = view.state.doc;
  select(3);
  // What ProseMirror dispatches for text an IME composed: marked with the composition's id.
  view.dispatch(view.state.tr.insertText("你", 3).setMeta("composition", 1));
  expect(view.state.doc.eq(before)).toBe(false);
});

test("what an IME composed is recorded as a suggestion once the composition ends", async () => {
  current = setup(union(defineBasicExtension(), defineSuggestions({ generateId: () => "s" }), defineMode({ mode: "suggest" })), "<p>hello</p>");
  const { view } = current;
  view.dispatch(view.state.tr.insertText("你", 6).setMeta("composition", 1));
  expect(view.state.doc.textContent).toBe("hello你");
  await Promise.resolve();
  const composed = view.state.doc.firstChild!.lastChild!;
  expect({ text: composed.text, marks: composed.marks.map((m) => m.type.name) }).toEqual({ text: "你", marks: ["insertion"] });
});
