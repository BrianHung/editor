import { createState, nodeSpecs, union } from "@editor-components/core";
import { expect, test } from "vitest";
import { changedNodes, changedRanges } from "../src/change";

const schema = union(
  nodeSpecs.of({
    doc: { content: "block+" },
    text: { group: "inline" },
    paragraph: { content: "inline*", group: "block", toDOM: () => ["p", 0] },
    horizontal_rule: { group: "block", toDOM: () => ["hr"] },
  }),
);
const state = createState(schema, { content: { type: "doc", content: [p("one"), { type: "horizontal_rule" }, p("two"), { type: "horizontal_rule" }] } });
function p(text: string) {
  return { type: "paragraph", content: [{ type: "text", text }] };
}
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
