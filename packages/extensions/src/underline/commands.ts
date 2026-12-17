import { Command, Prec, toggleMark } from "@editor-components/core";

/** Toggle underline on the selection: ⌘U. Move it with `toggleUnderline.keys(keys)`. */
export const toggleUnderline = Command.define({ name: "toggleUnderline", keys: ["Mod-u"], prec: Prec.default, fallback: toggleMark("underline") });
