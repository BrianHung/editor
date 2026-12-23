import { stateOf } from "@editor-components/test-utils";
import { Command, union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";

import { expect, test } from "vitest";
import { collaborationCursors } from "../src";

test("cursors set before an edit in one sequence move with it", () => {
  // cursors set before an edit in one sequence move with the edit, as effects holding positions must
  let state = stateOf(union(basicSetup(), collaborationCursors()), ({ doc, p }) => doc(p("hello")));
  const typeAtStart: Command = (s, dispatch) => (dispatch?.(s.tr.insertText("XX", 1)), true);
  Command.sequence(collaborationCursors.set([{ id: "b", name: "Bob", color: "red", anchor: 6, head: 6 }]), typeAtStart)(
    state,
    (tr) => (state = state.apply(tr)),
  );
  // Bob's caret was after "hello" (6); "XX" went in before it, so it is at 8.
  expect(collaborationCursors.collaboratorsOf(state)?.[0]?.head).toBe(8);
});
