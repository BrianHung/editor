import { stateOf } from "@editor-components/test-utils";
import { createState, facetValue, nodeSpecs, union } from "@editor-components/core";
import type { EditorState } from "prosemirror-state";
import { codeBlock } from "@editor-components/code-block";
import { doc } from "@editor-components/extensions/doc";
import { paragraph } from "@editor-components/extensions/paragraph";
import { basicSetup } from "@editor-components/basic";
import { math } from "@editor-components/math";
import { describe, expect, test } from "vitest";
import { Markdown, markdownOf } from "../src";
import { container, markdownRules, tokenAttrs, writeContainer } from "../src/rules";
import { builders, markdownFor } from "./setup";

const rulesOf = (state: EditorState) => facetValue(state, markdownRules);

describe("rules through the facet", () => {
  test("a custom node's Markdown container round-trips", () => {
    const spoiler = union(
      nodeSpecs.of({ spoiler: { content: "block+", group: "block", attrs: { reason: { default: "" } }, toDOM: () => ["details", 0] } }),
      markdownRules.of({
        containers: { spoiler: true },
        nodes: {
          spoiler: (state, node) => writeContainer(state, node, "spoiler", { reason: node.attrs.reason }, (inner) => inner.renderContent(node)),
        },
        tokens: { container_spoiler: { block: "spoiler", getAttrs: (token) => ({ reason: tokenAttrs(token).reason ?? "" }) } },
        plugins: [container("spoiler")],
      }),
    );
    const markdown = markdownFor(union(basicSetup(), spoiler));
    const { schema } = markdown;
    const { n, doc, p } = builders(schema);
    const value = doc(n("spoiler", { reason: "ending" }, p("They win.")));
    const md = markdown.serialize(value);
    expect(md).toBe(':::spoiler{reason="ending"}\nThey win.\n\n:::\n');
    expect(markdown.parse(md).toJSON()).toEqual(value.toJSON());
  });

  test("a higher rule for a node wins", () => {
    const loud = markdownRules.of({
      nodes: {
        horizontal_rule: (state, node) => {
          state.write("***");
          state.closeBlock(node);
        },
      },
    });
    const markdown = markdownFor(union(basicSetup(), loud));
    const { schema } = markdown;
    const { n, doc } = builders(schema);
    expect(markdown.serialize(doc(n("horizontal_rule")))).toBe("***\n");
  });

  test("a table without a table node is a paragraph a row", () => {
    const markdown = markdownFor(basicSetup());
    const read = markdown.parse("Before\n\n| a | b |\n| - | - |\n| 1 | `2` |\n\nAfter");
    expect(read.toString()).toBe('doc(paragraph("Before"), paragraph("| a | b |"), paragraph("| - | - |"), paragraph("| 1 | `2` |"), paragraph("After"))');
  });

  test("syntax no rule reads stays text", () => {
    // syntax no rule reads stays text: math without the math package, HTML without code blocks, a container no rule knows
    const markdown = markdownFor(union(doc(), paragraph()));
    const read = markdown.parse("Costs $5 or $x$.\n\n<div>raw</div>\n\n:::unknown\nbody\n:::");
    expect(read.toString()).toBe('doc(paragraph("Costs $5 or $x$."), paragraph("<div>raw</div>"), paragraph(":::unknown body :::"))');
  });

  test("inline syntax without its node stays text", () => {
    // inline syntax whose node the schema lacks stays text, delimiters and all: math with block equations only
    const markdown = markdownFor(union(basicSetup(), math({ inline: false })));
    const read = markdown.parse("Euler: $e^{i\\pi}$ and `code`\n\n$$\nx^2\n$$");
    expect(read.toString()).toBe('doc(paragraph("Euler: $e^{i\\\\pi}$ and ", code("code")), math_block("x^2"))');
    expect(markdown.parse(markdown.serialize(read)).eq(read)).toBe(true);
  });

  test("an editor made without any Markdown rules says so", () => {
    expect(() => markdownOf(createState(nodeSpecs.of({ doc: { content: "text*" }, text: {} })))).toThrow(/no Markdown rules/);
  });

  test("one Markdown per configuration", () => {
    // one Markdown per configuration, and one of your own from the same rules writes alike
    const extension = basicSetup();
    const state = stateOf(extension, ({ doc, h2, p }) => doc(h2("Hi"), p("there")));
    const markdown = markdownOf(state);
    expect(markdownOf(state.apply(state.tr.insertText("!")))).toBe(markdown);
    // Another editor with the same schema and rules, and one built by hand, write the same.
    const own = new Markdown(state.schema, rulesOf(state));
    expect(own.serialize(state.doc)).toBe("## Hi\n\nthere\n");
    expect(markdown.serialize(state.doc)).toBe(own.serialize(state.doc));
    expect(markdown.parse("## Hi\n\nthere").eq(state.doc)).toBe(true);
  });
});

test("without captions a fence caption is dropped", () => {
  // code blocks without captions read a fence's caption as the code alone, and write none
  const plain = union(doc(), paragraph(), codeBlock({ captions: false }));
  const markdown = markdownFor(plain);
  const parsed = markdown.parse('```ts {caption="Setup"}\nlet x\n```\n');
  expect(parsed.toString()).toBe('doc(code_block("let x"))');
  expect(markdown.serialize(parsed)).toBe("```typescript\nlet x\n```\n");
});
