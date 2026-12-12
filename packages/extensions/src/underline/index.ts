import { defineKeymap, defineMarks, toggleMark, union } from "@editor-components/core";
import type { Command } from "prosemirror-state";

/** Toggle underline on the selection. */
export const toggleUnderline: Command = toggleMark("underline");

/** Underline: ⌘U and `toggleUnderline`. */
export function defineUnderline() {
  return union(
    defineMarks({
      underline: {
        parseDOM: [{ tag: "u" }, { style: "text-decoration", consuming: false, getAttrs: (value) => value.split(/\s+/).includes("underline") && null }],
        toDOM: () => ["u", 0],
      },
    }),
    defineKeymap({ "Mod-u": toggleUnderline }),
  );
}
