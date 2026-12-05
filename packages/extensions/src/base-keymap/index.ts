import { Priority, defineKeymap, deleteBackward, deleteForward, enter, union, withPriority } from "@editor-components/core";
import { baseKeymap } from "prosemirror-commands";

// Enter, Backspace and Delete are core's named commands, whose fallbacks are these same commands;
// extensions add handlers to them rather than binding the keys.
const { Enter: _enter, Backspace: _backspace, Delete: _delete, ...rest } = baseKeymap;

/** ProseMirror's own keys (Enter splits, Backspace joins, ⌘A selects all), after every extension's. */
export const defineBaseKeymap = () => union(withPriority(defineKeymap(rest), Priority.low), enter.keymap, deleteBackward.keymap, deleteForward.keymap);
