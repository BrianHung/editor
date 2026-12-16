import { defineCommand, defineMarks, Priority, toggleMark, union } from "@editor-components/core";

/** Toggle underline on the selection: ⌘U. Move it with `toggleUnderline.bind(keys)`. */
export const toggleUnderline = defineCommand({ name: "toggleUnderline", keys: ["Mod-u"], priority: Priority.default, fallback: toggleMark("underline") });

/** Underline: ⌘U and `toggleUnderline`. */
export function defineUnderline() {
  return union(
    defineMarks({
      underline: {
        parseDOM: [{ tag: "u" }, { style: "text-decoration", consuming: false, getAttrs: (value) => value.split(/\s+/).includes("underline") && null }],
        toDOM: () => ["u", 0],
      },
    }),
    toggleUnderline.keymap,
  );
}
