import { defineInputRule, defineKeymap, defineMarks, toggleMark, union } from "@editor-components/core";
import type { Command } from "prosemirror-state";
import { markRule } from "../utils/rules";
import { markType } from "../utils/schema";

/** Toggle italic on the selection. */
export const toggleItalic: Command = toggleMark("em");

/** Italic (`em`): ⌘I, `*text*` or `_text_` as you type, and `toggleItalic`. */
export function defineItalic() {
  return union(
    defineMarks({
      em: {
        parseDOM: [{ tag: "i" }, { tag: "em" }, { style: "font-style=italic" }, { style: "font-style=normal", clearMark: (m) => m.type.name === "em" }],
        toDOM: () => ["em", 0],
      },
    }),
    defineKeymap({ "Mod-i": toggleItalic }),
    defineInputRule(({ schema }) => [
      markRule(/(?<![*\w])\*([^*\s](?:[^*]*[^*\s])?)\*$/, markType(schema, "em")),
      markRule(/(?<![_\w])_([^_\s](?:[^_]*[^_\s])?)_$/, markType(schema, "em")),
    ]),
  );
}
