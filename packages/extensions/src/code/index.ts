import { defineCommands, defineInputRule, defineKeymap, defineMarkSpec, toggleMark, union } from "@editor-components/core";
import { markRule } from "../utils/rules";

/** Inline code: ⌘E (Notion's), `` `text` `` as you type, and `toggleCode()`. Other marks stay off it. */
export function defineCode() {
  return union(
    defineMarkSpec({ name: "code", excludes: "_", code: true, parseDOM: [{ tag: "code" }], toDOM: () => ["code", 0] }),
    defineCommands({ toggleCode: () => toggleMark("code") }),
    defineKeymap({ "Mod-e": toggleMark("code") }),
    defineInputRule(({ schema }) => markRule(/`([^`]+)`$/, schema.marks.code!)),
  );
}
