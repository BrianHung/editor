import { defineKeymap, deleteBackward, deleteForward, enter, Priority, union, withPriority } from "@editor-components/core";
import { baseKeymap } from "prosemirror-commands";

// Enter, Backspace and Delete are core's named commands, whose fallbacks are these same commands;
// extensions add handlers to them rather than binding the keys. Backspace's and Delete's other keys
// (Mod-Backspace, and on macOS Ctrl-h and Alt-Backspace) are bound to the named commands too, so
// they run the same handlers.
const { Enter: _enter, ...keys } = baseKeymap;
const { Backspace: backspace, Delete: del } = baseKeymap;
const keysFor = (command: typeof backspace) => Object.keys(keys).filter((key) => keys[key] === command);
const rest = Object.fromEntries(Object.entries(keys).filter(([, command]) => command !== backspace && command !== del));

/** ProseMirror's own keys (Enter splits, Backspace joins, ⌘A selects all), after every extension's. */
export const defineBaseKeymap = () =>
  union(
    withPriority(defineKeymap(rest), Priority.low),
    enter.keymap,
    withPriority(union(deleteBackward.keys(keysFor(backspace)), deleteForward.keys(keysFor(del))), Priority.low),
  );
