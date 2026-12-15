import { defineBasicExtension } from "@editor-components/basic";
import { createState, union } from "@editor-components/core";
import { defineExtensionsMarkdown } from "@editor-components/extensions/markdown";
import { markdownOf } from "@editor-components/markdown";
import { defineMath } from "@editor-components/math";
import { defineMathMarkdown } from "@editor-components/math/markdown";
import { type Builder, tagged } from "@editor-components/test-utils";
import type { Node } from "prosemirror-model";
import { expect, test } from "vitest";
import { defineTable } from "../src";
import { defineTableMarkdown } from "../src/markdown";

const extension = union(defineBasicExtension(), defineTable(), defineMath(), defineExtensionsMarkdown(), defineTableMarkdown(), defineMathMarkdown());
const markdown = markdownOf(createState(extension));
const builders = tagged(extension);
const node = (name: string): Builder => {
  const builder = (builders as unknown as Partial<Record<string, Builder>>)[name];
  if (!builder) throw new Error(`No ${name} in the schema`);
  return builder;
};
const { doc } = builders;
const [table, tr, td, th, code, link, math] = [
  node("table"),
  node("table_row"),
  node("table_cell"),
  node("table_header"),
  node("code"),
  node("link"),
  node("math_inline"),
];

/** A table of a header row and one row of `cells`. */
const withRow = (...cells: (string | Node)[]) => doc(table(tr(...cells.map((_, i) => th(`h${i}`))), tr(...cells.map((c) => td(c)))));
const roundTrip = (d: Node) => markdown.parse(markdown.serialize(d));

test("a | in a cell's code, link address or equation is escaped, so the cells after it stay", () => {
  for (const d of [
    withRow(code("a|b"), "z"),
    withRow(link({ href: "https://a.com/?q=a|b" }, "x"), "y"),
    withRow(math("|x|"), "b"),
    withRow("a|b", "z"),
    withRow("a\\|b", "z"),
    withRow(code("a\\|"), "z"),
  ]) {
    expect(roundTrip(d).toString()).toBe(d.toString());
  }
});

test("a | in a cell's text is written escaped once", () => expect(markdown.serialize(withRow("a|b"))).toBe("| h0 |\n| --- |\n| a\\|b |\n"));
