import { defineCommand, defineInputRule, defineMarks, Priority, toggleMark, union } from "@editor-components/core";
import { markRule } from "../utils/rules";
import { markType } from "../utils/schema";

/** Toggle inline code on the selection: ⌘E. Move it with `toggleCode.bind(keys)`. */
export const toggleCode = defineCommand({ name: "toggleCode", keys: ["Mod-e"], priority: Priority.default, fallback: toggleMark("code") });

/**
 * Inline code: ⌘E, `` `text` `` as you type, and `toggleCode`. It keeps the text's other marks (bold
 * code stays bold), as Notion's does, but no link; Markdown and typography typed inside it stay text.
 */
export function defineCode() {
  return union(
    defineMarks({ code: { excludes: "code link color", code: true, parseDOM: [{ tag: "code" }], toDOM: () => ["code", 0] } }),
    toggleCode.keymap,
    defineInputRule(({ schema }) => markRule(/`([^`]+)`$/, markType(schema, "code"))),
  );
}
