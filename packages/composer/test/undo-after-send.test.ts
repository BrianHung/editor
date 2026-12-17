import { basicSetup } from "@editor-components/basic";
import { undo, union } from "@editor-components/core";
import { setup } from "@editor-components/test-utils";
import { afterEach, expect, test } from "vitest";
import { connectComposer, composer } from "../src";

let current: ReturnType<typeof setup> | undefined;
afterEach(() => current?.destroy());

// Undo brings a sent message back, as it would any deleted text, even when Enter comes within
// history's newGroupDelay of the typing (a fast typist): the send is an undo step of its own.
test("undo after a send restores the whole message", () => {
  // undo right after a send brings the whole message back, not the box as it was before the last burst of typing
  current = setup(union(composer(), basicSetup()));
  const { view, type, press, run } = current;
  connectComposer(view, { onSend: () => {} });
  type("hello");
  press("Enter");
  expect(view.state.doc.textContent).toBe("");
  run(undo);
  expect(view.state.doc.textContent).toBe("hello");
});
