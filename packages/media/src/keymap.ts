import { insertParagraph } from "@editor-components/core";
import type { Node } from "prosemirror-model";
import { type Command, NodeSelection } from "prosemirror-state";
import { captionedBlockKeys } from "./caption";
import { closeMediaPicker, toggleMediaCaption } from "./commands";

/**
 * The keys around media blocks (those that pass `test`):
 *
 * - Arrows select a block whole from the line beside it, and from it go on past it or into its caption.
 * - Enter on a selected block, or in its caption, starts a new line below it.
 * - Backspace at the start of a caption, or of the line after a block, selects the block.
 * - ⌘⌥M goes to the caption and back; Escape closes the picker.
 */
export function mediaKeys(test: (node: Node) => boolean): { keys: Record<string, Command>; enter: Command; backspace: Command } {
  const { Enter, Backspace, ...arrows } = captionedBlockKeys(test);
  const enterOnBlock: Command = (state, dispatch) => {
    const { selection } = state;
    return selection instanceof NodeSelection && test(selection.node) && insertParagraph(selection.to)(state, dispatch);
  };
  return {
    keys: { ...arrows, Escape: closeMediaPicker(), "Mod-Alt-m": toggleMediaCaption() },
    // Enter and Backspace go through core's `enter` and `deleteBackward`, as handlers.
    enter: (state, dispatch, view) => Enter(state, dispatch, view) || enterOnBlock(state, dispatch),
    backspace: Backspace,
  };
}
