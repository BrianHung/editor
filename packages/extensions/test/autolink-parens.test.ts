import { basicSetup } from "@editor-components/basic";
import { setup, tagged } from "@editor-components/test-utils";
import { expect, test } from "vitest";

// TRAILING_PUNCTUATION strips every `)` at the end, so a URL whose own parentheses close it (most of
// Wikipedia's) is linked one character short. Only an unbalanced `)` is the sentence's.

const hrefs = (ed: ReturnType<typeof setup>) => {
  const out: string[] = [];
  ed.view.state.doc.descendants((node) => {
    for (const mark of node.marks) if (mark.type.name === "link") out.push(mark.attrs.href);
  });
  return [...new Set(out)];
};

test("a typed URL that ends in its own `)` is linked whole", () => {
  const extension = basicSetup();
  const { doc, p } = tagged(extension);
  const ed = setup(extension, doc(p("<a>")));
  ed.type("see https://en.wikipedia.org/wiki/Rust_(programming_language) ");
  expect(hrefs(ed)).toEqual(["https://en.wikipedia.org/wiki/Rust_(programming_language)"]);
  ed.destroy();
});

test("a typed URL in parentheses still leaves the closing one out", () => {
  const extension = basicSetup();
  const { doc, p } = tagged(extension);
  const ed = setup(extension, doc(p("<a>")));
  ed.type("(see https://a.com/x) ");
  expect(hrefs(ed)).toEqual(["https://a.com/x"]);
  ed.destroy();
});
