import { expect, test } from "vitest";
import { notionBlocksToHTML } from "../src/clipboard/notion/reader";

// The JSON is read as untrusted, but a block listed among its own children recurses forever.
test("a Notion block that holds itself doesn't overflow the stack", () => {
  const json = JSON.stringify({
    blocks: [{ blockId: "a", blockSubtree: { block: { a: { value: { type: "text", properties: { title: [["x"]] }, content: ["a"] } } } } }],
  });
  expect(() => notionBlocksToHTML(json, document)).not.toThrow();
});
