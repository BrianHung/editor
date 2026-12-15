import { defineKeymap, defineNodes, union } from "@editor-components/core";
import { chainCommands, exitCode } from "prosemirror-commands";
import { type Command, TextSelection } from "prosemirror-state";

/**
 * A line break inside the block, in place of the selected text (Shift+Enter); over a selected node
 * or blocks it does nothing, as other stray keys don't.
 */
export const insertHardBreak: Command = (state, dispatch) => {
  const br = state.schema.nodes.hard_break;
  const { selection } = state;
  const { $from } = selection;
  if (!br || !(selection instanceof TextSelection) || !$from.parent.canReplaceWith($from.index(), $from.index(), br)) return false;
  dispatch?.(state.tr.replaceSelectionWith(br.create()).scrollIntoView());
  return true;
};

/** A line break inside a block: Shift+Enter or ⌘Enter; in a code block, either leaves the block instead. */
export function defineHardBreak() {
  const key = chainCommands(exitCode, insertHardBreak);
  return union(
    // It stands for a code block's line breaks when code becomes text, so the lines stay lines.
    defineNodes({
      hard_break: { inline: true, group: "inline", selectable: false, linebreakReplacement: true, parseDOM: [{ tag: "br" }], toDOM: () => ["br"] },
    }),
    defineKeymap({ "Shift-Enter": key, "Mod-Enter": key }),
  );
}
