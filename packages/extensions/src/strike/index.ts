import { defineCommands, defineInputRule, defineKeymap, defineMarks, toggleMark, union } from "@editor-components/core";
import { markRule } from "../utils/rules";

/** Strikethrough: ⌘⇧S (Notion's), `~~text~~` as you type, and `toggleStrike()`. */
export function defineStrike() {
  return union(
    defineMarks({
      strike: {
        parseDOM: [{ tag: "s" }, { tag: "del" }, { tag: "strike" }, { style: "text-decoration=line-through" }],
        toDOM: () => ["s", 0],
      },
    }),
    defineCommands({ toggleStrike: () => toggleMark("strike") }),
    defineKeymap({ "Mod-Shift-s": toggleMark("strike"), "Mod-Shift-x": toggleMark("strike") }),
    defineInputRule(({ schema }) => markRule(/~~([^~\s](?:[^~]*[^~\s])?)~~$/, schema.marks.strike!)),
  );
}
