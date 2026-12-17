import type { Command } from "@editor-components/core";
import { insertParagraph } from "@editor-components/core/internal";
import type { Node } from "prosemirror-model";
import { NodeSelection } from "prosemirror-state";
import { captionedBlockKeys } from "./caption";
import { closeMediaPicker, toggleMediaCaption } from "./commands";

/**
 * The keys around media blocks (those that pass `test`): the captioned blocks' keys, ⌘⌥M to the
 * caption and back, and Escape to close the picker.
 */
export function mediaKeys(test: (node: Node) => boolean): { keys: Record<string, Command>; enter: Command; backspace: Command } {
  const { Enter, Backspace, ...arrows } = captionedBlockKeys(test);
  const enterOnBlock: Command = (state, dispatch) => {
    const { selection } = state;
    return selection instanceof NodeSelection && test(selection.node) && insertParagraph(selection.to)(state, dispatch);
  };
  return {
    keys: { ...arrows, Escape: closeMediaPicker, "Mod-Alt-m": toggleMediaCaption },
    // Enter and Backspace go through core's `enter` and `deleteBackward`, as handlers.
    enter: (state, dispatch, view) => Enter(state, dispatch, view) || enterOnBlock(state, dispatch),
    backspace: Backspace,
  };
}
