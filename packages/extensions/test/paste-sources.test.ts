import { createState, facetValue, union } from "@editor-components/core";
import { expect, test } from "vitest";
import { type PastedBlock, type PastedBlockContext, pastedBlockParsers } from "../src/clipboard";
import { parsersOf } from "../src/clipboard/pasted-blocks";
import { defineDoc } from "../src/doc";
import { defineParagraph } from "../src/paragraph";
import { defineText } from "../src/text";

// Another editor's format joins Notion's by declaration merging, and its parsers are typed by its own
// block: the types `typecheck` compiles this against are those a package adding a source would see.
interface WikiBlock extends PastedBlock {
  markup: string;
}
declare module "../src/clipboard/pasted-blocks" {
  interface PasteSources {
    wiki: { block: WikiBlock; context: PastedBlockContext<WikiBlock> };
  }
}

test("a source of your own has parsers of its own, apart from Notion's", () => {
  const state = createState(
    union(
      defineDoc(),
      defineText(),
      defineParagraph(),
      pastedBlockParsers.of({ source: "wiki", type: "pre", toHTML: (block, ctx) => [ctx.el("pre", {}, block.markup)] }),
      pastedBlockParsers.of({ source: "notion", type: "quote", toHTML: (block, ctx) => [ctx.el("blockquote", {}, ...ctx.words(block))] }),
    ),
  );
  const parsers = facetValue(state, pastedBlockParsers);
  expect(parsersOf(parsers, "wiki").map((parser) => parser.type)).toEqual(["pre"]);
  expect(parsersOf(parsers, "notion").map((parser) => parser.type)).toEqual(["quote"]);
});
