import { Command, Prec, toggleMark } from "@editor-components/core";

/** Toggle superscript on the selection, taking subscript off: ⌘.. Move it with `toggleSuperscript.keys(keys)`. */
export const toggleSuperscript = Command.define({ name: "toggleSuperscript", keys: ["Mod-."], prec: Prec.default, fallback: toggleMark("superscript") });
