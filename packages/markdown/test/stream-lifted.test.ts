import { expect, test } from "vitest";
import { streamMarkdown } from "../src";
import { markdown } from "./setup";

// The checklist rule lifts a task item's later paragraphs out to the top level, keeping their
// markdown-it line maps. `blockLines` takes the lifted paragraph's line for a block start and
// settles the item there, so the continuation is read alone: four spaces in, it reads as code.
test("a task item's indented continuation streams as parse reads it", () => {
  const source = "- [ ] Step one\n\n    More detail.\n\n";
  const stream = streamMarkdown(markdown);
  for (const char of source) stream.push(char);
  expect(stream.doc.toString()).toBe(markdown.parse(source).toString());
});
