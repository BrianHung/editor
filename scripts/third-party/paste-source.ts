// A paste source of the app's own, added as the clipboard's docs say: merged into `PasteSources`
// through the published entry, which tsup may have split into a hashed chunk, with parsers typed by
// its own block.
import { type PastedBlock, type PastedBlockContext, parsersOf, pastedBlockParsers, pasteSourceReaders } from "@editor-components/extensions/clipboard";
import { union } from "@editor-components/core";

interface WikiBlock extends PastedBlock {
  markup: string;
}
declare module "@editor-components/extensions/clipboard" {
  interface PasteSources {
    wiki: { block: WikiBlock; context: PastedBlockContext<WikiBlock> };
  }
}

export const WIKI = "text/x-wiki";

export const defineWikiPaste = () =>
  union(
    pastedBlockParsers.of({ source: "wiki", type: "line", toHTML: (block, ctx) => [ctx.el("p", {}, `~${block.markup}`)] }),
    pasteSourceReaders.of({
      source: "wiki",
      type: WIKI,
      toHTML(data, doc, state) {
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
        for (const [i, markup] of data.split("\n").entries()) out.append(...parser.toHTML({ id: String(i), type: "line", markup }, ctx));
        return out.innerHTML;
      },
    }),
  );
