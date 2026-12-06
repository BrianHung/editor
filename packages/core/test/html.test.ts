// @vitest-environment node
import { describe, expect, test } from "vitest";
import { createState, defineMarks, defineNodes, getHTML, union } from "../src";

describe("getHTML without a DOM", () => {
  test("writes the document's HTML from its specs, escaped, as the browser would", () => {
    const extension = union(
      defineNodes({
        doc: { content: "block+" },
        paragraph: { group: "block", content: "inline*", toDOM: () => ["p", 0] },
        image: { group: "block", attrs: { src: {} }, toDOM: (node) => ["img", { src: node.attrs.src }] },
        text: { group: "inline" },
      }),
      defineMarks({ strong: { toDOM: () => ["strong", 0] }, link: { attrs: { href: {} }, toDOM: (mark) => ["a", { href: mark.attrs.href }, 0] } }),
    );
    const state = createState(extension, {
      content: {
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [
              { type: "text", text: "a < b & " },
              { type: "text", text: "bold", marks: [{ type: "strong" }, { type: "link", attrs: { href: '/x?a="1"&b' } }] },
            ],
          },
          { type: "image", attrs: { src: "/i.png" } },
        ],
      },
    });
    expect(getHTML(state.doc)).toBe('<p>a &lt; b &amp; <strong><a href="/x?a=&quot;1&quot;&amp;b">bold</a></strong></p><img src="/i.png">');
  });
});
