import { defineKeymap, defineMarks, toggleMark, union } from "@editor-components/core";

/** Toggle superscript on the selection, taking subscript off. */
export const toggleSuperscript = () => toggleMark("superscript");

/** Superscript, `<sup>`: ⌘. and `toggleSuperscript()`. It and subscript exclude each other (their marks share the group `script`). */
export function defineSuperscript() {
  return union(
    defineMarks({
      superscript: { group: "script", excludes: "script", parseDOM: [{ tag: "sup" }, { style: "vertical-align=super" }], toDOM: () => ["sup", 0] },
    }),
    defineKeymap({ "Mod-.": toggleSuperscript() }),
  );
}
