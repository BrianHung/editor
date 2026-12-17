import { type Command, Effect, modeOf } from "@editor-components/core";
import { history } from "@editor-components/extensions/history";
import type { Node } from "prosemirror-model";
import type { EditorState } from "prosemirror-state";
import { Transform } from "prosemirror-transform";
import type { ReviewRange } from "./diff";
import { placed, reviewOf } from "./review";

const diffChangeById = (state: EditorState, id: string) => {
  const review = reviewOf(state);
  const change = review?.changes.find((c) => c.id === id);
  return review && change ? { review, change } : null;
};

// Rejecting puts the base's content back, an edit, which only the `"edit"` mode makes.
const editing = (state: EditorState) => modeOf(state) === "edit";

/** Reject a block's change: put it, or its text, back as it was in the base. One undoable step. */
export function rejectDiff(id: string): Command {
  return (state, dispatch) => {
    const found = diffChangeById(state, id);
    if (!found || !editing(state)) return false;
    const { review, change } = found;
    dispatch?.(history.isolate(state.tr.replace(change.after.from, change.after.to, review.base.slice(change.before.from, change.before.to)), "before"));
    return true;
  };
}

/**
 * A transaction moving the review's base to `to`, the history of accepts recording it. The document
 * doesn't change, so every mode lets it through, and nothing goes to other peers. The document's
 * history is closed, so an edit after it is undone on its own.
 */
const acceptInto = (state: EditorState, to: Node) => history.isolate(Effect.add(state.tr, placed(state, { to })), "before");

/** Accept a block's change: take it into the base, so it no longer shows. The document doesn't change. Undo takes it back. */
export function acceptDiff(id: string): Command {
  return (state, dispatch) => {
    const found = diffChangeById(state, id);
    if (!found) return false;
    if (dispatch) {
      const { review, change } = found;
      // A transform fits the content, as a deleted last block leaves the base an empty paragraph.
      const base = new Transform(review.base).replace(change.before.from, change.before.to, state.doc.slice(change.after.from, change.after.to)).doc;
      dispatch(acceptInto(state, base));
    }
    return true;
  };
}

/** Reject every block's change, as one undoable step. */
export const rejectDiffs: Command = (state, dispatch) => {
  const review = reviewOf(state);
  if (!review?.changes.length || !editing(state)) return false;
  if (dispatch) {
    // Changes that touch (a block deleted where one was added) go back in one replace, so none
    // empties a node the next refills.
    const runs: { before: ReviewRange; after: ReviewRange }[] = [];
    for (const { before, after } of review.changes) {
      const last = runs[runs.length - 1];
      if (last && after.from <= last.after.to) runs[runs.length - 1] = { before: { ...last.before, to: before.to }, after: { ...last.after, to: after.to } };
      else runs.push({ before, after });
    }
    const tr = state.tr;
    // From the end, so the positions of the changes before each are untouched.
    for (const { before, after } of runs.reverse()) tr.replace(after.from, after.to, review.base.slice(before.from, before.to));
    dispatch(tr);
  }
  return true;
};

/** Accept every block's change: the current document becomes the base. Undo takes it back. */
export const acceptDiffs: Command = (state, dispatch) => {
  const review = reviewOf(state);
  if (!review?.changes.length) return false;
  dispatch?.(acceptInto(state, state.doc));
  return true;
};
