import { Command, inputRule, markSpecs, Prec, toggleMark, union } from "@editor-components/core";
import { delimiterRules } from "../utils/delimiters";
import { markType } from "../utils/schema";

/** Toggle italic on the selection: ⌘I. Move it with `toggleItalic.keys(keys)`. */
export const toggleItalic = Command.define({ name: "toggleItalic", keys: ["Mod-i"], prec: Prec.default, fallback: toggleMark("em") });

/** Options for `italic`. */
export interface ItalicOptions {
  /** What typed around text makes it italic: `*` and `_` by default; `["_"]` where `*` is bold (`bold`'s `delimiters`). */
  delimiters?: readonly string[] | undefined;
}

/** Italic (`em`): ⌘I (`toggleItalic`), and `*text*` or `_text_` as you type. */
export function italic({ delimiters = ["*", "_"] }: ItalicOptions = {}) {
  return union(
    markSpecs.of({
      em: {
        parseDOM: [{ tag: "i" }, { tag: "em" }, { style: "font-style=italic" }, { style: "font-style=normal", clearMark: (m) => m.type.name === "em" }],
        toDOM: () => ["em", 0],
      },
    }),
    toggleItalic.keymap,
    inputRule.of(({ schema }) => delimiterRules(delimiters, markType(schema, "em"))),
  );
}
