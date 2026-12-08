import { Priority, defineKeymap, definePlugin, deleteBackward, union, withPriority } from "@editor-components/core";
import { history, redo, undo } from "prosemirror-history";
import { undoInputRule } from "prosemirror-inputrules";

/** Options for `defineHistory`. */
export interface HistoryOptions {
  /** How many undo steps are kept. */
  depth?: number;
  /** Edits closer together than this (ms) undo as one. */
  newGroupDelay?: number;
}

export { redo, undo } from "prosemirror-history";

/**
 * Undo and redo: ⌘Z, ⌘⇧Z and ⌘Y. Backspace right after a Markdown shortcut takes the shortcut
 * back (`## ` turns into a heading; Backspace leaves "## "), so it runs before other Backspace keys.
 */
export function defineHistory({ depth = 200, newGroupDelay = 500 }: HistoryOptions = {}) {
  return union(
    definePlugin(history({ depth, newGroupDelay })),
    withPriority(union(defineKeymap({ "Mod-z": undo, "Mod-Shift-z": redo, "Mod-y": redo }), deleteBackward.handler(undoInputRule)), Priority.high),
  );
}
