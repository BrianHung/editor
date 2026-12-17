import type { Command } from "@editor-components/core";
import { TextSelection } from "prosemirror-state";
import { htmlElement } from "@editor-components/markdown/rules";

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

export const br = htmlElement("html_br", (tag) => tag === "br");
