import { defineCommand, defineMarks, Priority, toggleMark, union } from "@editor-components/core";

/** Toggle subscript on the selection, taking superscript off: ⌘,. Move it with `toggleSubscript.bind(keys)`. */
export const toggleSubscript = defineCommand({ name: "toggleSubscript", keys: ["Mod-,"], priority: Priority.default, fallback: toggleMark("subscript") });

/** Subscript, `<sub>`: ⌘, and `toggleSubscript`. It and superscript exclude each other (their marks share the group `script`). */
export function defineSubscript() {
  return union(
    defineMarks({ subscript: { group: "script", excludes: "script", parseDOM: [{ tag: "sub" }, { style: "vertical-align=sub" }], toDOM: () => ["sub", 0] } }),
    toggleSubscript.keymap,
  );
}
