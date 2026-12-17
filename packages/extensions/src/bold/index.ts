import { defineCommand, defineInputRule, defineMarks, Priority, toggleMark, union } from "@editor-components/core";
import { delimiterRules } from "../utils/delimiters";
import { markType } from "../utils/schema";

/** Toggle bold on the selection: ⌘B. Move it with `toggleBold.keys(keys)`; `keysOf(state, toggleBold)` names its keys. */
export const toggleBold = defineCommand({ name: "toggleBold", keys: ["Mod-b"], priority: Priority.default, fallback: toggleMark("strong") });

/** Options for `defineBold`. */
export interface BoldOptions {
  /**
   * What typed around text makes it bold: Markdown's `**` by default, or `*` too where a single
   * asterisk is bold, as chat apps write it (`["**", "*"]`, with `defineItalic({ delimiters: ["_"] })`).
   */
  delimiters?: readonly string[] | undefined;
}

/** Bold (`strong`): ⌘B (`toggleBold`), and `**text**` as you type. */
export function defineBold({ delimiters = ["**"] }: BoldOptions = {}) {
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
    toggleBold.keymap,
    defineInputRule(({ schema }) => delimiterRules(delimiters, markType(schema, "strong"))),
  );
}
