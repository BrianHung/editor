import { defineInputRule, defineKeymap, defineMarks, toggleMark, union } from "@editor-components/core";
import { markRule } from "../utils/rules";

/** Toggle inline code on the selection. */
export const toggleCode = () => toggleMark("code");

/** Inline code: ⌘E (Notion's), `` `text` `` as you type, and `toggleCode()`. Other marks stay off it. */
export function defineCode() {
  return union(
    defineMarks({ code: { excludes: "_", code: true, parseDOM: [{ tag: "code" }], toDOM: () => ["code", 0] } }),
    defineKeymap({ "Mod-e": toggleCode() }),
    defineInputRule(({ schema }) => markRule(/`([^`]+)`$/, schema.marks.code!)),
  );
}
