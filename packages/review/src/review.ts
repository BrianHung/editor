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
  /** The accepts undo takes back, the last first. */
  done: readonly Accepted[];
  /** The accepts redo makes again, the last undone first. */
  undone: readonly Accepted[];
}

/**
 * An accept, as undo or redo keeps it: the base on the other side of it, and the depth of
 * prosemirror-history's stack (`undoDepth` for an accept, `redoDepth` for one undone) when it was
 * made. The review keeps them in its own state, as prosemirror-history keeps its events, since the
 * document doesn't change: ⌘Z takes back an accept when the document's history is where it was
 * then, so accepts and edits undo in the order they were made.
 */
interface Accepted {
  base: Node;
  depth: number;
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
const reviewFrom = (base: Node, doc: Node, done: readonly Accepted[] = [], undone: readonly Accepted[] = []): Review => ({
  base,
  changes: diffAll(base, doc),
  current: null,
  chosen: false,
  done,
  undone,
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
 * again. A local edit of the person's own, as prosemirror-history records one, ends what redo can
 * accept again, as it ends the document's redo.
 */
function afterEdit(prev: Review, tr: Transaction, state: EditorState): { review: Review; stale: ReadonlySet<string> } {
  if (!tr.docChanged) return { review: prev, stale: new Set() };
  const { changes, stale } = rediff(prev, tr);
  const root: Transaction = tr.getMeta("appendedTransaction") ?? tr;
  const recorded = root.getMeta("addToHistory") !== false && !isHistoryTransaction(root) && !isRemoteTransaction(tr, state);
  return { review: { ...prev, changes, undone: recorded && prev.undone.length ? [] : prev.undone }, stale };
}

/** The review with its base moved, by an accept or through the accepts' history; `old` is the state before. */
function moved(review: Review, move: { to: Node } | "undo" | "redo", doc: Node, old: EditorState): Review {
  const { base, done, undone } = review;
  if (move === "undo") {
    const last = done.at(-1);
    return last ? reviewFrom(last.base, doc, done.slice(0, -1), [...undone, { base, depth: redoDepth(old) }]) : review;
  }
  if (move === "redo") {
    const last = undone.at(-1);
    return last ? reviewFrom(last.base, doc, [...done, { base, depth: undoDepth(old) }], undone.slice(0, -1)) : review;
  }
  return reviewFrom(move.to, doc, [...done, { base, depth: undoDepth(old) }], []);
}

/**
 * The review after `tr`'s effects, read in order: each base set starts a new review (or ends it),
 * each move of the base diffs again from the new one, and the change chosen last, if one is, is
 * the current one (`undefined` when none is chosen).
 */
function afterEffects(review: Review | null, tr: Transaction, old: EditorState): { review: Review | null; chosen: string | null | undefined } {
  let chosen: string | null | undefined;
  for (const effect of effectsIn(tr)) {
    if (effect.is(setBase)) {
      review = effect.value ? reviewFrom(effect.value, tr.doc) : null;
      chosen = undefined;
    } else if (effect.is(moveBase)) {
      if (review) review = moved(review, effect.value, tr.doc, old);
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

/** `accepts` with `by` fewer of the document's events below each, none below the history's bottom. */
const lowered = (accepts: readonly Accepted[], by: number): readonly Accepted[] =>
  by > 0 ? accepts.map((a) => ({ base: a.base, depth: Math.max(0, a.depth - by) })) : accepts;

/**
 * The review with its accepts' depths kept in step with prosemirror-history's stacks after `tr`, where
 * they shrank by more than `tr` took off their top: the history cutting its oldest events once it
 * is 20 past its `depth`, or a collaboration rebase dropping a local event a peer's change undid.
 * The history is read after `tr` from `state`, which has it: the review's plugin comes after it.
 */
function inStep(review: Review, tr: Transaction, old: EditorState, state: EditorState): Review {
  const [d0, d1, r0, r1] = [undoDepth(old), undoDepth(state), redoDepth(old), redoDepth(state)];
  let done = 0;
  let undone = 0;
  if (isHistoryTransaction(tr)) {
    // An undo moves one event to the redo stack, a redo one back; past the stack's depth, the oldest go.
    if (d1 < d0) undone = r0 + 1 - r1;
    else done = d0 + 1 - d1;
  } else if (tr.getMeta("rebased") !== undefined) {
    // Dropped events: lowering every accept by as many keeps none ahead of an edit made after it.
    done = d0 - d1;
    undone = r0 - r1;
  } else if (d1 < d0) {
    // A recorded edit adds one event; the cut makes room for it.
    done = d0 + 1 - d1;
  }
  if (done <= 0 && undone <= 0) return review;
  return { ...review, done: lowered(review.done, done), undone: lowered(review.undone, undone) };
}

/**
 * The review after `tr`, and the ids of its changes to draw again: null to draw every one, when
 * the review is new or its base moved.
 */
function reviewAfter(prev: Review | null, tr: Transaction, old: EditorState, state: EditorState): { review: Review | null; stale: ReadonlySet<string> | null } {
  prev = prev && inStep(prev, tr, old, state);
  const kept = prev && !hasEffect(tr, setBase) && !hasEffect(tr, moveBase) ? afterEdit(prev, tr, state) : null;
  const { review, chosen } = afterEffects(kept?.review ?? prev, tr, old);
  if (!review) return { review: null, stale: null };
  const stale = kept?.stale ?? null;
  const current = currentAfter(review, chosen, tr, state);
  if (
    prev &&
    review.changes === prev.changes &&
    review.done === prev.done &&
    review.undone === prev.undone &&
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
function shownAfter(prev: Shown | null, tr: Transaction, old: EditorState, state: EditorState): Shown | null {
  const { review, stale } = reviewAfter(prev?.review ?? null, tr, old, state);
  if (!review) return null;
  if (!prev || !stale) return { review, decorations: decorateAll(tr.doc, review) };
  if (review === prev.review && !tr.docChanged) return prev;
  return { review, decorations: redecorate(prev, review, stale, tr) };
}

/** ⌘Z: take back the last accept, when the document's history is where it was then (`Accepted`). */
const undoAccept: Command = (state, dispatch) => {
  const last = reviewOf(state)?.done.at(-1);
  if (!last || last.depth !== undoDepth(state)) return false;
  dispatch?.(closeHistory(addEffects(state.tr, moveBase.of("undo"))));
  return true;
};

/** ⌘⇧Z: accept again what undo took back, when the document's redo is where it was then. */
const redoAccept: Command = (state, dispatch) => {
  const last = reviewOf(state)?.undone.at(-1);
  if (!last || last.depth !== redoDepth(state)) return false;
  dispatch?.(closeHistory(addEffects(state.tr, moveBase.of("redo"))));
  return true;
};

/**
 * Review: the document shown against an earlier one, block by block, each block's change a `Change`
 * that `acceptChange` keeps and `rejectChange` puts back. Undo and redo take back and make again
 * the accepts of the review shown, in turn with the document's edits.
 */
export function defineReview(): Extension {
  return union(
    // After the history's plugin, so the state it is applied in has the history after the transaction (`inStep`).
    withPriority(
      definePlugin(
        new Plugin<Shown | null>({
          key,
          state: { init: () => null, apply: (tr, prev, old, state) => shownAfter(prev, tr, old, state) },
          props: { decorations: (state) => key.getState(state)?.decorations ?? null },
        }),
      ),
      Priority.lowest,
    ),
    // Asked before the history's own handler.
    withPriority(union(undo.handler(undoAccept), redo.handler(redoAccept)), Priority.high),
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
      dispatch(acceptInto(state, review.base.replace(change.before.from, change.before.to, state.doc.slice(change.after.from, change.after.to))));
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
