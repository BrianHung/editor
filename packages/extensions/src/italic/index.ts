import { defineInputRule, defineKeymap, defineMarks, toggleMark, union } from "@editor-components/core";
import { markRule } from "../utils/rules";

/** Toggle italic on the selection. */
export const toggleItalic = () => toggleMark("em");

/** Italic (`em`): ⌘I, `*text*` or `_text_` as you type, and `toggleItalic()`. */
export function defineItalic() {
  return union(
    defineMarks({
      em: {
        parseDOM: [{ tag: "i" }, { tag: "em" }, { style: "font-style=italic" }, { style: "font-style=normal", clearMark: (m) => m.type.name === "em" }],
        toDOM: () => ["em", 0],
      },
    }),
    defineKeymap({ "Mod-i": toggleItalic() }),
    defineInputRule(({ schema }) => [
      markRule(/(?<![*\w])\*([^*\s](?:[^*]*[^*\s])?)\*$/, schema.marks.em!),
      markRule(/(?<![_\w])_([^_\s](?:[^_]*[^_\s])?)_$/, schema.marks.em!),
    ]),
  );
}
