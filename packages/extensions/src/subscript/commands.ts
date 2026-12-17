import { Command, Prec, toggleMark } from "@editor-components/core";

/** Toggle subscript on the selection, taking superscript off: ⌘,. Move it with `toggleSubscript.keys(keys)`. */
export const toggleSubscript = Command.define({ name: "toggleSubscript", keys: ["Mod-,"], prec: Prec.default, fallback: toggleMark("subscript") });
