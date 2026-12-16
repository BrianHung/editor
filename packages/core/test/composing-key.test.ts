import { expect, test } from "vitest";
import { isComposingKey } from "../src";

// What a text field outside the editor (a link's, an equation's) asks before it takes Enter. jsdom
// says it is Safari, whose Enter that commits Japanese, Chinese or Korean text comes after
// `compositionend`, as keyCode 229 or as a plain Enter.
test("a field's Enter is the IME's while it composes, as keyCode 229, and once right after the composition ends", () => {
  const field = document.body.appendChild(document.createElement("input"));
  const enter = (init: KeyboardEventInit & { keyCode?: number } = {}) => {
    const event = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, ...init });
    if (init.keyCode !== undefined) Object.defineProperty(event, "keyCode", { value: init.keyCode });
    field.dispatchEvent(event);
    return isComposingKey(event);
  };
  expect(enter()).toBe(false);
  expect(enter({ isComposing: true })).toBe(true);
  expect(enter({ keyCode: 229 })).toBe(true);
  field.dispatchEvent(new CompositionEvent("compositionend", { data: "日本", bubbles: true }));
  expect(enter()).toBe(true);
  // The next Enter is the field's.
  expect(enter()).toBe(false);
  field.remove();
});
