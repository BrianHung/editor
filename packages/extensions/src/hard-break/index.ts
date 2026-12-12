import { defineKeymap, defineNodes, union } from "@editor-components/core";
import { chainCommands, exitCode } from "prosemirror-commands";
import type { Command } from "prosemirror-state";

const hardBreak: Command = (state, dispatch) => {
  const br = state.schema.nodes.hard_break;
  if (!br) return false;
  dispatch?.(state.tr.replaceSelectionWith(br.create()).scrollIntoView());
  return true;
};

/** A line break inside the block (Shift+Enter). */
export const insertHardBreak: Command = hardBreak;

/** A line break inside a block: Shift+Enter or ⌘Enter; in a code block, either leaves the block instead. */
export function defineHardBreak() {
  const key = chainCommands(exitCode, hardBreak);
  return union(
    // It stands for a code block's line breaks when code becomes text, so the lines stay lines.
    defineNodes({
      hard_break: { inline: true, group: "inline", selectable: false, linebreakReplacement: true, parseDOM: [{ tag: "br" }], toDOM: () => ["br"] },
    }),
    defineKeymap({ "Shift-Enter": key, "Mod-Enter": key }),
  );
}
