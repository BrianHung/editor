import { expect, test } from "vitest";
import { notionBlocksToHTML } from "../src/clipboard/notion/reader";

// The clipboard's JSON is untrusted (any page can put this type on the clipboard in its copy
// handler). `children` guards only against a block listed under itself, so blocks listing the same
// child many times fan out exponentially: 7 blocks below make 10^6 paragraphs, and a paste hangs.

test("a block listed many times under others is written once, not once per path", () => {
  const block: Record<string, unknown> = {};
  const levels = 6;
  for (let i = 0; i <= levels; i++) {
    const content = i < levels ? Array(10).fill(`b${i + 1}`) : [];
    block[`b${i}`] = { value: { type: "text", properties: { title: [[`level ${i}`]] }, content } };
  }
  const json = JSON.stringify({ blocks: [{ blockId: "b0", blockSubtree: { block } }] });
  const started = performance.now();
  const html = notionBlocksToHTML(json, document) ?? "";
  const paragraphs = html.match(/<p>/g)?.length ?? 0;
  expect(paragraphs).toBeLessThanOrEqual(levels + 1);
  expect(performance.now() - started).toBeLessThan(1000);
});
