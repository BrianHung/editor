import { basicSetup } from "@editor-components/basic";
import { union } from "@editor-components/core";
import { setup } from "@editor-components/test-utils";
import { afterEach, expect, test, vi } from "vitest";
import { connectComposer, composer } from "../src";

let current: ReturnType<typeof setup> | undefined;
afterEach(() => current?.destroy());

function box() {
  current = setup(union(composer(), basicSetup()));
  const onSend = vi.fn();
  connectComposer(current.view, { onSend });
  return { ...current, onSend };
}

/** Enter as a browser sends it while an IME commits: keyCode 229, isComposing. */
const imeEnter = () => new KeyboardEvent("keydown", { key: "Enter", keyCode: 229, isComposing: true, bubbles: true, cancelable: true });

test("Enter during an IME composition neither sends nor splits", () => {
  // Enter while an IME composes neither sends nor splits the block under the composition
  const { view, type, press, onSend } = box();
  type("にほん");
  view.dom.dispatchEvent(new CompositionEvent("compositionstart", { data: "" }));
  expect(view.composing).toBe(true);
  press("Enter");
  expect(onSend).not.toHaveBeenCalled();
  // The key is the IME's: the text's own Enter must not split the paragraph mid-composition.
  expect(view.state.doc.childCount).toBe(1);
});

test("an IME-commit Enter right after compositionend doesn't send", async () => {
  const { view, type, onSend } = box();
  type("にほん");
  view.dom.dispatchEvent(new CompositionEvent("compositionstart", { data: "" }));
  view.dom.dispatchEvent(new CompositionEvent("compositionend", { data: "にほん" }));
  expect(view.composing).toBe(false);
  const event = imeEnter();
  expect(event.keyCode).toBe(229);
  view.someProp("handleKeyDown", (f) => f(view, event));
  await Promise.resolve();
  await Promise.resolve();
  expect(onSend).not.toHaveBeenCalled();
  expect(view.state.doc.textContent).toBe("にほん");
});
