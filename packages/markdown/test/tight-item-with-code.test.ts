import { expect, test } from "vitest";
import { builders, markdown } from "./setup";

const { n, doc, p } = builders();

// prosemirror-markdown's list writer puts a blank line between the blocks of an item whatever
// `tight` says, and markdown-it reads that blank line as a loose list. A tight list whose item holds
// a paragraph and then code (code from VS Code pasted in an item lands there) would come back
// loose, its spacing changing on every save. A fence may interrupt a paragraph, so the tight list
// needs no blank line.
test("a tight list item holding a paragraph and code stays tight through Markdown", () => {
  const before = doc(n("bullet_list", n("list_item", p("x"), n("code_block", { language: "javascript" }, "a"))));
  const written = markdown.serialize(before);
  expect(markdown.parse(written).toString()).toBe(before.toString());
  expect(markdown.parse(written).firstChild!.attrs.tight).toBe(true);
});
