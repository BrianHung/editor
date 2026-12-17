import { Command, inputRule, markSpecs, Prec, toggleMark, union } from "@editor-components/core";
import { markRule } from "../utils/rules";
import { markType } from "../utils/schema";

/** Toggle inline code on the selection: ⌘E. Move it with `toggleCode.keys(keys)`. */
export const toggleCode = Command.define({ name: "toggleCode", keys: ["Mod-e"], prec: Prec.default, fallback: toggleMark("code") });

/**
 * Inline code: ⌘E, `` `text` `` as you type, and `toggleCode`. It keeps the text's other marks (bold
 * code stays bold), as Notion's does, but no link; Markdown and typography typed inside it stay text.
 */
export function code() {
  return union(
    markSpecs.of({ code: { excludes: "code link color", code: true, parseDOM: [{ tag: "code" }], toDOM: () => ["code", 0] } }),
    toggleCode.keymap,
    inputRule.of(({ schema }) => markRule(/`([^`]+)`$/, markType(schema, "code"))),
  );
}
