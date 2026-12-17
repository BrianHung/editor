import { Command, Prec, toggleMark } from "@editor-components/core";

/** Toggle italic on the selection: ⌘I. Move it with `toggleItalic.keys(keys)`. */
export const toggleItalic = Command.define({ name: "toggleItalic", keys: ["Mod-i"], prec: Prec.default, fallback: toggleMark("em") });
