import { defineCommands, defineInputRule, defineKeymap, defineMarks, toggleMark, union } from "@editor-components/core";
import { markRule } from "../utils/rules";

/** Bold (`strong`): ⌘B, `**text**` as you type, and `toggleBold()`. */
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
    defineCommands({ toggleBold: () => toggleMark("strong") }),
    defineKeymap({ "Mod-b": toggleMark("strong") }),
    defineInputRule(({ schema }) => markRule(/\*\*([^*\s](?:[^*]*[^*\s])?)\*\*$/, schema.marks.strong!)),
  );
}
