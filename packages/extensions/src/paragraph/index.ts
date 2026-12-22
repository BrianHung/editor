import type { NodeSpec } from "prosemirror-model";
import { Command, nodeSpecs, Prec, union, type Extension } from "@editor-components/core";
import { setBlockTypeKeepingAttrs, blockType } from "../block-types";
import { textBlockType } from "../utils/text-block";
import { markdownRule } from "@editor-components/markdown/rules";
import { inAutolink } from "../utils/markdown";

const setParagraph = Command.define({ name: "setParagraph", keys: ["Mod-Alt-0"], prec: Prec.default, fallback: setBlockTypeKeepingAttrs("paragraph") });

// One object for every call, so adding the feature twice adds one spec.
const paragraphSpecs = { paragraph: { content: "inline*", group: "block", parseDOM: [{ tag: "p" }], toDOM: () => ["p", 0] } } satisfies Record<
  string,
  NodeSpec
>;

// Made once, so the feature added twice adds the same parts, which the configuration takes once.
let made: Extension | undefined;

/** A paragraph: the default block, so it comes first in the schema. ⌘⌥0 turns a block back into one; its block type is `"text"`. */
export function paragraph(): Extension {
  return (made ??= union(
    Prec.highest(nodeSpecs.of(paragraphSpecs)),
    setParagraph.keymap,
    blockType.of({ ...textBlockType, command: setParagraph }),
    paragraph.markdown,
  ));
}

/** Paragraphs as Markdown. An empty paragraph has no Markdown, so it is left out. */
paragraph.markdown = markdownRule.of({
  nodes: {
    paragraph: (state, node) => {
      state.renderInline(node);
      state.closeBlock(node);
    },
    text: (state, node) => state.text(node.text ?? "", !inAutolink.has(state)),
  },
  tokens: { paragraph: { block: "paragraph" } },
});

/** Make the selected textblocks paragraphs: ⌘⌥0. Move it with `paragraph.set.keys(keys)`. */
paragraph.set = setParagraph;
