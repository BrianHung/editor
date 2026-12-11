import { definePlugin, redo, undo, union } from "@editor-components/core";
import { history, redo as historyRedo, undo as historyUndo } from "prosemirror-history";

/** Options for `defineHistory`. */
export interface HistoryOptions {
  /** How many undo steps are kept. */
  depth?: number;
  /** Edits closer together than this (ms) undo as one. */
  newGroupDelay?: number;
}

export { redo, undo } from "@editor-components/core";

/**
 * Undo and redo: prosemirror-history's, run by core's `undo` (⌘Z) and `redo` (⌘⇧Z, ⌘Y). Backspace
 * right after a Markdown shortcut taking the shortcut back is core's, with the input rules
 * (`defineInputRule`), so it works without a history too.
 */
export function defineHistory({ depth = 200, newGroupDelay = 500 }: HistoryOptions = {}) {
  return union(definePlugin(history({ depth, newGroupDelay })), undo.handler(historyUndo), redo.handler(historyRedo));
}
