import { Command, Prec, toggleMark } from "@editor-components/core";

/** Toggle inline code on the selection: ⌘E. Move it with `toggleCode.keys(keys)`. */
export const toggleCode = Command.define({ name: "toggleCode", keys: ["Mod-e"], prec: Prec.default, fallback: toggleMark("code") });
