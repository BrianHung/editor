import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/basic";
import { setup } from "@editor-components/test-utils";
import type { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { autocompleteOf, type CompletionSource, defineAutocomplete } from "../src";

const settle = () => new Promise((resolve) => setTimeout(resolve));
let current: ReturnType<typeof setup> | undefined;
afterEach(() => current?.destroy());

/** A `/` menu. */
const slash: CompletionSource = (ctx) => {
  const at = ctx.trigger("/");
  if (!at) return null;
  return {
    from: at.from,
    queryFrom: at.queryFrom,
    options: [
      { label: "Upload a file", apply: (_view: EditorView) => {} },
      { label: "Heading", apply: "" },
    ],
  };
};

test("Enter while an IME composes is the IME's: it doesn't pick from the open list", async () => {
  current = setup(union(defineBasicExtension(), defineAutocomplete({ sources: [slash] })));
  const { view, type } = current;
  type("/he");
  await settle();
  expect(autocompleteOf(view.state)?.options.length).toBe(1);
  view.dom.dispatchEvent(new CompositionEvent("compositionstart", { data: "" }));
  expect(view.composing).toBe(true);
  const enter = new KeyboardEvent("keydown", { key: "Enter", keyCode: 229, isComposing: true, bubbles: true, cancelable: true });
  view.someProp("handleKeyDown", (f) => f(view, enter));
  await settle();
  expect(view.state.doc.textContent).toBe("/he");
});
