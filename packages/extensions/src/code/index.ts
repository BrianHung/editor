import { defineInputRule, defineKeymap, defineMarks, toggleMark, union } from "@editor-components/core";
import type { Command } from "prosemirror-state";
import { markRule } from "../utils/rules";
import { markType } from "../utils/schema";

/** Toggle inline code on the selection. */
export const toggleCode: Command = toggleMark("code");

/**
 * Inline code: ⌘E, `` `text` `` as you type, and `toggleCode`. It keeps the text's other marks (bold
 * code stays bold), as Notion's does, but no link; Markdown and typography typed inside it stay text.
 */
export function defineCode() {
  return union(
    defineMarks({ code: { excludes: "code link color", code: true, parseDOM: [{ tag: "code" }], toDOM: () => ["code", 0] } }),
    defineKeymap({ "Mod-e": toggleCode }),
    defineInputRule(({ schema }) => markRule(/`([^`]+)`$/, markType(schema, "code"))),
  );
}
