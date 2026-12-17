import { Command, Prec, toggleMark } from "@editor-components/core";

/** Toggle strikethrough on the selection: ⌘⇧S or ⌘⇧X. Move it with `toggleStrike.keys(keys)`. */
export const toggleStrike = Command.define({
  name: "toggleStrike",
  keys: ["Mod-Shift-s", "Mod-Shift-x"],
  prec: Prec.default,
  fallback: toggleMark("strike"),
});
