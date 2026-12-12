import {
  addEffects,
  type Content,
  changedMapping,
  changedRanges,
  defineEffect,
  definePlugin,
  effectsIn,
  hasEffect,
  type Extension,
  isRemoteTransaction,
  modeOf,
  parseContent,
  Priority,
  redo,
  undo,
  union,
  withPriority,
} from "@editor-components/core";
import { closeHistory, isHistoryTransaction, redoDepth, undoDepth } from "prosemirror-history";
import { DOMSerializer, type Node } from "prosemirror-model";
import { type Command, type EditorState, Plugin, PluginKey, type Transaction } from "prosemirror-state";
import { Transform } from "prosemirror-transform";
import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";
import { changeId, diffRegion, type IndexedChange, type ReviewChange, type ReviewRange, type TextChange } from "./diff";

/** A review in progress: the document it compares against, and what changed since. */
export interface Review {
  /** The document as it was: the side a rejected change goes back to. */
  base: Node;
  /** The changes from `base` to the current document, in document order. */
  changes: readonly IndexedChange[];
  /** The change last moved to with `selectChange`, or the one the cursor is in. */
  current: string | null;
  /** Whether `current` was moved to, and the cursor hasn't moved since: then it wins over a suggestion at the cursor. */
  chosen: boolean;
  /** The accepts `undoAccept` takes back, the last last. */
  done: readonly Accepted[];
  /** The accepts `redoAccept` makes again, the last undone last. */
  undone: readonly Accepted[];
  /**
   * Whether ⌘Z goes to `undoAccept`, and ⌘⇧Z to `redoAccept`: the accept they would take back or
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
 * An accept, as the review's own history keeps it: the base on the other side of it, and whether it
 * was made right after the accept before it, with no edit between, so undoing one goes on to the
 * other.
 */
interface Accepted {
  base: Node;
  follows: boolean;
}

/** Compare against this document, or stop the review (null). */
const setBase = defineEffect<Node | null>();
/** Move the base: to a document with an accepted change in it, or back or on through the accepts' history. */
const moveBase = defineEffect<{ to: Node } | "undo" | "redo">();
/** Make a change current, by id, or none (null). */
const setCurrent = defineEffect<string | null>();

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

/**
 * The review after `tr`'s edit, before its effects: rediffed where it wrote, with the ids to draw
 * again. An edit of the document's history (prosemirror-history's undo or redo) or a local edit it
 * records is now the last thing done, so ⌘Z and ⌘⇧Z go to the document; the edit also ends what
 * `redoAccept` can make again, as it ends the document's redo.
 */
function afterEdit(prev: Review, tr: Transaction, state: EditorState): { review: Review; stale: ReadonlySet<string> } {
  if (!tr.docChanged) return { review: prev, stale: new Set() };
  const { changes, stale } = rediff(prev, tr);
  const root: Transaction = tr.getMeta("appendedTransaction") ?? tr;
  const history = isHistoryTransaction(root);
  const recorded = !history && root.getMeta("addToHistory") !== false && !isRemoteTransaction(tr, state);
  const keys = history || recorded ? toDocument : prev.keys;
  return { review: { ...prev, changes, keys, undone: recorded && prev.undone.length ? [] : prev.undone }, stale };
}

/**
 * The review with its base moved, by an accept or through the accepts' history, as
 * prosemirror-history moves an event from one stack to the other. Afterwards ⌘Z takes back the
 * accept just made or made again, and ⌘⇧Z makes again the one just taken back; each goes on to the
 * next accept only when that one `follows`.
 */
function moved(review: Review, move: { to: Node } | "undo" | "redo", doc: Node): Review {
  const { base, done, undone, keys } = review;
  if (move === "undo") {
    const last = done.at(-1);
    if (!last) return review;
    const history = { done: done.slice(0, -1), undone: [...undone, { base, follows: last.follows }] };
    return reviewFrom(last.base, doc, { ...history, keys: { undo: last.follows, redo: true } });
  }
  if (move === "redo") {
    const last = undone.at(-1);
    if (!last) return review;
    const history = { done: [...done, { base, follows: last.follows }], undone: undone.slice(0, -1) };
    return reviewFrom(last.base, doc, { ...history, keys: { undo: true, redo: !!history.undone.at(-1)?.follows } });
  }
  return reviewFrom(move.to, doc, { done: [...done, { base, follows: keys.undo }], undone: [], keys: { undo: true, redo: false } });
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
  if (chosen === undefined && !hasEffect(tr, setBase) && tr.selectionSet && !isRemoteTransaction(tr, state)) {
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
  const kept = prev && !hasEffect(tr, setBase) && !hasEffect(tr, moveBase) ? afterEdit(prev, tr, state) : null;
  const { review, chosen } = afterEffects(kept?.review ?? prev, tr);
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

const decorateAll = (doc: Node, review: Review) =>
  DecorationSet.create(
    doc,
    review.changes.flatMap((change) => decorate(review.base, change)),
  );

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
  if (!prev || !stale) return { review, decorations: decorateAll(tr.doc, review) };
  if (review === prev.review && !tr.docChanged) return prev;
  return { review, decorations: redecorate(prev, review, stale, tr) };
}

/**
 * Take back the last accept of the review shown: its change shows again. The document doesn't
 * change. Accepts have a history of their own, apart from the document's (see `defineReview`).
 */
export const undoAccept: Command = (state, dispatch) => {
  if (!reviewOf(state)?.done.length) return false;
  dispatch?.(closeHistory(addEffects(state.tr, moveBase.of("undo"))));
  return true;
};

/** Accept again what `undoAccept` took back, until an edit is made. */
export const redoAccept: Command = (state, dispatch) => {
  if (!reviewOf(state)?.undone.length) return false;
  dispatch?.(closeHistory(addEffects(state.tr, moveBase.of("redo"))));
  return true;
};

/**
 * ⌘Z: `undoAccept`, when the last accept is next to where the review is (`Review.keys`), or the
 * document has nothing left to undo, so that every accept is taken back at the end.
 */
const undoKey: Command = (state, dispatch, view) => {
  const review = reviewOf(state);
  return !!review && (review.keys.undo || undoDepth(state) === 0) && undoAccept(state, dispatch, view);
};

/** ⌘⇧Z: `redoAccept`, as ⌘Z goes to `undoAccept`. */
const redoKey: Command = (state, dispatch, view) => {
  const review = reviewOf(state);
  return !!review && (review.keys.redo || redoDepth(state) === 0) && redoAccept(state, dispatch, view);
};

/**
 * Review: the document shown against an earlier one, block by block, each block's change a `Change`
 * that `acceptChange` keeps and `rejectChange` puts back.
 *
 * Accepting moves the base, which is the review's own state, not the document: it is no step, and
 * prosemirror-history doesn't see it. So accepts have a history of their own, `undoAccept` and
 * `redoAccept`, as prosemirror-history's undo and redo, and ⌘Z and ⌘⇧Z go to it when an accept is
 * the last thing done there: right after an accept, or after taking one back when the one before
 * it was made right before it. Otherwise they go to the document's history, and to the accepts'
 * once the document's has nothing left. An accept is never taken back ahead of an edit made after
 * it, nor made again ahead of an edit undone before it.
 */
export function defineReview(): Extension {
  return union(
    definePlugin(
      new Plugin<Shown | null>({
        key,
        state: { init: () => null, apply: (tr, prev, _old, state) => shownAfter(prev, tr, state) },
        props: { decorations: (state) => key.getState(state)?.decorations ?? null },
      }),
    ),
    // Asked before the history's own handler.
    withPriority(union(undo.handler(undoKey), redo.handler(redoKey)), Priority.high),
  );
}

/** Show the current document as changes from `before`: a node, its JSON or HTML, in the editor's schema. */
export function showReview(before: Content): Command {
  return (state, dispatch) => {
    if (!key.get(state)) return false;
    dispatch?.(addEffects(state.tr, setBase.of(parseContent(state.schema, before))));
    return true;
  };
}

/** Stop showing the review. The document stays as it is. */
export const hideReview: Command = (state, dispatch) => {
  if (!reviewOf(state)) return false;
  dispatch?.(addEffects(state.tr, setBase.of(null)));
  return true;
};

/** The base a review compares against, or null when none is shown. */
export const reviewBaseOf = (state: EditorState): Node | null => reviewOf(state)?.base ?? null;

/** `tr`, making the review's change of `id` the current one. */
export const withCurrent = (tr: Transaction, id: string): Transaction => addEffects(tr, setCurrent.of(id));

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
    dispatch?.(state.tr.replace(change.after.from, change.after.to, review.base.slice(change.before.from, change.before.to)));
    return true;
  };
}

/**
 * A transaction moving the review's base to `to`, the history of accepts recording it. The document
 * doesn't change, so every mode lets it through, and nothing goes to other peers. The document's
 * history is closed, so an edit after it is undone on its own.
 */
const acceptInto = (state: EditorState, to: Node) => closeHistory(addEffects(state.tr, moveBase.of({ to })));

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
