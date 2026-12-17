import type { Command } from "@editor-components/core";
import { codeBlockAttrsOf, targetCodeBlock } from "./schema";

/** Whether the long lines of the code block at `pos` (or the selection's) wrap or scroll. Fails when they already do. */
export const setCodeWrap =
  (wrap: boolean, pos?: number): Command =>
  (state, dispatch) => {
    const block = targetCodeBlock(state, pos);
    if (!block || codeBlockAttrsOf(block.node).wrap === wrap) return false;
    dispatch?.(state.tr.setNodeAttribute(block.pos, "wrap", wrap));
    return true;
  };

/** Wrap the long lines of the selection's code block, or let them scroll again. */
export const toggleCodeWrap: Command = toggleWrap();

/** Wrap the long lines of the code block at `pos`, or let them scroll again. */
export const toggleCodeWrapAt = (pos: number): Command => toggleWrap(pos);

function toggleWrap(pos?: number): Command {
  return (state, dispatch) => {
    const block = targetCodeBlock(state, pos);
    return !!block && setCodeWrap(!codeBlockAttrsOf(block.node).wrap, block.pos)(state, dispatch);
  };
}
