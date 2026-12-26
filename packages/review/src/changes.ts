import { Command, StateEffect, modeOf, type Reader } from "@editor-components/core";
import { history } from "@editor-components/extensions/history";
import { type EditorState, Selection, TextSelection, type Transaction } from "prosemirror-state";
import { reviewOf, withCurrent, placed } from "./state";
import { acceptSuggestion, acceptSuggestions, rejectSuggestion, rejectSuggestions, suggestionsIn } from "./suggest";
import type { Node } from "prosemirror-model";
import { Transform } from "prosemirror-transform";
import type { ReviewRange } from "./diff";

const diffChangeById = (state: EditorState, id: string) => {
  const review = reviewOf(state);
  const change = review?.changes.find((c) => c.id === id);
  return review && change ? { review, change } : null;
};

// Rejecting puts the base's content back, an edit, which only the `"edit"` mode makes.
const editing = (state: EditorState) => modeOf(state) === "edit";

/** Reject a block's change: put it, or its text, back as it was in the base. One undoable step. */
function rejectDiff(id: string): Command {
  return (state, dispatch) => {
    const found = diffChangeById(state, id);
    if (!found || !editing(state)) return false;
    const { review, change } = found;
    dispatch?.(history.isolate(state.tr.replace(change.after.from, change.after.to, review.base.slice(change.before.from, change.before.to))));
    return true;
  };
}

/**
 * A transaction moving the review's base to `to`, the history of accepts recording it. The document
 * doesn't change, so every mode lets it through, and nothing goes to other peers. The document's
 * history is closed, so an edit after it is undone on its own.
 */
const acceptInto = (state: EditorState, to: Node) => history.isolate(StateEffect.add(state.tr, placed(state, { to })));

/** Accept a block's change: take it into the base, so it no longer shows. The document doesn't change. Undo takes it back. */
function acceptDiff(id: string): Command {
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
const rejectDiffs: Command = (state, dispatch) => {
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
const acceptDiffs: Command = (state, dispatch) => {
  const review = reviewOf(state);
  if (!review?.changes.length) return false;
  dispatch?.(acceptInto(state, state.doc));
  return true;
};

/**
 * A change to review, from either source: a suggestion recorded as it was made
 * (`suggestions`, `suggestions.propose`), or a block changed since the document a review compares
 * against (`review`, `review.show`). Both are accepted, rejected and stepped through the same way.
 */
export interface Change {
  id: string;
  /**
   * What it does: puts content in, takes it out, replaces content (text typed over, a reviewed
   * block that changed), or only formats it (a mark, an attribute or a block's type suggested).
   */
  kind: "insert" | "delete" | "replace" | "format";
  /** Where it is in the current document; a deleted block is a point where it was. */
  from: number;
  to: number;
  source: "suggestion" | "diff";
}

const DIFFED = { inserted: "insert", deleted: "delete", changed: "replace" } as const;

/** Each state's changes, worked out once however many readers ask. */
const known = new WeakMap<EditorState, readonly Change[]>();

const sameChanges = (a: readonly Change[], b: readonly Change[]) =>
  a === b || (a.length === b.length && a.every((c, i) => c.id === b[i]?.id && c.kind === b[i]?.kind && c.from === b[i]?.from && c.to === b[i]?.to));

/** The changes in the document, a reader the same while each change is. */
export const changesOf: Reader<readonly Change[]> = Object.assign(readChanges, { equal: sameChanges });

function readChanges(state: EditorState): readonly Change[] {
  const cached = known.get(state);
  if (cached) return cached;
  const suggested = suggestionsIn(state).map((suggestion): Change => ({ ...suggestion, source: "suggestion" }));
  const diffed = (reviewOf(state)?.changes ?? []).map(
    ({ id, kind, after }): Change => ({ id, kind: DIFFED[kind], from: after.from, to: after.to, source: "diff" }),
  );
  const changes = [...suggested, ...diffed].sort((a, b) => a.from - b.from);
  known.set(state, changes);
  return changes;
}

/** The current change, a reader the same while it is. */
export const currentChangeOf: Reader<Change | null> = Object.assign(readCurrentChange, {
  equal: (a: Change | null, b: Change | null) => a === b || (!!a && !!b && sameChanges([a], [b])),
});

function readCurrentChange(state: EditorState): Change | null {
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
  const run = Command.sequence(ifApplies(suggestions), ifApplies(diffs));
  return (state, dispatch, view) => {
    if (!suggestions(state, undefined, view) && !diffs(state, undefined, view)) return false;
    // The history closed again, as each command closes it: `sequence` keeps no history meta.
    return run(state, dispatch && ((tr) => dispatch(history.isolate(tr))), view);
  };
}

const changeById = (state: EditorState, id: string) => changesOf(state).find((c) => c.id === id);

export const acceptChange =
  (id: string): Command =>
  (state, dispatch, view) => {
    const change = changeById(state, id);
    if (!change) return false;
    return (change.source === "suggestion" ? acceptSuggestion(id) : acceptDiff(id))(state, dispatch, view);
  };

export const rejectChange =
  (id: string): Command =>
  (state, dispatch, view) => {
    const change = changeById(state, id);
    if (!change) return false;
    return (change.source === "suggestion" ? rejectSuggestion(id) : rejectDiff(id))(state, dispatch, view);
  };

export const acceptAllChanges: Command = both(acceptSuggestions, acceptDiffs);

export const rejectAllChanges: Command = both(rejectSuggestions, rejectDiffs);

export const selectChange =
  (id: string): Command =>
  (state, dispatch) => {
    const change = changeById(state, id);
    if (!change) return false;
    dispatch?.(moveTo(state, change));
    return true;
  };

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
