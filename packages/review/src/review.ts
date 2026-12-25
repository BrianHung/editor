import { type Command, type Content, StateEffect, type Extension, parseContent, plugin, Prec, redo, undo } from "@editor-components/core";
import { history } from "@editor-components/extensions/history";
import type { Node } from "prosemirror-model";
import { type EditorState, Plugin } from "prosemirror-state";
import { isAt, key, reviewOf, setBase, type Shown, shownAfter, placed } from "./state";
import { acceptAllChanges, acceptChange, rejectChange, rejectAllChanges, changesOf, currentChangeOf, goToChange, selectChange } from "./changes";

/**
 * Take back the last accept of the review shown: its change shows again. The document doesn't
 * change. Accepts have a history of their own, apart from the document's (see `review`).
 */
const undoAcceptChange: Command = (state, dispatch) => {
  if (!reviewOf(state)?.done.length) return false;
  dispatch?.(history.isolate(StateEffect.add(state.tr, placed(state, "undo"))));
  return true;
};

/** Accept again what `review.undoAccept` took back, until an edit is made. */
const redoAcceptChange: Command = (state, dispatch) => {
  if (!reviewOf(state)?.undone.length) return false;
  dispatch?.(history.isolate(StateEffect.add(state.tr, placed(state, "redo"))));
  return true;
};

/**
 * ⌘Z: `review.undoAccept`, when the last accept is next to where the review is (`Review.keys`), the
 * document's undo has come back to where it was made, or the document has nothing left to undo, so
 * that every accept is taken back at the end.
 */
const undoKey: Command = (state, dispatch, view) => {
  const review = reviewOf(state);
  const depth = history.undoDepth(state);
  return !!review && (review.keys.undo || isAt(review.done.at(-1), state, depth) || depth === 0) && undoAcceptChange(state, dispatch, view);
};

/** ⌘⇧Z: `review.redoAccept`, as ⌘Z goes to `review.undoAccept`. */
const redoKey: Command = (state, dispatch, view) => {
  const review = reviewOf(state);
  const depth = history.redoDepth(state);
  return !!review && (review.keys.redo || isAt(review.undone.at(-1), state, depth) || depth === 0) && redoAcceptChange(state, dispatch, view);
};

/**
 * Review: the document shown against an earlier one, block by block, each block's change a `Change`
 * that `review.accept` keeps and `review.reject` puts back.
 *
 * Accepting moves the base, which is the review's own state, not the document: it is no step, and
 * prosemirror-history doesn't see it. So accepts have a history of their own, `review.undoAccept` and
 * `review.redoAccept`, as prosemirror-history's undo and redo, and ⌘Z and ⌘⇧Z go to it when an accept is
 * next: right after an accept, after taking one back when the one before it was made right before
 * it, or when the document's own undo or redo has come back to where it was made (`Place`).
 * Otherwise they go to the document's history, and to the accepts' once the document's has
 * nothing left. An accept is never taken back ahead of an edit made after
 * it, nor made again ahead of an edit undone before it.
 */
export function review(): Extension {
  return [
    plugin.of(
      new Plugin<Shown | null>({
        key,
        state: { init: () => null, apply: (tr, prev, _old, state) => shownAfter(prev, tr, state) },
        props: { decorations: (state) => key.getState(state)?.decorations ?? null },
      }),
    ),
    // Asked before the history's own handler.
    Prec.high([undo.handler.of(undoKey), redo.handler.of(redoKey)]),
  ];
}

/** Show the current document as changes from `before`: a node, its JSON or HTML, in the editor's schema. */
function showReview(before: Content): Command {
  return (state, dispatch) => {
    if (!key.get(state)) return false;
    dispatch?.(StateEffect.add(state.tr, setBase.of(parseContent(state.schema, before))));
    return true;
  };
}

/** Stop showing the review. The document stays as it is. */
const hideReview: Command = (state, dispatch) => {
  if (!reviewOf(state)) return false;
  dispatch?.(StateEffect.add(state.tr, setBase.of(null)));
  return true;
};

/** The base a review compares against, or null when none is shown. */
export const reviewBaseOf = (state: EditorState): Node | null => reviewOf(state)?.base ?? null;

/** Show the current document as changes from `before`: a node, its JSON or HTML, in the editor's schema. */
review.show = showReview;

/** Stop showing the review. The document stays as it is. */
review.hide = hideReview;

/**
 * Take back the last accept of the review shown: its change shows again. The document doesn't
 * change. Accepts have a history of their own, apart from the document's (see `review`).
 */
review.undoAccept = undoAcceptChange;

/** Accept again what `review.undoAccept` took back, until an edit is made. */
review.redoAccept = redoAcceptChange;

/**
 * Accept every change, suggestions and reviewed blocks alike, as one transaction: the suggestions'
 * edit, with the blocks' accept on top of it. Undo takes the blocks back first (`review.undoAccept`), then
 * the suggestions.
 */
review.acceptAll = acceptAllChanges;

/**
 * Accept a change: a suggestion is made (its insertion stays, its deletion goes), and a reviewed
 * block's change is taken into the base, so it no longer shows. Undo takes it back. Accepting a
 * suggestion edits the document, so it applies only in the `"edit"` mode; a reviewed block is
 * accepted in any.
 */
review.accept = acceptChange;

/**
 * Reject a change: a suggestion is dropped (its insertion goes, its deletion stays, its format is
 * undone), and a reviewed block goes back to how it was in the base. One undoable step. Either is
 * an edit, so it applies only in the `"edit"` mode.
 */
review.reject = rejectChange;

/** Reject every change, suggestions and reviewed blocks alike, as one undoable step. */
review.rejectAll = rejectAllChanges;

/**
 * The changes in the document, from both sources, in document order. A reader the same while each
 * change is: `useEditorState(review.changesOf)` re-renders a list only when one moves, comes or goes.
 */
review.changesOf = changesOf;

/** Whether a review against an earlier document is shown (`review.show`): a reader. */
review.isShown = (state: EditorState): boolean => reviewBaseOf(state) !== null;

/**
 * The change last moved to with `review.select`, while the cursor stays there, or the one the cursor
 * is in: a suggestion around it, then a reviewed block.
 */
review.currentChangeOf = currentChangeOf;

/** Select the next change from the current one, or from the cursor, wrapping around, as `review.select` does. */
review.next = goToChange(1);

/** Select the previous change from the current one, or from the cursor, wrapping around. */
review.previous = goToChange(-1);

/**
 * Make the change with `id` the current one and move to it, scrolled into view. A suggestion's
 * content is selected; for a reviewed block, the cursor goes to its start.
 */
review.select = selectChange;
