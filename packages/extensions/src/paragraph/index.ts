import { Priority, defineCommands, defineKeymap, defineNodeSpec, setBlockType, union, withPriority } from "@editor-components/core";

/** A paragraph: the default block, so it comes first in the schema. ⌘⌥0 turns a block back into one. */
export function defineParagraph() {
  return union(
    withPriority(defineNodeSpec({ name: "paragraph", content: "inline*", group: "block", parseDOM: [{ tag: "p" }], toDOM: () => ["p", 0] }), Priority.highest),
    defineCommands({ setParagraph: () => setBlockType("paragraph") }),
    defineKeymap({ "Mod-Alt-0": setBlockType("paragraph") }),
  );
}
