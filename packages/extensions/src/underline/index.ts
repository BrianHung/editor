import { defineCommands, defineKeymap, defineMarks, toggleMark, union } from "@editor-components/core";

/** Underline: ⌘U and `toggleUnderline()`. */
export function defineUnderline() {
  return union(
    defineMarks({ underline: { parseDOM: [{ tag: "u" }, { style: "text-decoration=underline" }], toDOM: () => ["u", 0] } }),
    defineCommands({ toggleUnderline: () => toggleMark("underline") }),
    defineKeymap({ "Mod-u": toggleMark("underline") }),
  );
}
