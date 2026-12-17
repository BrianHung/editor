import { NodeRange, type ResolvedPos } from "prosemirror-model";
import { TextSelection } from "prosemirror-state";
import type { Command } from "@editor-components/core";
import { liftTarget } from "prosemirror-transform";

/**
 * With the cursor at the start of a line that `at` accepts, lift that line and the blocks after it
 * in their parent out of the parent, as one range.
 */
export const liftAtLineStart =
  (at: ($cursor: ResolvedPos) => boolean): Command =>
  (state, dispatch) => {
    const $cursor = state.selection instanceof TextSelection ? state.selection.$cursor : null;
    if (!$cursor || $cursor.parentOffset > 0 || $cursor.depth < 2 || !at($cursor)) return false;
    const range = new NodeRange(state.doc.resolve($cursor.before()), state.doc.resolve($cursor.end(-1)), $cursor.depth - 1);
    const target = liftTarget(range);
    if (target == null) return false;
    dispatch?.(state.tr.lift(range, target).scrollIntoView());
    return true;
  };
