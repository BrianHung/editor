import { sequence } from "@editor-components/core";
import { closeHistory } from "prosemirror-history";
import { type Command, type EditorState, Selection, TextSelection, type Transaction } from "prosemirror-state";
import { acceptDiff, acceptDiffs, rejectDiff, rejectDiffs, reviewOf, withCurrent } from "./review";
import { acceptSuggestion, acceptSuggestions, rejectSuggestion, rejectSuggestions, suggestionsIn } from "./suggest";

/**
 * A change to review, from either source: a suggestion recorded as it was made
 * (`defineSuggestions`, `proposeEdit`), or a block changed since the document a review compares
 * against (`defineReview`, `showReview`). Both are accepted, rejected and stepped through the same way.
 */
export interface Change {
  id: string;
  /**
   * What it does: puts content in, takes it out, replaces a block's content (a reviewed block that
   * changed), or changes only marks or attributes (a suggested format).
   */
  kind: "insert" | "delete" | "replace" | "format";
  /** Where it is in the current document; a deleted block is a point where it was. */
  from: number;
  to: number;
  source: "suggestion" | "diff";
}

const SUGGESTED = { insertion: "insert", deletion: "delete", modification: "format" } as const;
const DIFFED = { inserted: "insert", deleted: "delete", changed: "replace" } as const;

/** Each state's changes, worked out once however many readers ask. */
const known = new WeakMap<EditorState, readonly Change[]>();

/** The changes in the document, from both sources, in document order. */
export function changesOf(state: EditorState): readonly Change[] {
  const cached = known.get(state);
  if (cached) return cached;
  const suggested = suggestionsIn(state).map(({ id, kind, from, to }): Change => ({ id, kind: SUGGESTED[kind], from, to, source: "suggestion" }));
  const diffed = (reviewOf(state)?.changes ?? []).map(
    ({ id, kind, after }): Change => ({ id, kind: DIFFED[kind], from: after.from, to: after.to, source: "diff" }),
  );
  const changes = [...suggested, ...diffed].sort((a, b) => a.from - b.from);
  known.set(state, changes);
  return changes;
}

/**
 * The change last moved to with `selectChange`, while the cursor stays there, or the one the cursor
 * is in: a suggestion around it, then a reviewed block.
 */
export function currentChangeOf(state: EditorState): Change | null {
  const changes = changesOf(state);
  const review = reviewOf(state);
  const diff = review?.current ? changes.find((c) => c.source === "diff" && c.id === review.current) : undefined;
  if (diff && review?.chosen) return diff;
  const head = state.selection.head;
  return changes.find((c) => c.source === "suggestion" && head >= c.from && head <= c.to) ?? diff ?? null;
}

/** `command` where it applies, and nothing where it doesn't: a step of a `sequence` that may have nothing to do. */
const ifApplies =
  (command: Command): Command =>
  (state, dispatch, view) => {
    command(state, dispatch, view);
    return true;
  };

/**
 * Both sources' command as one step, each where it applies: the second asked of the state the first
 * leaves, since rejecting every suggestion can leave nothing to reject in a review. Applies when
 * either does.
 */
function both(suggestions: Command, diffs: Command): Command {
  const run = sequence(ifApplies(suggestions), ifApplies(diffs));
  return (state, dispatch, view) => {
    if (!suggestions(state, undefined, view) && !diffs(state, undefined, view)) return false;
    // The history closed again, as each command closes it: `sequence` keeps no history meta.
    return run(state, dispatch && ((tr) => dispatch(closeHistory(tr))), view);
  };
}

const changeById = (state: EditorState, id: string) => changesOf(state).find((c) => c.id === id);

/**
 * Accept a change: a suggestion is made (its insertion stays, its deletion goes), and a reviewed
 * block's change is taken into the base, so it no longer shows. Undo takes it back. Accepting a
 * suggestion edits the document, so it applies only in the `"edit"` mode; a reviewed block is
 * accepted in any.
 */
export const acceptChange =
  (id: string): Command =>
  (state, dispatch, view) => {
    const change = changeById(state, id);
    if (!change) return false;
    return (change.source === "suggestion" ? acceptSuggestion(id) : acceptDiff(id))(state, dispatch, view);
  };

/**
 * Reject a change: a suggestion is dropped (its insertion goes, its deletion stays, its format is
 * undone), and a reviewed block goes back to how it was in the base. One undoable step. Either is
 * an edit, so it applies only in the `"edit"` mode.
 */
export const rejectChange =
  (id: string): Command =>
  (state, dispatch, view) => {
    const change = changeById(state, id);
    if (!change) return false;
    return (change.source === "suggestion" ? rejectSuggestion(id) : rejectDiff(id))(state, dispatch, view);
  };

/**
 * Accept every change, suggestions and reviewed blocks alike, as two transactions: the suggestions'
 * edit, then the blocks' accept, which is so the last thing done. Undo takes the blocks back, then
 * the suggestions, each step a state that was.
 */
export const acceptAllChanges: Command = (state, dispatch, view) => {
  if (!acceptSuggestions(state, undefined, view) && !acceptDiffs(state, undefined, view)) return false;
  if (!dispatch) return true;
  let next = state;
  ifApplies(acceptSuggestions)(
    state,
    (tr) => {
      next = state.apply(tr);
      dispatch(tr);
    },
    view,
  );
  // A view that dispatched has its own state now, with whatever its plugins appended.
  ifApplies(acceptDiffs)(view && view.state !== state ? view.state : next, dispatch, view);
  return true;
};

/** Reject every change, suggestions and reviewed blocks alike, as one undoable step. */
export const rejectAllChanges: Command = both(rejectSuggestions, rejectDiffs);

/**
 * Make the change with `id` the current one and move to it, scrolled into view. A suggestion's
 * content is selected; for a reviewed block, the cursor goes to its start.
 */
export const selectChange =
  (id: string): Command =>
  (state, dispatch) => {
    const change = changeById(state, id);
    if (!change) return false;
    dispatch?.(moveTo(state, change));
    return true;
  };

/**
 * Select the next change (`1`) or the previous one (`-1`) from the current one, or from the
 * cursor, wrapping around, as `selectChange` does.
 */
export const goToChange =
  (direction: 1 | -1): Command =>
  (state, dispatch) => {
    const changes = changesOf(state);
    if (!changes.length) return false;
    const current = currentChangeOf(state);
    const at = current ? changes.findIndex((c) => c.id === current.id) : -1;
    let to: number;
    if (at < 0) {
      // From the cursor: the first change after it, or the last before it.
      const { head } = state.selection;
      to = direction > 0 ? changes.findIndex((c) => c.from > head) : changes.map((c) => c.to < head).lastIndexOf(true);
      if (to < 0) to = direction > 0 ? 0 : changes.length - 1;
    } else to = (at + direction + changes.length) % changes.length;
    const change = changes[to];
    if (!change) return false;
    dispatch?.(moveTo(state, change));
    return true;
  };

/** A transaction moving to `change`, scrolled into view. */
function moveTo(state: EditorState, change: Change): Transaction {
  const { doc } = state;
  if (change.source === "diff") return withCurrent(state.tr.setSelection(Selection.near(doc.resolve(change.from))), change.id).scrollIntoView();
  return state.tr.setSelection(TextSelection.between(doc.resolve(change.from), doc.resolve(change.to))).scrollIntoView();
}
