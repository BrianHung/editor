import { defineKeymap, defineMarks, toggleMark, union } from "@editor-components/core";

export const toggleUnderline = () => toggleMark("underline");

/** Underline: ⌘U and `toggleUnderline()`. */
export function defineUnderline() {
  return union(
    defineMarks({ underline: { parseDOM: [{ tag: "u" }, { style: "text-decoration=underline" }], toDOM: () => ["u", 0] } }),
    defineKeymap({ "Mod-u": toggleMark("underline") }),
  );
}
