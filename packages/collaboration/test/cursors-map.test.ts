import { createState, sequence } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/basic";
import { union } from "@editor-components/core";
import type { Command } from "prosemirror-state";
import { expect, test } from "vitest";
import { collaboratorsOf, defineCollaborationCursors, setCollaborators } from "../src";

test("cursors set before an edit in one sequence move with the edit, as effects holding positions must", () => {
  let state = createState(union(defineBasicExtension(), defineCollaborationCursors()), { content: "<p>hello</p>" });
  const typeAtStart: Command = (s, dispatch) => (dispatch?.(s.tr.insertText("XX", 1)), true);
  sequence(setCollaborators([{ id: "b", name: "Bob", color: "red", anchor: 6, head: 6 }]), typeAtStart)(state, (tr) => (state = state.apply(tr)));
  // Bob's caret was after "hello" (6); "XX" went in before it, so it is at 8.
  expect(collaboratorsOf(state)?.[0]?.head).toBe(8);
});
