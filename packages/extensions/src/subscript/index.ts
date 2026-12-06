import { defineKeymap, defineMarks, toggleMark, union } from "@editor-components/core";

/** Toggle subscript on the selection, taking superscript off. */
export const toggleSubscript = () => toggleMark("subscript");

/** Subscript, `<sub>`: ⌘, and `toggleSubscript()`. It and superscript exclude each other (their marks share the group `script`). */
export function defineSubscript() {
  return union(
    defineMarks({ subscript: { group: "script", excludes: "script", parseDOM: [{ tag: "sub" }, { style: "vertical-align=sub" }], toDOM: () => ["sub", 0] } }),
    defineKeymap({ "Mod-,": toggleSubscript() }),
  );
}
