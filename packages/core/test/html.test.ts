// @vitest-environment node
import { describe, expect, test } from "vitest";
import { createState, markSpecs, nodeSpecs, union } from "../src";
import { htmlOf } from "../src/serialize";

describe("getHTML without a DOM", () => {
  test("writes escaped HTML from the specs", () => {
    const extension = union(
      nodeSpecs.of({
        doc: { content: "block+" },
        paragraph: { group: "block", content: "inline*", toDOM: () => ["p", 0] },
        image: { group: "block", attrs: { src: {} }, toDOM: (node) => ["img", { src: node.attrs.src }] },
        text: { group: "inline" },
      }),
      markSpecs.of({ strong: { toDOM: () => ["strong", 0] }, link: { attrs: { href: {} }, toDOM: (mark) => ["a", { href: mark.attrs.href }, 0] } }),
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
    expect(htmlOf(state.doc)).toBe('<p>a &lt; b &amp; <strong><a href="/x?a=&quot;1&quot;&amp;b">bold</a></strong></p><img src="/i.png">');
  });
});
