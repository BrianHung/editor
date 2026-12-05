import { Priority, defineKeymap, withPriority } from "@brianhung/editor-core";
import { baseKeymap } from "prosemirror-commands";

/** ProseMirror's own keys (Enter splits, Backspace joins, ⌘A selects all), after every extension's. */
export const defineBaseKeymap = () => withPriority(defineKeymap(baseKeymap), Priority.low);
