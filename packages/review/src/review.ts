import { type Command, type Content, Effect, type Extension, parseContent, plugins, Prec, redo, undo, union } from "@editor-components/core";
import { isRemoteTransaction } from "@editor-components/core/binding";
import { changedMapping, effectsIn, isUndoRedo, skipsHistory } from "@editor-components/core/internal";

import { history } from "@editor-components/extensions/history";
import type { Node } from "prosemirror-model";
import { type EditorState, Plugin, PluginKey, type Transaction } from "prosemirror-state";
import type { DecorationSet } from "prosemirror-view";
import { diffRegion, type IndexedChange, type ReviewChange } from "./diff";
import { decorate, decorateAll } from "./draw";
import { rediff } from "./rediff";
import { acceptAllChanges, acceptChange, rejectChange, rejectAllChanges, changesOf, currentChangeOf, goToChange, selectChange } from "./changes";

/** A review in progress: the document it compares against, and what changed since. */
export interface Review {
  /** The document as it was: the side a rejected change goes back to. */
  base: Node;
  /** The changes from `base` to the current document, in document order. */
  changes: readonly IndexedChange[];
  /** The change last moved to with `review.select`, or the one the cursor is in. */
  current: string | null;
  /** Whether `current` was moved to, and the cursor hasn't moved since: then it wins over a suggestion at the cursor. */
  chosen: boolean;
  /** The accepts `review.undoAccept` takes back, the last last. */
  done: readonly Accepted[];
  /** The accepts `review.redoAccept` makes again, the last undone last. */
  undone: readonly Accepted[];
  /**
   * Whether ⌘Z goes to `review.undoAccept`, and ⌘⇧Z to `review.redoAccept`: the accept they would take back or
   * make again is next to where the review is, with no edit of the document's between.
   */
  keys: Keys;
}

/** Where ⌘Z and ⌘⇧Z go: to the accepts' history (true) or the document's. */
interface Keys {
  undo: boolean;
  redo: boolean;
}

const toDocument: Keys = { undo: false, redo: false };

/**
 * Where the document was when an accept was made or taken back: the document, and the depth of the
 * document's history ⌘Z (for an accept made) or ⌘⇧Z (for one taken back) would go down next.
 * Back at the same place, by the document's own undo or redo, the accept is next again.
 */
interface Place {
  doc: Node;
  depth: number;
}

/**
 * An accept, as the review's own history keeps it: the base on the other side of it, where the
 * document was then (`Place`), and whether it was made right after the accept before it, with no
 * edit between, so undoing one goes on to the other.
 */
interface Accepted {
  base: Node;
  follows: boolean;
  at: Place;
}

/** How an accept moves the base: to a document with an accepted change in it, or back or on through the accepts' history. */
type Move = { to: Node } | "undo" | "redo";

/** Compare against this document, or stop the review (null). */
const setBase = Effect.define<Node | null>({ name: "setBase" });
/** Move the base, with where the document's history was then, read before the move (`placed`). */
const moveBase = Effect.define<{ move: Move; doc: Node; undo: number; redo: number }>({ name: "moveBase" });

/** The effect moving the base in `state`: what it reads of the history is read here, so the plugins' order doesn't matter. */
export const placed = (state: EditorState, move: Move) => moveBase.of({ move, doc: state.doc, undo: history.undoDepth(state), redo: history.redoDepth(state) });

/** Whether `state` is back where `accepted` was made or taken back, its history at `depth`. */
const isAt = (accepted: Accepted | undefined, state: EditorState, depth: number) => !!accepted && accepted.at.depth === depth && accepted.at.doc.eq(state.doc);
/** Make a change current, by id, or none (null). */
const setCurrent = Effect.define<string | null>({ name: "setCurrent" });

const key = new PluginKey<Shown | null>("review");

/** The review shown in `state`, or null when there is none. */
export function reviewOf(state: EditorState): Review | null {
  return key.getState(state)?.review ?? null;
}

const contains = (change: ReviewChange, pos: number) => pos >= change.after.from && pos <= change.after.to;

/** Every change from `base` to `doc`. */
const diffAll = (base: Node, doc: Node) => diffRegion(base, doc, { a: [0, base.childCount], b: [0, doc.childCount], aPos: 0, bPos: 0 });

/** The review of `base` against `doc`, from scratch, with the accepts' history it has. */
const reviewFrom = (base: Node, doc: Node, history: Pick<Review, "done" | "undone" | "keys"> = { done: [], undone: [], keys: toDocument }): Review => ({
  base,
  changes: diffAll(base, doc),
  current: null,
  chosen: false,
  ...history,
});

/**
 * The review after `tr`'s edit, before its effects: rediffed where it wrote, with the ids to draw
 * again. An edit of the document's history (prosemirror-history's undo or redo) or a local edit it
 * records is now the last thing done, so ⌘Z and ⌘⇧Z go to the document; the edit also ends what
 * `review.redoAccept` can make again, as it ends the document's redo.
 */
function afterEdit(prev: Review, tr: Transaction, state: EditorState): { review: Review; stale: ReadonlySet<string> } {
  if (!tr.docChanged) return { review: prev, stale: new Set() };
  const { changes, stale } = rediff(prev, tr);
  return { review: { ...keptAfter(prev, tr, state), changes }, stale };
}

/** `review` after `tr`'s edit, for ⌘Z and ⌘⇧Z: as `afterEdit` says, apart from the changes. */
function keptAfter(review: Review, tr: Transaction, state: EditorState): Review {
  const root: Transaction = tr.getMeta("appendedTransaction") ?? tr;
  const history = isUndoRedo(root, state);
  const recorded = !history && !skipsHistory(root) && !isRemoteTransaction(tr, state);
  const keys = history || recorded ? toDocument : review.keys;
  return { ...review, keys, undone: recorded && review.undone.length ? [] : review.undone };
}

/**
 * The review with its base moved, by an accept or through the accepts' history, as
 * prosemirror-history moves an event from one stack to the other. Afterwards ⌘Z takes back the
 * accept just made or made again, and ⌘⇧Z makes again the one just taken back; each goes on to the
 * next accept only when that one `follows`.
 */
function moved(review: Review, { move, doc: at, undo, redo }: { move: Move; doc: Node; undo: number; redo: number }, doc: Node): Review {
  const { base, done, undone, keys } = review;
  if (move === "undo") {
    const last = done.at(-1);
    if (!last) return review;
    const history = { done: done.slice(0, -1), undone: [...undone, { base, follows: last.follows, at: { doc: at, depth: redo } }] };
    return reviewFrom(last.base, doc, { ...history, keys: { undo: last.follows, redo: true } });
  }
  if (move === "redo") {
    const last = undone.at(-1);
    if (!last) return review;
    const history = { done: [...done, { base, follows: last.follows, at: { doc: at, depth: undo } }], undone: undone.slice(0, -1) };
    return reviewFrom(last.base, doc, { ...history, keys: { undo: true, redo: !!history.undone.at(-1)?.follows } });
  }
  const accepted = { base, follows: keys.undo, at: { doc: at, depth: undo } };
  return reviewFrom(move.to, doc, { done: [...done, accepted], undone: [], keys: { undo: true, redo: false } });
}

/**
 * The review after `tr`'s effects, read in order: each base set starts a new review (or ends it),
 * each move of the base diffs again from the new one, and the change chosen last, if one is, is
 * the current one (`undefined` when none is chosen).
 */
function afterEffects(review: Review | null, tr: Transaction): { review: Review | null; chosen: string | null | undefined } {
  let chosen: string | null | undefined;
  for (const effect of effectsIn(tr)) {
    if (effect.is(setBase)) {
      review = effect.value ? reviewFrom(effect.value, tr.doc) : null;
      chosen = undefined;
    } else if (effect.is(moveBase)) {
      if (review) review = moved(review, effect.value, tr.doc);
    } else if (effect.is(setCurrent)) chosen = effect.value;
  }
  return { review, chosen };
}

/**
 * The current change after `tr`, and whether it was chosen: the one chosen, else the one the cursor
 * moved into here (another peer's edit only maps the cursor), else the one before, while it is
 * still a change.
 */
function currentAfter(review: Review, chosen: string | null | undefined, tr: Transaction, state: EditorState): Pick<Review, "current" | "chosen"> {
  let current = chosen === undefined ? review.current : chosen;
  let wasChosen = chosen === undefined ? review.chosen : chosen !== null;
  if (chosen === undefined && Effect.valuesOf(tr, setBase).length === 0 && tr.selectionSet && !isRemoteTransaction(tr, state)) {
    current = review.changes.find((c) => contains(c, tr.selection.head))?.id ?? null;
    wasChosen = false;
  }
  return current && review.changes.some((c) => c.id === current) ? { current, chosen: wasChosen } : { current: null, chosen: false };
}

/**
 * The review after `tr`, and the ids of its changes to draw again: null to draw every one, when
 * the review is new or its base moved.
 */
function reviewAfter(prev: Review | null, tr: Transaction, state: EditorState): { review: Review | null; stale: ReadonlySet<string> | null } {
  const moving = Effect.valuesOf(tr, moveBase).length > 0;
  const kept = prev && Effect.valuesOf(tr, setBase).length === 0 && !moving ? afterEdit(prev, tr, state) : null;
  // An accept with an edit (`review.acceptAll` making suggestions) doesn't follow the accept before.
  const start = prev && moving && tr.docChanged ? keptAfter(prev, tr, state) : prev;
  const { review, chosen } = afterEffects(kept?.review ?? start, tr);
  if (!review) return { review: null, stale: null };
  const stale = kept?.stale ?? null;
  const current = currentAfter(review, chosen, tr, state);
  if (
    prev &&
    review.changes === prev.changes &&
    review.done === prev.done &&
    review.undone === prev.undone &&
    review.keys === prev.keys &&
    current.current === prev.current &&
    current.chosen === prev.chosen
  ) {
    return { review: prev, stale };
  }
  return { review: { ...review, ...current }, stale };
}

/** A review and its decorations. */
interface Shown {
  review: Review;
  decorations: DecorationSet;
}

/**
 * The decorations after an edit: mapped (through `changedMapping`, so a whole-document replace keeps
 * them), with those of the changes the edit touched or renamed drawn again.
 */
function redecorate(prev: Shown, review: Review, stale: ReadonlySet<string>, tr: Transaction): DecorationSet {
  const set = prev.decorations.map(changedMapping(tr), tr.doc);
  if (!stale.size && review.changes === prev.review.changes) return set;
  const remove = set.find(undefined, undefined, (spec) => stale.has(spec.change));
  const kept = new Set(prev.review.changes.filter((c) => !stale.has(c.id)).map((c) => c.id));
  const add = review.changes.filter((c) => !kept.has(c.id)).flatMap((change) => decorate(review.base, change));
  return set.remove(remove).add(tr.doc, add);
}

/** The review shown after `tr`, with its decorations: drawn whole for a new review, else mapped and drawn again where it changed. */
function shownAfter(prev: Shown | null, tr: Transaction, state: EditorState): Shown | null {
  const { review, stale } = reviewAfter(prev?.review ?? null, tr, state);
  if (!review) return null;
  if (!prev || !stale) return { review, decorations: decorateAll(tr.doc, review.base, review.changes) };
  if (review === prev.review && !tr.docChanged) return prev;
  return { review, decorations: redecorate(prev, review, stale, tr) };
}

/**
 * Take back the last accept of the review shown: its change shows again. The document doesn't
 * change. Accepts have a history of their own, apart from the document's (see `review`).
 */
const undoAcceptChange: Command = (state, dispatch) => {
  if (!reviewOf(state)?.done.length) return false;
  dispatch?.(history.isolate(Effect.add(state.tr, placed(state, "undo"))));
  return true;
};

/** Accept again what `review.undoAccept` took back, until an edit is made. */
const redoAcceptChange: Command = (state, dispatch) => {
  if (!reviewOf(state)?.undone.length) return false;
  dispatch?.(history.isolate(Effect.add(state.tr, placed(state, "redo"))));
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
  return union(
    plugins.of(
      new Plugin<Shown | null>({
        key,
        state: { init: () => null, apply: (tr, prev, _old, state) => shownAfter(prev, tr, state) },
        props: { decorations: (state) => key.getState(state)?.decorations ?? null },
      }),
    ),
    // Asked before the history's own handler.
    Prec.high(union(undo.handlers.of(undoKey), redo.handlers.of(redoKey))),
  );
}

/** Show the current document as changes from `before`: a node, its JSON or HTML, in the editor's schema. */
function showReview(before: Content): Command {
  return (state, dispatch) => {
    if (!key.get(state)) return false;
    dispatch?.(Effect.add(state.tr, setBase.of(parseContent(state.schema, before))));
    return true;
  };
}

/** Stop showing the review. The document stays as it is. */
const hideReview: Command = (state, dispatch) => {
  if (!reviewOf(state)) return false;
  dispatch?.(Effect.add(state.tr, setBase.of(null)));
  return true;
};

/** The base a review compares against, or null when none is shown. */
export const reviewBaseOf = (state: EditorState): Node | null => reviewOf(state)?.base ?? null;

/** `tr`, making the review's change of `id` the current one. */
export const withCurrent = (tr: Transaction, id: string): Transaction => Effect.add(tr, setCurrent.of(id));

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

/** The changes in the document, from both sources, in document order. */
review.changesOf = changesOf;

/**
 * The change last moved to with `review.select`, while the cursor stays there, or the one the cursor
 * is in: a suggestion around it, then a reviewed block.
 */
review.currentChangeOf = currentChangeOf;

/**
 * Select the next change (`1`) or the previous one (`-1`) from the current one, or from the
 * cursor, wrapping around, as `review.select` does.
 */
review.goTo = goToChange;

/**
 * Make the change with `id` the current one and move to it, scrolled into view. A suggestion's
 * content is selected; for a reviewed block, the cursor goes to its start.
 */
review.select = selectChange;
