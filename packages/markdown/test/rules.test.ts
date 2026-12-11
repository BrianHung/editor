import { defineNodes, resolve, union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions/basic";
import { defineExtensionsMarkdown } from "@editor-components/extensions/markdown";
import { defineMath } from "@editor-components/math";
import { defineMathMarkdown } from "@editor-components/math/markdown";
import { describe, expect, test } from "vitest";
import { container, defineMarkdown, fromMarkdown, tokenAttrs, toMarkdown, writeContainer } from "../src";
import { builders } from "./setup";

describe("rules through the facet", () => {
  test("a node of your own adds its Markdown, written and read as a container", () => {
    const spoiler = union(
      defineNodes({ spoiler: { content: "block+", group: "block", attrs: { reason: { default: "" } }, toDOM: () => ["details", 0] } }),
      defineMarkdown({
        nodes: { spoiler: (state, node) => writeContainer(state, node, "spoiler", { reason: node.attrs.reason }, (inner) => inner.renderContent(node)) },
        tokens: { container_spoiler: { block: "spoiler", getAttrs: (token) => ({ reason: tokenAttrs(token).reason ?? "" }) } },
        plugins: [container("spoiler")],
      }),
    );
    const { schema } = resolve(union(defineBasicExtension(), defineExtensionsMarkdown(), spoiler));
    const { n, doc, p } = builders(schema);
    const value = doc(n("spoiler", { reason: "ending" }, p("They win.")));
    const md = toMarkdown(value);
    expect(md).toBe(':::spoiler{reason="ending"}\nThey win.\n:::\n');
    expect(fromMarkdown(md, schema).toJSON()).toEqual(value.toJSON());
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
    const { schema } = resolve(union(defineBasicExtension(), loud, defineExtensionsMarkdown()));
    const { n, doc } = builders(schema);
    expect(toMarkdown(doc(n("horizontal_rule")))).toBe("***\n");
  });

  test("syntax no rule reads stays text: math without the math package, HTML without code blocks, a container no rule knows", () => {
    const { schema } = resolve(union(defineBasicExtension(), defineExtensionsMarkdown()));
    const read = fromMarkdown("Costs $5 or $x$.\n\n<div>raw</div>\n\n:::unknown\nbody\n:::", schema);
    expect(read.toString()).toBe('doc(paragraph("Costs $5 or $x$."), paragraph("<div>raw</div>"), paragraph(":::unknown body :::"))');
  });

  test("inline syntax whose node the schema lacks stays text, delimiters and all: math with block equations only", () => {
    const { schema } = resolve(union(defineBasicExtension(), defineExtensionsMarkdown(), defineMath({ inline: false }), defineMathMarkdown()));
    const read = fromMarkdown("Euler: $e^{i\\pi}$ and `code`\n\n$$\nx^2\n$$", schema);
    expect(read.toString()).toBe('doc(paragraph("Euler: $e^{i\\\\pi}$ and ", code("code")), math_block("x^2"))');
    expect(fromMarkdown(toMarkdown(read), schema).eq(read)).toBe(true);
  });

  test("a schema made without any Markdown rules says so", () => {
    const { schema } = resolve(defineBasicExtension());
    expect(() => fromMarkdown("x", schema)).toThrow(/no Markdown rules/);
  });
});
