import { createState, defineNodes, facetValue, union } from "@editor-components/core";
import type { EditorState } from "prosemirror-state";
import { defineCodeBlock } from "@editor-components/code-block";
import { defineCodeBlockMarkdown } from "@editor-components/code-block/markdown";
import { defineDoc } from "@editor-components/extensions/doc";
import { defineParagraph } from "@editor-components/extensions/paragraph";
import { defineText } from "@editor-components/extensions/text";
import { defineBasicExtension } from "@editor-components/basic";
import { defineExtensionsMarkdown } from "@editor-components/extensions/markdown";
import { defineMath } from "@editor-components/math";
import { defineMathMarkdown } from "@editor-components/math/markdown";
import { describe, expect, test } from "vitest";
import { container, defineMarkdown, Markdown, markdownOf, markdownRules, tokenAttrs, writeContainer } from "../src";
import { builders, markdownFor } from "./setup";

const rulesOf = (state: EditorState) => facetValue(state, markdownRules);

describe("rules through the facet", () => {
  test("a node of your own adds its Markdown, written and read as a container", () => {
    const spoiler = union(
      defineNodes({ spoiler: { content: "block+", group: "block", attrs: { reason: { default: "" } }, toDOM: () => ["details", 0] } }),
      defineMarkdown({
        containers: { spoiler: true },
        nodes: {
          spoiler: (state, node) => writeContainer(state, node, "spoiler", { reason: node.attrs.reason }, (inner) => inner.renderContent(node)),
        },
        tokens: { container_spoiler: { block: "spoiler", getAttrs: (token) => ({ reason: tokenAttrs(token).reason ?? "" }) } },
        plugins: [container("spoiler")],
      }),
    );
    const markdown = markdownFor(union(defineBasicExtension(), defineExtensionsMarkdown(), spoiler));
    const { schema } = markdown;
    const { n, doc, p } = builders(schema);
    const value = doc(n("spoiler", { reason: "ending" }, p("They win.")));
    const md = markdown.serialize(value);
    expect(md).toBe(':::spoiler{reason="ending"}\nThey win.\n\n:::\n');
    expect(markdown.parse(md).toJSON()).toEqual(value.toJSON());
  });

  test("a higher rule for a node wins", () => {
    const loud = defineMarkdown({
      nodes: {
        horizontal_rule: (state, node) => {
          state.write("***");
          state.closeBlock(node);
        },
      },
    });
    const markdown = markdownFor(union(defineBasicExtension(), loud, defineExtensionsMarkdown()));
    const { schema } = markdown;
    const { n, doc } = builders(schema);
    expect(markdown.serialize(doc(n("horizontal_rule")))).toBe("***\n");
  });

  test("a table, without a table node, is its Markdown: a paragraph a row", () => {
    const markdown = markdownFor(union(defineBasicExtension(), defineExtensionsMarkdown()));
    const read = markdown.parse("Before\n\n| a | b |\n| - | - |\n| 1 | `2` |\n\nAfter");
    expect(read.toString()).toBe('doc(paragraph("Before"), paragraph("| a | b |"), paragraph("| - | - |"), paragraph("| 1 | `2` |"), paragraph("After"))');
  });

  test("syntax no rule reads stays text: math without the math package, HTML without code blocks, a container no rule knows", () => {
    const markdown = markdownFor(union(defineBasicExtension(), defineExtensionsMarkdown()));
    const read = markdown.parse("Costs $5 or $x$.\n\n<div>raw</div>\n\n:::unknown\nbody\n:::");
    expect(read.toString()).toBe('doc(paragraph("Costs $5 or $x$."), paragraph("<div>raw</div>"), paragraph(":::unknown body :::"))');
  });

  test("inline syntax whose node the schema lacks stays text, delimiters and all: math with block equations only", () => {
    const markdown = markdownFor(union(defineBasicExtension(), defineExtensionsMarkdown(), defineMath({ inline: false }), defineMathMarkdown()));
    const read = markdown.parse("Euler: $e^{i\\pi}$ and `code`\n\n$$\nx^2\n$$");
    expect(read.toString()).toBe('doc(paragraph("Euler: $e^{i\\\\pi}$ and ", code("code")), math_block("x^2"))');
    expect(markdown.parse(markdown.serialize(read)).eq(read)).toBe(true);
  });

  test("an editor made without any Markdown rules says so", () => {
    expect(() => markdownOf(createState(defineBasicExtension()))).toThrow(/no Markdown rules/);
  });

  test("one Markdown per configuration, and one of your own from the same rules writes alike", () => {
    const extension = union(defineBasicExtension(), defineExtensionsMarkdown());
    const state = createState(extension, { content: "<h2>Hi</h2><p>there</p>" });
    const markdown = markdownOf(state);
    expect(markdownOf(state.apply(state.tr.insertText("!")))).toBe(markdown);
    // Another editor with the same schema and rules, and one built by hand, write the same.
    const own = new Markdown(state.schema, rulesOf(state));
    expect(own.serialize(state.doc)).toBe("## Hi\n\nthere\n");
    expect(markdown.serialize(state.doc)).toBe(own.serialize(state.doc));
    expect(markdown.parse("## Hi\n\nthere").eq(state.doc)).toBe(true);
  });
});

test("code blocks without captions read a fence's caption as the code alone, and write none", () => {
  const plain = union(defineDoc(), defineText(), defineParagraph(), defineCodeBlock({ captions: false }), defineCodeBlockMarkdown({ captions: false }));
  const markdown = markdownFor(plain);
  const doc = markdown.parse('```ts {caption="Setup"}\nlet x\n```\n');
  expect(doc.toString()).toBe('doc(code_block("let x"))');
  expect(markdown.serialize(doc)).toBe("```typescript\nlet x\n```\n");
});
