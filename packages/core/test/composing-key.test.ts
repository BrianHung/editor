import { expect, test } from "vitest";
import { isComposingKey, watchCompositions } from "../src/internal";

// What a text field outside the editor (a link's, an equation's) asks before it takes Enter. jsdom
// says it is Safari, whose Enter that commits Japanese, Chinese or Korean text comes after
// `compositionend`, as keyCode 229 or as a plain Enter.
test("a key is the IME's while composing and one key after", () => {
  // a key is the IME's while it composes, as keyCode 229, and for the first key after the composition ends, whoever asks
  const field = document.body.appendChild(document.createElement("input"));
  watchCompositions(document);
  const enter = (init: KeyboardEventInit & { keyCode?: number } = {}) => {
    const event = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, ...init });
    if (init.keyCode !== undefined) Object.defineProperty(event, "keyCode", { value: init.keyCode });
    field.dispatchEvent(event);
    return event;
  };
  expect(isComposingKey(enter())).toBe(false);
  expect(isComposingKey(enter({ isComposing: true }))).toBe(true);
  expect(isComposingKey(enter({ keyCode: 229 }))).toBe(true);
  field.dispatchEvent(new CompositionEvent("compositionend", { data: "日本", bubbles: true }));
  const commit = enter();
  // The app's handler and the part's both ask of the one event, and agree.
  expect([isComposingKey(commit), isComposingKey(commit)]).toEqual([true, true]);
  // The next Enter is the field's.
  expect(isComposingKey(enter())).toBe(false);
  field.remove();
});
