import { union } from "@editor-components/core";
import type { EditorState } from "prosemirror-state";
import {
  defineClipboard,
  type PastedBlock,
  type PastedBlockContext,
  parsersOf,
  pastedBlockParsers,
  pasteSourceReaders,
} from "@editor-components/extensions/clipboard";
import { setup } from "@editor-components/test-utils";
import { expect, test } from "vitest";
import { defineDoc } from "../src/doc";
import { defineParagraph } from "../src/paragraph";
import { defineText } from "../src/text";

// A package adding another editor's format, as one would from outside: it merges a source into
// `PasteSources` through the public entry, reads its own clipboard type, and its parsers, typed by its
// own block, run when that type is pasted.
interface WikiBlock extends PastedBlock {
  markup: string;
}
declare module "@editor-components/extensions/clipboard" {
  interface PasteSources {
    wiki: { block: WikiBlock; context: PastedBlockContext<WikiBlock> };
  }
}

const WIKI = "text/x-wiki-blocks";

function wikiToHTML(data: string, doc: Document, state: EditorState): string | null {
  const blocks: WikiBlock[] = data.split("\n").map((markup, i) => ({ id: String(i), type: "line", markup }));
  const parser = parsersOf(state, "wiki").blocks.find((each) => each.type === "line");
  if (!parser) return null;
  const ctx: PastedBlockContext<WikiBlock> = {
    el(tag, attrs = {}, ...children) {
      const node = doc.createElement(tag);
      for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
      node.append(...children);
      return node;
    },
    children: () => [],
  };
  const out = doc.createElement("div");
  for (const block of blocks) out.append(...parser.toHTML(block, ctx));
  return out.innerHTML;
}

test("a source of your own is read when its data is pasted, through its own parsers", () => {
  const { view } = setup(
    union(
      defineDoc(),
      defineText(),
      defineParagraph(),
      defineClipboard(),
      pasteSourceReaders.of({ source: "wiki", type: WIKI, toHTML: wikiToHTML }),
      pastedBlockParsers.of({ source: "wiki", type: "line", toHTML: (block, ctx) => [ctx.el("p", {}, `~${block.markup}`)] }),
    ),
    "<p></p>",
  );
  const event = Object.assign(new Event("paste", { bubbles: true, cancelable: true }), {
    clipboardData: {
      types: [WIKI, "text/plain"],
      files: [],
      items: [],
      getData: (type: string) => ({ [WIKI]: "one\ntwo", "text/plain": "one two" })[type] ?? "",
    },
  });
  view.dom.dispatchEvent(event);
  expect(view.state.doc.textContent).toBe("~one~two");
});
