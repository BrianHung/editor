import { defineBasicExtension } from "@editor-components/basic";
import { union } from "@editor-components/core";
import { setup } from "@editor-components/test-utils";
import { afterEach, expect, test } from "vitest";
import { defineCharacterCount } from "../src";

let current: ReturnType<typeof setup> | undefined;
afterEach(() => current?.destroy());

// A document loaded over its limit (or brought there by a peer) is shortened by a local delete,
// which the limit lets through. ⌘Z must put that text back: refused, the undo does nothing and the
// history's top event stays stuck, so nothing before it can be undone either.
test("undo puts back text deleted from a document over its limit", () => {
  const { view, press } = (current = setup(union(defineBasicExtension(), defineCharacterCount({ maxCharacters: 5 })), "<p>abcdefgh</p>"));
  view.dispatch(view.state.tr.delete(8, 9));
  expect(view.state.doc.textContent).toBe("abcdefg");
  press("Mod-z");
  expect(view.state.doc.textContent).toBe("abcdefgh");
});
