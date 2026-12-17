import { addEffects, union } from "@editor-components/core";
import { remoteEffect } from "@editor-components/core/internal";
import { setup } from "@editor-components/test-utils";
import { undo } from "prosemirror-history";
import { expect, test } from "vitest";
import { doc } from "../src/doc";
import { history, undoGrouping } from "../src/history";
import { paragraph } from "../src/paragraph";
import { defineText } from "../src/text";

test("another peer's space doesn't split my undo step", () => {
  const ed = setup(union(doc(), defineText(), paragraph(), history({ group: undoGrouping.word })), "<p>x</p><p></p>");
  ed.select(4);
  ed.type("ab");
  // Another peer types a space after their word, in the first paragraph.
  ed.view.dispatch(addEffects(ed.view.state.tr.insertText(" ", 2), remoteEffect.of(true)).setMeta("addToHistory", false));
  ed.type("c");
  expect(ed.view.state.doc.child(1).textContent).toBe("abc");
  undo(ed.view.state, ed.view.dispatch);
  expect(ed.view.state.doc.child(1).textContent).toBe("");
  ed.destroy();
});
