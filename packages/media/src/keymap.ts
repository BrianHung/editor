import { captionedBlockKeys } from "@editor-components/core";
import type { Node } from "prosemirror-model";
import { type Command, NodeSelection, TextSelection } from "prosemirror-state";
import { closeMediaPicker, toggleMediaCaption } from "./commands";

/**
 * The keys around media blocks (those that pass `test`):
 *
 * - Arrows select a block whole from the line beside it, and from it go on past it or into its caption.
 * - Enter on a selected block, or in its caption, starts a new line below it.
 * - Backspace at the start of a caption, or of the line after a block, selects the block.
 * - ⌘⌥M goes to the caption and back; Escape closes the picker.
 */
export function mediaKeys(test: (node: Node) => boolean): Record<string, Command> {
  const keys = captionedBlockKeys(test);
  const enterOnBlock: Command = (state, dispatch) => {
    const { selection } = state;
    const paragraph = state.schema.nodes.paragraph;
    if (!(selection instanceof NodeSelection) || !test(selection.node) || !paragraph) return false;
    if (dispatch) {
      const tr = state.tr.insert(selection.to, paragraph.create());
      dispatch(tr.setSelection(TextSelection.create(tr.doc, selection.to + 1)).scrollIntoView());
    }
    return true;
  };
  return {
    ...keys,
    Enter: (state, dispatch, view) => keys.Enter(state, dispatch, view) || enterOnBlock(state, dispatch),
    Escape: closeMediaPicker(),
    "Mod-Alt-m": toggleMediaCaption(),
  };
}
