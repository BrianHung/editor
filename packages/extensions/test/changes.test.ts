import { changedRanges } from "@editor-components/core/internal";
import { defineBasicExtension } from "@editor-components/basic";
import { stateOf, tagged } from "@editor-components/test-utils";
import { expect, test } from "vitest";
import { changedNodes } from "../src/changes";

const extension = defineBasicExtension();
const { doc, p, hr } = tagged(extension);
const state = stateOf(extension, doc(p("one"), hr(), p("two"), hr()));
const blocks = (found: ReturnType<typeof changedNodes>) => found.map(({ node, pos }) => `${node.type.name}@${pos}`);
const notText = (node: { isText: boolean }) => !node.isText;

test("changedNodes finds the nodes a change reached, each once", () => {
  const tr = state.tr.insertText("!", 2).insertText("!", 5);
  expect(blocks(changedNodes(tr.doc, changedRanges([tr]), notText))).toEqual(["paragraph@0"]);
});

test("a deletion reaches the nodes either side of it", () => {
  const tr = state.tr.delete(6, 11);
  expect(blocks(changedNodes(tr.doc, changedRanges([tr]), notText))).toEqual(["horizontal_rule@5", "horizontal_rule@6"]);
});
