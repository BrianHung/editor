import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/basic";
import { setup } from "@editor-components/test-utils";
import { expect, test } from "vitest";
import { autocompleteOf, type CompletionSource, defineAutocomplete } from "../src";

const settle = () => new Promise((resolve) => setTimeout(resolve));

// A word completer whose options apply with a function, as emoji's and mentions' do.
const words =
  (fn: boolean): CompletionSource =>
  (ctx) => {
    const word = ctx.matchBefore(/\w+/);
    if (!word) return null;
    const options = [
      fn
        ? {
            label: "hello",
            apply: (view: import("prosemirror-view").EditorView, _c: unknown, from: number, to: number) =>
              view.dispatch(view.state.tr.insertText("hello", from, to)),
          }
        : { label: "hello", apply: "hello" },
    ];
    return { from: word.from, options };
  };

test("picking an option whose apply is a string leaves the list closed", async () => {
  const { view, type, press, destroy } = setup(union(defineBasicExtension(), defineAutocomplete({ sources: [words(false)] })));
  type("he");
  await settle();
  expect(autocompleteOf(view.state)).not.toBeNull();
  press("Enter");
  await settle();
  expect(view.state.doc.textContent).toBe("hello");
  expect(autocompleteOf(view.state)).toBeNull();
  destroy();
});

test("picking an option whose apply is a function leaves the list closed, as a string apply does", async () => {
  const { view, type, press, destroy } = setup(union(defineBasicExtension(), defineAutocomplete({ sources: [words(true)] })));
  type("he");
  await settle();
  expect(autocompleteOf(view.state)).not.toBeNull();
  press("Enter");
  await settle();
  expect(view.state.doc.textContent).toBe("hello");
  // The apply's own insert reads as typing, so every source is asked again and the list reopens.
  expect(autocompleteOf(view.state)).toBeNull();
  destroy();
});
