import {
  type Command,
  type Content,
  StateEffect,
  type Extension,
  parseContent,
  plugin,
  Prec,
  redo,
  undo,
  union,
  changedMapping,
  effectsIn,
  skipsHistory,
  changedRanges,
} from "@editor-components/core";
import { isRemoteTransaction, isHistoryTransaction } from "@editor-components/core/binding";
import { history } from "@editor-components/extensions/history";
import { type Node, DOMSerializer } from "prosemirror-model";
import { type EditorState, Plugin, PluginKey, type Transaction } from "prosemirror-state";
import { DecorationSet, Decoration, type EditorView } from "prosemirror-view";
import { diffRegion, type IndexedChange, type ReviewChange, type ReviewRange, type TextChange, changeId } from "./diff";
import { acceptAllChanges, acceptChange, rejectChange, rejectAllChanges, changesOf, currentChangeOf, goToChange, selectChange } from "./changes";

// How a review is drawn: each change's decorations, from its base and the change.

/** A widget's `toDOM`: `base`'s content over `range`, drawn with its schema and not editable, with `attrs`. */
function drawRemoved(base: Node, range: ReviewRange, inline: boolean, attrs: Record<string, string>) {
  return (view: EditorView) => {
    // The view's own document, so it works in an iframe.
    const { ownerDocument } = view.dom;
    const el = ownerDocument.createElement(inline ? "span" : "div");
    const { content } = base.slice(range.from, range.to);
    el.append(DOMSerializer.fromSchema(base.type.schema).serializeFragment(content, { document: ownerDocument }));
    el.contentEditable = "false";
    for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value);
    return el;
  };
}

/**
 * A name for each of the base's blocks, by identity: the base a change is accepted into shares its
 * unchanged blocks with the one before, so a removed block keeps its name when its change is renamed.
 */
const blockNames = new WeakMap<Node, number>();
let named = 0;
function blockName(node: Node): number {
  let name = blockNames.get(node);
  if (name === undefined) blockNames.set(node, (name = ++named));
  return name;
}

/**
 * A removed block, as a widget where it was. Its key names the change and the base's block, since
 * an index-made id moves to another block when one before it is accepted: a widget is never kept
 * for a block it doesn't show.
 */
function removedBlock(base: Node, change: ReviewChange): Decoration {
  const attrs = { "data-review": "deleted", "data-review-id": change.id };
  const block = base.nodeAt(change.before.from);
  const key = `${change.id}@${block ? blockName(block) : 0}`;
  return Decoration.widget(change.after.from, drawRemoved(base, change.before, false, attrs), { change: change.id, side: -1, key, ignoreSelection: true });
}

/** A changed block's text: added words marked, removed ones as widgets keyed by what they show. */
function textDecoration(base: Node, change: ReviewChange, text: TextChange): Decoration {
  const spec = { change: change.id };
  if (text.kind === "inserted") return Decoration.inline(text.after.from, text.after.to, { "data-review-text": "inserted" }, spec);
  const words = base.textBetween(text.before.from, text.before.to);
  const key = `${change.id}@${text.after.from}:${words}`;
  return Decoration.widget(text.after.from, drawRemoved(base, text.before, true, { "data-review-text": "deleted" }), {
    ...spec,
    side: -1,
    key,
    ignoreSelection: true,
  });
}

/** One change's decorations, each with the change's id in its spec. */
function decorate(base: Node, change: ReviewChange): Decoration[] {
  if (change.kind === "deleted") return [removedBlock(base, change)];
  const block = Decoration.node(change.after.from, change.after.to, { "data-review": change.kind, "data-review-id": change.id }, { change: change.id });
  return [block, ...change.text.map((text) => textDecoration(base, change, text))];
}

/** Every change's decorations, over `doc`. */
const decorateAll = (doc: Node, base: Node, changes: readonly ReviewChange[]): DecorationSet =>
  DecorationSet.create(
    doc,
    changes.flatMap((change) => decorate(base, change)),
  );

/** The changes after an edit, and which of the old ones it touched (by id): those to draw again. */
interface Rediffed {
  changes: readonly IndexedChange[];
  stale: ReadonlySet<string>;
}

/** A range of the document before an edit, from the start of a top-level block to the end of one. */
interface Span {
  from: number;
  to: number;
}

/** Whether a change touches the span, its ends included. */
const touches = (change: ReviewChange, span: Span) => change.after.from <= span.to && change.after.to >= span.from;

/** How much longer the base is than the document over a change: what it adds to the base's lead past it. */
const lead = (change: ReviewChange) => change.before.to - change.before.from - (change.after.to - change.after.from);

/** How much longer the base is than the document after all of `changes`. */
const leadOf = (changes: readonly ReviewChange[]) => changes.reduce((sum, change) => sum + lead(change), 0);

/**
 * The top-level blocks an edit wrote, as a span of the document before it. Where the edit is comes
 * from `changedRanges`, so a binding that replaces the whole document (y-prosemirror) is narrowed to
 * what it changed. The blocks before the span start where they did, so its start needs no mapping;
 * its end moves by what the edit added.
 */
function editedSpan(tr: Transaction): Span | null {
  const ranges = changedRanges([tr]);
  if (!ranges.length) return null;
  const { doc } = tr;
  const $from = doc.resolve(Math.min(...ranges.map((r) => r.from)));
  const $to = doc.resolve(Math.max(...ranges.map((r) => r.to)));
  const grown = doc.content.size - tr.before.content.size;
  return { from: $from.posAtIndex($from.index(0), 0), to: $to.posAtIndex($to.indexAfter(0), 0) - grown };
}

/**
 * The span widened until no change crosses its ends: a deleted block beside the edit may pair with
 * a block it added, so the changes it touches are diffed again whole.
 */
function widen(span: Span, changes: readonly ReviewChange[]): Span {
  let { from, to } = span;
  for (let grew = true; grew; ) {
    grew = false;
    for (const change of changes) {
      if (!touches(change, { from, to }) || (change.after.from >= from && change.after.to <= to)) continue;
      from = Math.min(from, change.after.from);
      to = Math.max(to, change.after.to);
      grew = true;
    }
  }
  return { from, to };
}

/**
 * A change after the edit, which only moved: by `grown` positions, and when it is named by its
 * indexes (its blocks have no `id`), on in the document by the `added` blocks.
 */
function moveChange(change: IndexedChange, grown: number, added: number): IndexedChange {
  const index = change.index && ([change.index[0], change.index[1] + added] as const);
  const id = index ? changeId(change.kind, null, index) : change.id;
  const after = { from: change.after.from + grown, to: change.after.to + grown };
  const text = change.text.map((t) => ({ ...t, after: { from: t.after.from + grown, to: t.after.to + grown } }));
  return { ...change, id, index, after, text };
}

/**
 * The changes after an edit, as prosemirror-changeset's `addSteps` keeps its spans: the changes
 * before the blocks the edit wrote stay, those after it only move, and the blocks it wrote,
 * widened to the changes they touch, are diffed again against the matching blocks of the base.
 */
function rediff(prev: Review, tr: Transaction): Rediffed {
  const edited = editedSpan(tr);
  if (!edited) return { changes: prev.changes, stale: new Set() };
  const span = widen(edited, prev.changes);
  const before = prev.changes.filter((c) => c.after.to < span.from && !touches(c, span));
  const touched = prev.changes.filter((c) => touches(c, span));
  const after = prev.changes.filter((c) => c.after.to >= span.from && !touches(c, span));

  const { base } = prev;
  const { doc } = tr;
  const grown = doc.content.size - tr.before.content.size;
  // The span in the base: ahead of the document by what the changes before it (and in it) add.
  const baseFrom = span.from + leadOf(before);
  const baseTo = span.to + leadOf(before) + leadOf(touched);
  const region = diffRegion(base, doc, {
    a: [base.resolve(baseFrom).index(0), base.resolve(baseTo).index(0)],
    b: [doc.resolve(span.from).index(0), doc.resolve(span.to + grown).index(0)],
    aPos: baseFrom,
    bPos: span.from,
  });

  const added = doc.childCount - tr.before.childCount;
  const moved = after.map((c) => moveChange(c, grown, added));
  // Drawn again: what the edit touched, and what moved under a new name.
  const stale = new Set([...touched.map((c) => c.id), ...after.filter((c, i) => moved[i]?.id !== c.id).map((c) => c.id)]);
  return { changes: [...before, ...region, ...moved], stale };
}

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
const setBase = StateEffect.define<Node | null>({ name: "setBase" });
/** Move the base, with where the document's history was then, read before the move (`placed`). */
const moveBase = StateEffect.define<{ move: Move; doc: Node; undo: number; redo: number }>({ name: "moveBase" });

/** The effect moving the base in `state`: what it reads of the history is read here, so the plugins' order doesn't matter. */
export const placed = (state: EditorState, move: Move) => moveBase.of({ move, doc: state.doc, undo: history.undoDepth(state), redo: history.redoDepth(state) });

/** Whether `state` is back where `accepted` was made or taken back, its history at `depth`. */
const isAt = (accepted: Accepted | undefined, state: EditorState, depth: number) => !!accepted && accepted.at.depth === depth && accepted.at.doc.eq(state.doc);
/** Make a change current, by id, or none (null). */
const setCurrent = StateEffect.define<string | null>({ name: "setCurrent" });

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
  const history = isHistoryTransaction(root, state);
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
  if (chosen === undefined && StateEffect.valuesOf(tr, setBase).length === 0 && tr.selectionSet && !isRemoteTransaction(tr, state)) {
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
  const moving = StateEffect.valuesOf(tr, moveBase).length > 0;
  const kept = prev && StateEffect.valuesOf(tr, setBase).length === 0 && !moving ? afterEdit(prev, tr, state) : null;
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
  return union(
    plugin.of(
      new Plugin<Shown | null>({
        key,
        state: { init: () => null, apply: (tr, prev, _old, state) => shownAfter(prev, tr, state) },
        props: { decorations: (state) => key.getState(state)?.decorations ?? null },
      }),
    ),
    // Asked before the history's own handler.
    Prec.high(union(undo.handler.of(undoKey), redo.handler.of(redoKey))),
  );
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

/** `tr`, making the review's change of `id` the current one. */
export const withCurrent = (tr: Transaction, id: string): Transaction => StateEffect.add(tr, setCurrent.of(id));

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

/** Select the next change from the current one, or from the cursor, wrapping around, as `review.select` does. */
review.next = goToChange(1);

/** Select the previous change from the current one, or from the cursor, wrapping around. */
review.previous = goToChange(-1);

/**
 * Make the change with `id` the current one and move to it, scrolled into view. A suggestion's
 * content is selected; for a reviewed block, the cursor goes to its start.
 */
review.select = selectChange;
