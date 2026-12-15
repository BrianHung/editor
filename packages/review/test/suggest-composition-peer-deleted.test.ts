import { defineBasicExtension } from "@editor-components/basic";
import { addEffects, defineMode, remoteEffect, union } from "@editor-components/core";
import { setup } from "@editor-components/test-utils";
import { afterEach, expect, test } from "vitest";
import { defineSuggestions } from "../src";

let current: ReturnType<typeof setup> | undefined;
afterEach(() => current?.destroy());

// The composed text is already in the shared document while the IME is open. A peer who deletes a
// range over it deletes it for everyone, and recording the composition doesn't put it back here.
test("text a peer deleted during the composition stays deleted when the composition is recorded", async () => {
  current = setup(union(defineBasicExtension(), defineSuggestions({ generateId: () => "s" }), defineMode({ mode: "suggest" })), "<p>hello</p>");
  const { view } = current;
  view.dispatch(view.state.tr.insertText("你好", 6).setMeta("composition", 1));
  // The peer selects "ello你好" and deletes it.
  view.dispatch(addEffects(view.state.tr.delete(2, 8), remoteEffect.of(true)).setMeta("addToHistory", false));
  expect(view.state.doc.textContent).toBe("h");
  await Promise.resolve();
  expect(view.state.doc.textContent).toBe("h");
});
