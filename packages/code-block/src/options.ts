import type { Command } from "prosemirror-state";
import { targetCodeBlock } from "./schema";

/** Whether the long lines of the code block at `pos` (or the selection's) wrap or scroll. */
export const setCodeWrap =
  (wrap: boolean, pos?: number): Command =>
  (state, dispatch) => {
    const block = targetCodeBlock(state, pos);
    if (!block) return false;
    dispatch?.(state.tr.setNodeAttribute(block.pos, "wrap", wrap));
    return true;
  };

/** Wrap the code block's long lines, or let them scroll again. */
export const toggleCodeWrap =
  (pos?: number): Command =>
  (state, dispatch) => {
    const block = targetCodeBlock(state, pos);
    return !!block && setCodeWrap(!block.node.attrs.wrap, block.pos)(state, dispatch);
  };
