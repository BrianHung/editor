import { expect, test } from "vitest";
import { markdown } from "./setup";

// A list item that opens with a quote or a heading (`- > q`) reads as an empty paragraph and the
// block (the schema's `paragraph block*`), and is written "- \n\n  > q": CommonMark lets an item
// start with at most one blank line, so the item ends empty and the quote leaves the list, which
// splits in two.
test.each(["- > q\n- b\n", "- # h\n- b\n", "1. > q\n"])("%j stays one list through a round trip", (source) => {
  const doc = markdown.parse(source);
  const written = markdown.serialize(doc);
  expect(markdown.parse(written).toJSON(), JSON.stringify(written)).toEqual(doc.toJSON());
});
