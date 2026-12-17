import { type Command, keymap, nodeSpecs, Prec, union } from "@editor-components/core";
import { blockType, setBlockTypeKeepingAttrs } from "../block-types";
import { textBlockType } from "../utils/text-block";

/** Make the selected textblocks paragraphs. */
export const setParagraph: Command = setBlockTypeKeepingAttrs("paragraph");

/** A paragraph: the default block, so it comes first in the schema. ⌘⌥0 turns a block back into one; its block type is `"text"`. */
export function paragraph() {
  return union(
    Prec.highest(nodeSpecs.of({ paragraph: { content: "inline*", group: "block", parseDOM: [{ tag: "p" }], toDOM: () => ["p", 0] } })),
    keymap.of({ "Mod-Alt-0": setParagraph }),
    blockType.of({ ...textBlockType, keys: "Mod-Alt-0" }),
  );
}
