import { type Command, keymap, nodeSpecs, Prec, union } from "@editor-components/core";
import { setBlockTypeKeepingAttrs, blockType } from "../block-types";
import { textBlockType } from "../utils/text-block";
import { markdownRules } from "@editor-components/markdown/rules";
import { inAutolink } from "../utils/markdown";

/** Make the selected textblocks paragraphs. */
const setParagraph: Command = setBlockTypeKeepingAttrs("paragraph");

/** A paragraph: the default block, so it comes first in the schema. ⌘⌥0 turns a block back into one; its block type is `"text"`. */
export function paragraph() {
  return union(
    Prec.highest(nodeSpecs.of({ paragraph: { content: "inline*", group: "block", parseDOM: [{ tag: "p" }], toDOM: () => ["p", 0] } })),
    keymap.of({ "Mod-Alt-0": setParagraph }),
    blockType.of({ ...textBlockType, keys: "Mod-Alt-0" }),
    paragraph.markdown,
  );
}

/** Paragraphs as Markdown. An empty paragraph has no Markdown, so it is left out. */
paragraph.markdown = markdownRules.of({
  nodes: {
    paragraph: (state, node) => {
      state.renderInline(node);
      state.closeBlock(node);
    },
    text: (state, node) => state.text(node.text ?? "", !inAutolink.has(state)),
  },
  tokens: { paragraph: { block: "paragraph" } },
});

/** Make the selected textblocks paragraphs: ⌘⌥0. */
paragraph.set = setParagraph;
