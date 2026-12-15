import { defineBasicExtension } from "@editor-components/basic";
import { addEffects, defineMode, remoteEffect, undo, union } from "@editor-components/core";
import { setup } from "@editor-components/test-utils";
import { afterEach, expect, test } from "vitest";
import { defineSuggestions } from "../src";

let current: ReturnType<typeof setup> | undefined;
afterEach(() => current?.destroy());

// Text an IME composed in the suggest mode is recorded as a suggestion once the composition ends, by
// one transaction that takes back every step since it began and puts them in again. When the last
// step before the end is a peer's (y-prosemirror and prosemirror-collab both mark it
// `addToHistory: false`), that transaction's first step isn't next to the composed text, so
// prosemirror-history starts a new event with it. One ⌘Z then takes back only the recording: the
// composed text stays, as a plain edit nobody can accept or reject.
test("one undo after a composition a peer edited during takes the composed text back, and keeps the peer's edit", async () => {
  current = setup(union(defineBasicExtension(), defineSuggestions({ generateId: () => "s" }), defineMode({ mode: "suggest" })), "<p>hello</p><p>world</p>");
  const { view, run } = current;
  view.dispatch(view.state.tr.insertText("你", 6).setMeta("composition", 1));
  // A collaborator types while the IME is still open, as a binding delivers it.
  view.dispatch(addEffects(view.state.tr.insertText("!", view.state.doc.content.size - 1), remoteEffect.of(true)).setMeta("addToHistory", false));
  await Promise.resolve();
  expect(view.state.doc.toString()).toBe('doc(paragraph("hello", insertion("你")), paragraph("world!"))');
  run(undo);
  // Actual: doc(paragraph("hello你"), paragraph("world!")): the composed text, unsuggested.
  expect(view.state.doc.toString()).toBe('doc(paragraph("hello"), paragraph("world!"))');
});
