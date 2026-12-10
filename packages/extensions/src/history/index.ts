import { Priority, defineKeymap, definePlugin, union, withPriority } from "@editor-components/core";
import { history, redo, undo } from "prosemirror-history";

/** Options for `defineHistory`. */
export interface HistoryOptions {
  /** How many undo steps are kept. */
  depth?: number;
  /** Edits closer together than this (ms) undo as one. */
  newGroupDelay?: number;
}

export { redo, undo } from "prosemirror-history";

/**
 * Undo and redo: ⌘Z, ⌘⇧Z and ⌘Y. Backspace right after a Markdown shortcut taking the shortcut back
 * is core's, with the input rules (`defineInputRule`), so it works without a history too.
 */
export function defineHistory({ depth = 200, newGroupDelay = 500 }: HistoryOptions = {}) {
  return union(
    definePlugin(history({ depth, newGroupDelay })),
    withPriority(defineKeymap({ "Mod-z": undo, "Mod-Shift-z": redo, "Mod-y": redo }), Priority.high),
  );
}
