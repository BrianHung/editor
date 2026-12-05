import { Priority, defineKeymap, defineNodes, setBlockType, union, withPriority } from "@editor-components/core";

/** Make the selected textblocks paragraphs. */
export const setParagraph = () => setBlockType("paragraph");

/** A paragraph: the default block, so it comes first in the schema. ⌘⌥0 turns a block back into one. */
export function defineParagraph() {
  return union(
    withPriority(defineNodes({ paragraph: { content: "inline*", group: "block", parseDOM: [{ tag: "p" }], toDOM: () => ["p", 0] } }), Priority.highest),
    defineKeymap({ "Mod-Alt-0": setParagraph() }),
  );
}
