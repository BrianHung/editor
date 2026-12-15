import { expect, test } from "vitest";
import { builders, markdown } from "./setup";

const { n, doc, p } = builders();

// Leading whitespace is kept as a reference (`&#32;`, atLineStart); trailing whitespace is written
// bare and Markdown strips it, so "- " reads back as "-", and a heading's "a # " as "a #".
test("whitespace at the end of a textblock survives a round trip", () => {
  for (const d of [doc(p("a  ")), doc(p("- ")), doc(n("heading", { level: 2 }, "a # "))]) {
    expect(markdown.parse(markdown.serialize(d)).toJSON()).toEqual(d.toJSON());
  }
});
