import { defineBasicExtension } from "@editor-components/basic";
import { createState, union } from "@editor-components/core";
import { markdownOf, streamMarkdown } from "@editor-components/markdown";
import { expect, test } from "vitest";
import { defineExtensionsMarkdown } from "../src/markdown";

// The flat-list rule drops markdown-it's list tokens, so the stream's `blockLines` sees each item as
// a top-level block and settles it alone: a run of numbers read an item at a time loses its restart.

const md = markdownOf(createState(union(defineBasicExtension({ lists: "flat" }), defineExtensionsMarkdown())));
const text = "1. a\n2. b\n\n\n1) c\n\nz\n";

test("a streamed flat numbered list that starts again reads as the whole text does", () => {
  const stream = streamMarkdown(md);
  for (const char of text) stream.push(char);
  const orders = (doc: typeof stream.doc) => doc.content.content.map((node) => node.attrs.order ?? null);
  expect(orders(stream.doc)).toEqual(orders(md.parse(text)));
});

test("streamed flat items keep their nodes when the stream is done", () => {
  const stream = streamMarkdown(md);
  for (const char of "1. one\n2. two\n\nend\n") stream.push(char);
  const before = stream.doc.child(1);
  expect(stream.done().child(1)).toBe(before);
});
