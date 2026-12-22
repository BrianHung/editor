import { stateOf } from "@editor-components/test-utils";
// @vitest-environment jsdom
import { union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { Slice } from "prosemirror-model";
import type { EditorState } from "prosemirror-state";
import { expect, test } from "vitest";
import { blockIds } from "../src";

let n = 0;
const extension = union(basicSetup(), blockIds({ generateId: () => `new${++n}` }));
const ids = (state: EditorState) => {
  const out: unknown[] = [];
  state.doc.forEach((node) => void out.push(`${node.attrs.id}:${node.textContent}`));
  return out;
};

test("pasting a block keeps the id on the empty one there", () => {
  // pasting a copy of a block keeps the id on the block already there, even when it is empty
  let state = stateOf(extension, ({ doc, p }) => doc(p({ id: "x" }, "Copied"), p({ id: "y" }, "End")));
  // Copy the first block whole, then clear its text (it stays, an empty line with its id).
  const copied = new Slice(state.doc.slice(0, state.doc.child(0).nodeSize).content, 0, 0);
  state = state.apply(state.tr.delete(1, 7));
  expect(ids(state)).toEqual(["x:", "y:End"]);
  // Paste it after the last block.
  state = state.apply(state.tr.replace(state.doc.content.size, state.doc.content.size, copied));
  // The block that was there keeps "x"; the pasted copy gets a new id.
  expect(ids(state)[0]).toBe("x:");
});
