import { defineBasicExtension } from "@editor-components/basic";
import { undo, union } from "@editor-components/core";
import { setup } from "@editor-components/test-utils";
import { afterEach, expect, test } from "vitest";
import { connectComposer, defineComposer } from "../src";

let current: ReturnType<typeof setup> | undefined;
afterEach(() => current?.destroy());

// `send` says "Undo brings a sent message back, as it would any deleted text" (commands.ts:46). The
// delete isn't closed off from the typing before it, so within history's newGroupDelay (500 ms, i.e.
// a fast typist pressing Enter) undo takes back the send *and* the typing: the box stays empty.
test("undo right after a send brings the whole message back, not the box as it was before the last burst of typing", () => {
  current = setup(union(defineComposer(), defineBasicExtension()));
  const { view, type, press, run } = current;
  connectComposer(view, { onSend: () => {} });
  type("hello");
  press("Enter");
  expect(view.state.doc.textContent).toBe("");
  run(undo);
  // Observed: "" — the typing and the send were one undo event.
  expect(view.state.doc.textContent).toBe("hello");
});
