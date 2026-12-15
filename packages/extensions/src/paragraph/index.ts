import { Priority, defineKeymap, defineNodes, isActive, union, withPriority } from "@editor-components/core";
import { blockTypes, setBlockTypeKeepingAttrs, turnInto } from "../block-types";
import type { Command } from "prosemirror-state";

/** Make the selected textblocks paragraphs. */
export const setParagraph: Command = setBlockTypeKeepingAttrs("paragraph");

/** A paragraph: the default block, so it comes first in the schema. ⌘⌥0 turns a block back into one; its block type is `"text"`. */
export function defineParagraph() {
  return union(
    withPriority(defineNodes({ paragraph: { content: "inline*", group: "block", parseDOM: [{ tag: "p" }], toDOM: () => ["p", 0] } }), Priority.highest),
    defineKeymap({ "Mod-Alt-0": setParagraph }),
    blockTypes.of({
      id: "text",
      title: "Text",
      description: "Just start writing with plain text.",
      group: "text",
      keywords: ["paragraph"],
      icon: "text",
      keys: "Mod-Alt-0",
      node: "paragraph",
      turnInto: turnInto(setParagraph),
      isActive: (state) => isActive(state, "paragraph"),
    }),
  );
}
