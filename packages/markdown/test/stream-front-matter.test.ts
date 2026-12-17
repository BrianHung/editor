import { expect, test } from "vitest";
import { streamMarkdown } from "../src";
import { markdownFor, page } from "./setup";

// Markdown.parse strips front matter (frontMatterOf) but Stream.push parses the raw text, so while a
// page's Markdown streams, its front matter shows as a rule and a `title: …` setext heading.
test("streamed front matter never shows as a rule and a heading", () => {
  const md = markdownFor(page());
  const stream = streamMarkdown(md);
  const text = '---\ntitle: "Plan"\n---\n\nHello\n\nWorld';
  for (const ch of text) stream.push(ch);
  const names: string[] = [];
  stream.doc.forEach((node) => void names.push(node.type.name));
  expect(names).not.toContain("horizontal_rule");
});
