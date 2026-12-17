import { Command, Prec, toggleMark } from "@editor-components/core";

/** Toggle bold on the selection: ⌘B. Move it with `toggleBold.keys(keys)`; `keysOf(state, toggleBold)` names its keys. */
export const toggleBold = Command.define({ name: "toggleBold", keys: ["Mod-b"], prec: Prec.default, fallback: toggleMark("strong") });
