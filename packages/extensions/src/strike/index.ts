import { defineInputRule, defineKeymap, defineMarks, toggleMark, union } from "@editor-components/core";
import type { Command } from "prosemirror-state";
import { markRule } from "../utils/rules";
import { markType } from "../utils/schema";

/** Toggle strikethrough on the selection. */
export const toggleStrike: Command = toggleMark("strike");

/** Strikethrough: ⌘⇧S, `~~text~~` or `~text~` as you type, and `toggleStrike`. */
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
    defineKeymap({ "Mod-Shift-s": toggleStrike, "Mod-Shift-x": toggleStrike }),
    defineInputRule(({ schema }) => [
      markRule(/~~([^~\s](?:[^~]*[^~\s])?)~~$/, markType(schema, "strike")),
      markRule(/(?<![~\w])~([^~\s](?:[^~]*[^~\s])?)~$/, markType(schema, "strike")),
    ]),
  );
}
