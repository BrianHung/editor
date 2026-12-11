import { defineInputRule, defineKeymap, defineMarks, toggleMark, union } from "@editor-components/core";
import type { Command } from "prosemirror-state";
import { markRule } from "../utils/rules";
import { markType } from "../utils/schema";

/** Toggle bold on the selection. */
export const toggleBold: Command = toggleMark("strong");

/** Bold (`strong`): ⌘B, `**text**` as you type, and `toggleBold`. */
export function defineBold() {
  return union(
    defineMarks({
      strong: {
        parseDOM: [
          { tag: "strong" },
          // Google Docs wraps everything in a normal-weight <b>.
          { tag: "b", getAttrs: (node) => node.style.fontWeight !== "normal" && null },
          { style: "font-weight=400", clearMark: (m) => m.type.name === "strong" },
          { style: "font-weight", getAttrs: (value) => /^(bold(er)?|[5-9]\d{2,})$/.test(value) && null },
        ],
        toDOM: () => ["strong", 0],
      },
    }),
    defineKeymap({ "Mod-b": toggleBold }),
    defineInputRule(({ schema }) => markRule(/\*\*([^*\s](?:[^*]*[^*\s])?)\*\*$/, markType(schema, "strong"))),
  );
}
