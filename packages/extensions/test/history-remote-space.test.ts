import { StateEffect, union } from "@editor-components/core";

import { setup, tagged } from "@editor-components/test-utils";
import { undo } from "@editor-components/core";
import { expect, test } from "vitest";
import { doc } from "../src/doc";
import { history } from "../src/history";
import { paragraph } from "../src/paragraph";
import { remoteEffect } from "@editor-components/core/binding";

test("another peer's space doesn't split my undo step", () => {
  const extension = union(doc(), paragraph(), history({ split: history.split.word }));
  const b = tagged(extension);
  const ed = setup(extension, b.doc(b.p("x"), b.p("<a>")));
  ed.type("ab");
  // Another peer types a space after their word, in the first paragraph.
  ed.view.dispatch(StateEffect.add(ed.view.state.tr.insertText(" ", 2), remoteEffect.of(true)).setMeta("addToHistory", false));
  ed.type("c");
  expect(ed.view.state.doc.child(1).textContent).toBe("abc");
  undo(ed.view.state, ed.view.dispatch);
  expect(ed.view.state.doc.child(1).textContent).toBe("");
  ed.destroy();
});
