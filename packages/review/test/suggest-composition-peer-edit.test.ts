import { defineBasicExtension } from "@editor-components/basic";
import { addEffects, defineMode, remoteEffect, union } from "@editor-components/core";
import { setup } from "@editor-components/test-utils";
import { afterEach, expect, test } from "vitest";
import { defineSuggestions } from "../src";

let current: ReturnType<typeof setup> | undefined;
afterEach(() => current?.destroy());

// In the suggest mode, text an IME composes goes in as typed and is recorded once the composition
// ends. A peer's edit anywhere in the document during the composition used to make the record give
// up, leaving the composed text a direct, unsuggested edit.
const compose = (peerAt: (size: number) => number) => {
  current = setup(union(defineBasicExtension(), defineSuggestions({ generateId: () => "s" }), defineMode({ mode: "suggest" })), "<p>hello</p><p>world</p>");
  const { view } = current;
  view.dispatch(view.state.tr.insertText("你", 6).setMeta("composition", 1));
  // A collaborator types while the IME is still open.
  view.dispatch(addEffects(view.state.tr.insertText("!", peerAt(view.state.doc.content.size)), remoteEffect.of(true)));
  // The IME goes on at the end of what it composed.
  view.dispatch(view.state.tr.insertText("好", 1 + view.state.doc.firstChild!.content.size).setMeta("composition", 1));
  return view;
};

test("composed text is recorded as a suggestion even when a peer edits after it meanwhile", async () => {
  const view = compose((size) => size - 1);
  await Promise.resolve();
  const composed = view.state.doc.firstChild!.lastChild!;
  expect({ text: composed.text, marks: composed.marks.map((m) => m.type.name) }).toEqual({ text: "你好", marks: ["insertion"] });
  expect(view.state.doc.textContent).toBe("hello你好world!");
});

test("composed text is recorded as a suggestion when a peer edits before it meanwhile, and the peer's edit stays", async () => {
  const view = compose(() => 1);
  await Promise.resolve();
  const composed = view.state.doc.firstChild!.lastChild!;
  expect({ text: composed.text, marks: composed.marks.map((m) => m.type.name) }).toEqual({ text: "你好", marks: ["insertion"] });
  expect(view.state.doc.textContent).toBe("!hello你好world");
});
