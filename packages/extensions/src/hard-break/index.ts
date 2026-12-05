import { defineCommands, defineKeymap, defineNodeSpec, union } from "@editor-components/core";
import { chainCommands, exitCode } from "prosemirror-commands";
import type { Command } from "prosemirror-state";

const insertHardBreak: Command = (state, dispatch) => {
  const br = state.schema.nodes.hard_break;
  if (!br) return false;
  dispatch?.(state.tr.replaceSelectionWith(br.create()).scrollIntoView());
  return true;
};

/** A line break inside a block: Shift+Enter (and ⌘Enter, out of a code block first). */
export function defineHardBreak() {
  const key = chainCommands(exitCode, insertHardBreak);
  return union(
    defineNodeSpec({ name: "hard_break", inline: true, group: "inline", selectable: false, parseDOM: [{ tag: "br" }], toDOM: () => ["br"] }),
    defineCommands({ insertHardBreak: () => insertHardBreak }),
    defineKeymap({ "Shift-Enter": key, "Mod-Enter": key }),
  );
}
