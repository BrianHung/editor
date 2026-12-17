import { defineCommand, defineInputRule, defineMarks, Priority, toggleMark, union } from "@editor-components/core";
import { delimiterRules } from "../utils/delimiters";
import { markType } from "../utils/schema";

/** Toggle strikethrough on the selection: ⌘⇧S or ⌘⇧X. Move it with `toggleStrike.bind(keys)`. */
export const toggleStrike = defineCommand({
  name: "toggleStrike",
  keys: ["Mod-Shift-s", "Mod-Shift-x"],
  priority: Priority.default,
  fallback: toggleMark("strike"),
});

/** Strikethrough: ⌘⇧S or ⌘⇧X (`toggleStrike`), and `~~text~~` or `~text~` as you type. */
export function defineStrike() {
  return union(
    defineMarks({
      strike: {
        parseDOM: [
          { tag: "s" },
          { tag: "del" },
          { tag: "strike" },
          { style: "text-decoration", consuming: false, getAttrs: (value) => value.split(/\s+/).includes("line-through") && null },
        ],
        toDOM: () => ["s", 0],
      },
    }),
    toggleStrike.keymap,
    defineInputRule(({ schema }) => delimiterRules(["~~", "~"], markType(schema, "strike"))),
  );
}
