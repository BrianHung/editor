import { defineCommand, defineInputRule, defineMarks, Priority, toggleMark, union } from "@editor-components/core";
import { delimiterRules } from "../utils/delimiters";
import { markType } from "../utils/schema";

/** Toggle italic on the selection: ⌘I. Move it with `toggleItalic.bind(keys)`. */
export const toggleItalic = defineCommand({ name: "toggleItalic", keys: ["Mod-i"], priority: Priority.default, fallback: toggleMark("em") });

/** Options for `defineItalic`. */
export interface ItalicOptions {
  /** What typed around text makes it italic: `*` and `_` by default; `["_"]` where `*` is bold (`defineBold`'s `delimiters`). */
  delimiters?: readonly string[] | undefined;
}

/** Italic (`em`): ⌘I (`toggleItalic`), and `*text*` or `_text_` as you type. */
export function defineItalic({ delimiters = ["*", "_"] }: ItalicOptions = {}) {
  return union(
    defineMarks({
      em: {
        parseDOM: [{ tag: "i" }, { tag: "em" }, { style: "font-style=italic" }, { style: "font-style=normal", clearMark: (m) => m.type.name === "em" }],
        toDOM: () => ["em", 0],
      },
    }),
    toggleItalic.keymap,
    defineInputRule(({ schema }) => delimiterRules(delimiters, markType(schema, "em"))),
  );
}
