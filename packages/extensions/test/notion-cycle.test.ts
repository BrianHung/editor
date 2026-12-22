import { expect, test } from "vitest";
import { blockJSONToHTML } from "../src/clipboard/block-json/reader";

// The JSON is read as untrusted, but a block listed among its own children recurses forever.
test("a self-containing block doesn't overflow the stack", () => {
  const json = JSON.stringify({
    blocks: [{ blockId: "a", blockSubtree: { block: { a: { value: { type: "text", properties: { title: [["x"]] }, content: ["a"] } } } } }],
  });
  expect(() => blockJSONToHTML(json, document)).not.toThrow();
});
