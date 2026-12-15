import { Priority, defineKeymap, defineNodes, union, withPriority } from "@editor-components/core";
import { blockTypes, setBlockTypeKeepingAttrs } from "../block-types";
import { textBlockType } from "../utils/text-block";
import type { Command } from "prosemirror-state";

/** Make the selected textblocks paragraphs. */
export const setParagraph: Command = setBlockTypeKeepingAttrs("paragraph");

/** A paragraph: the default block, so it comes first in the schema. ⌘⌥0 turns a block back into one; its block type is `"text"`. */
export function defineParagraph() {
  return union(
    withPriority(defineNodes({ paragraph: { content: "inline*", group: "block", parseDOM: [{ tag: "p" }], toDOM: () => ["p", 0] } }), Priority.highest),
    defineKeymap({ "Mod-Alt-0": setParagraph }),
    blockTypes.of({ ...textBlockType, keys: "Mod-Alt-0" }),
  );
}
