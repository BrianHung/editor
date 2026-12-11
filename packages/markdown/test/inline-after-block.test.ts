import type { Node } from "prosemirror-model";
import { describe, expect, test } from "vitest";
import { toMarkdown } from "../src";
import { builders, roundTrips } from "./setup";

const { n, doc, p } = builders();

/*
 * prosemirror-markdown 1.14 holds a paragraph's inline output back until the paragraph ends, and
 * the blank line that closes the block before it is written on the next `write`. An inline node
 * that calls `write` puts that blank line inside its paragraph: `</details>\n\nDue <time…>` came out
 * as `Due \n\n<time…>`. Each inline node here comes right after a block, first in its paragraph and
 * after a word.
 */

const inlines: Record<string, () => Node> = {
  "a person mention": () => n("mention", { id: "u1", kind: "person", label: "Ada" }),
  "a date mention": () => n("mention", { id: "2026-12-10", kind: "date", label: "Dec 10, 2026", date: "2026-12-10" }),
  "an issue mention with a status": () => n("mention", { id: "i1", kind: "issue", label: "Fix it", identifier: "ENG-1", status: "done" }),
  "a link mention": () => n("mention", { id: "https://x.dev/a", kind: "page", label: "A page", url: "https://x.dev/a", icon: "📄" }),
  "inline math": () => n("math_inline", null, "x^2"),
  "an inline image": () => n("image_inline", { src: "https://x.dev/i.png", alt: "icon", title: "Icon" }),
};

const blocks: Record<string, () => Node> = {
  "a toggle": () => n("toggle_list", n("list_item", p("Summary"), p("Hidden"))),
  "a code block": () => n("code_block", { language: "javascript" }, "let x = 1"),
  "a list": () => n("bullet_list", n("list_item", p("one")), n("list_item", p("two"))),
  "a quote": () => n("blockquote", p("Quoted")),
  "a table": () => n("table", n("table_row", n("table_header", "A"), n("table_header", "B")), n("table_row", n("table_cell", "1"), n("table_cell", "2"))),
};

/** The Markdown of the paragraph after the block, which must be one line. */
const lastParagraph = (markdown: string) => markdown.trimEnd().split("\n\n").at(-1);

describe("an inline node right after a block stays in its paragraph", () => {
  for (const [block, makeBlock] of Object.entries(blocks)) {
    for (const [inline, makeInline] of Object.entries(inlines)) {
      test(`${inline} after ${block}`, () => {
        const first = roundTrips(doc(makeBlock(), p(makeInline(), " due")));
        expect(lastParagraph(first)).toBe(toMarkdown(doc(p(makeInline(), " due"))).trimEnd());
        const after = roundTrips(doc(makeBlock(), p("Due ", makeInline())));
        expect(lastParagraph(after)).toBe(toMarkdown(doc(p("Due ", makeInline()))).trimEnd());
      });
    }

    test(`a line break after ${block}`, () => {
      const md = roundTrips(doc(makeBlock(), p("Due", n("hard_break"), "soon")));
      expect(md.endsWith("\n\nDue\\\nsoon\n")).toBe(true);
    });
  }

  test("inside a quote, after a block there, each line keeps one `>`", () => {
    const md = roundTrips(
      doc(n("blockquote", n("code_block", null, "x"), p("Due", n("hard_break"), n("image_inline", { src: "https://x.dev/i.png", alt: "i" }), " then"))),
    );
    expect(md).toBe("> ```\n> x\n> ```\n>\n> Due\\\n> ![i](https://x.dev/i.png) then\n");
  });
});
