import { deleteBackward, deleteForward, enter, keymap, Prec, union, type Extension } from "@editor-components/core";
import { baseKeymap as pmBaseKeymap } from "prosemirror-commands";

// Enter, Backspace and Delete are core's named commands, whose fallbacks are these same commands;
// extensions add handlers to them rather than binding the keys. Backspace's and Delete's other keys
// (Mod-Backspace, and on macOS Ctrl-h and Alt-Backspace) are bound to the named commands too, so
// they run the same handlers.
const { Enter: _enter, ...keys } = pmBaseKeymap;
const { Backspace: backspace, Delete: del } = pmBaseKeymap;
const keysFor = (command: typeof backspace) => Object.keys(keys).filter((key) => keys[key] === command);
const rest = Object.fromEntries(Object.entries(keys).filter(([, command]) => command !== backspace && command !== del));

// Made once, so the feature added twice adds the same parts, which the configuration takes once.
let made: Extension | undefined;

/** ProseMirror's own keys (Enter splits, Backspace joins, ⌘A selects all), after every extension's. */
export const baseKeymap = (): Extension =>
  (made ??= union(Prec.low(keymap.of(rest)), enter.keyBinding, Prec.low(union(deleteBackward.keys(keysFor(backspace)), deleteForward.keys(keysFor(del))))));
