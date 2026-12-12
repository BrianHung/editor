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
  parseContent,
} from "@editor-components/core";
import { DOMSerializer, type Node } from "prosemirror-model";
import { type Command, type EditorState, Plugin, PluginKey, type Transaction } from "prosemirror-state";
import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";
import { changeId, diffRegion, type IndexedChange, type ReviewChange, type ReviewRange } from "./diff";

/** A review in progress: the document it compares against, and what changed since. */
export interface Review {
  /** The document as it was: the side a rejected change goes back to. */
  base: Node;
  /** The changes from `base` to the current document, in document order. */
  changes: readonly IndexedChange[];
  /** The change last moved to with `selectChange`, or the one the cursor is in. */
  current: string | null;
}

/** Compare against this document, or stop the review (null). */
const setBase = defineEffect<Node | null>();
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
 * A change after the edit, which only moved: by `grown` positions, and when it is named by its index
 * (a block added or removed), on by the `added` blocks.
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

function reviewAfter(prev: Review | null, tr: Transaction, state: EditorState): { review: Review | null; stale: ReadonlySet<string> | null } {
  const based = hasEffect(tr, setBase);
  let review = prev;
  // The ids drawn again, or null to draw every change.
  let stale: ReadonlySet<string> | null = null;
  if (prev && !based) {
    const rediffed = tr.docChanged ? rediff(prev, tr) : { changes: prev.changes, stale: new Set<string>() };
    review = { ...prev, changes: rediffed.changes };
    stale = rediffed.stale;
  }
  // Every effect, in order: a new base, then a change chosen in it, are both kept.
  let chosen: string | null | undefined;
  for (const effect of effectsIn(tr)) {
    if (effect.is(setBase)) {
      review = effect.value ? { base: effect.value, changes: diffAll(effect.value, tr.doc), current: null } : null;
      chosen = undefined;
    } else if (effect.is(setCurrent)) chosen = effect.value;
  }
  if (!review) return { review: null, stale: null };
  const { changes } = review;
  let current = chosen === undefined ? review.current : chosen;
  // The cursor moved here into a change makes it current; another peer's edit only maps the cursor.
  if (chosen === undefined && !based && tr.selectionSet && !isRemoteTransaction(tr, state))
    current = changes.find((c) => contains(c, tr.selection.head))?.id ?? null;
  if (current && !changes.some((c) => c.id === current)) current = null;
  if (prev && changes === prev.changes && current === prev.current) return { review: prev, stale };
  return { review: { base: review.base, changes, current }, stale };
}

/** Removed blocks and words, drawn from the base document with its schema, and not editable. */
function removed(review: Review, change: { before: ReviewRange }, inline: boolean) {
  return (view: EditorView) => {
    const { from, to } = change.before;
    // The view's own document, so it works in an iframe.
    const { ownerDocument } = view.dom;
    const el = ownerDocument.createElement(inline ? "span" : "div");
    const content = review.base.slice(from, to).content;
    el.append(DOMSerializer.fromSchema(review.base.type.schema).serializeFragment(content, { document: ownerDocument }));
    el.contentEditable = "false";
    return el;
  };
}

/** One change's decorations, each with the change's id in its spec. */
function decorate(review: Review, change: ReviewChange): Decoration[] {
  const spec = { change: change.id };
  const { from, to } = change.after;
  if (change.kind === "deleted") {
    const render = removed(review, change, false);
    const widget = (view: EditorView) => {
      const el = render(view);
      el.setAttribute("data-review", "deleted");
      el.setAttribute("data-review-id", change.id);
      return el;
    };
    return [Decoration.widget(from, widget, { ...spec, side: -1, key: change.id, ignoreSelection: true })];
  }
  const decos = [Decoration.node(from, to, { "data-review": change.kind, "data-review-id": change.id }, spec)];
  for (const text of change.text) {
    if (text.kind === "inserted") {
      decos.push(Decoration.inline(text.after.from, text.after.to, { "data-review-text": "inserted" }, spec));
      continue;
    }
    const render = removed(review, text, true);
    const widget = (view: EditorView) => {
      const el = render(view);
      el.setAttribute("data-review-text", "deleted");
      return el;
    };
    const words = review.base.textBetween(text.before.from, text.before.to);
    decos.push(Decoration.widget(text.after.from, widget, { ...spec, side: -1, key: `${change.id}@${text.after.from}:${words}`, ignoreSelection: true }));
  }
  return decos;
}

const decorateAll = (doc: Node, review: Review) =>
  DecorationSet.create(
    doc,
    review.changes.flatMap((change) => decorate(review, change)),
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
  const add = review.changes.filter((c) => !kept.has(c.id)).flatMap((change) => decorate(review, change));
  return set.remove(remove).add(tr.doc, add);
}

function applyTransaction(tr: Transaction, prev: Shown | null, state: EditorState): Shown | null {
  const { review, stale } = reviewAfter(prev?.review ?? null, tr, state);
  if (!review) return null;
  if (review === prev?.review) return tr.docChanged ? { review, decorations: prev.decorations.map(changedMapping(tr), tr.doc) } : prev;
  if (!prev || !stale || review.base !== prev.review.base) return { review, decorations: decorateAll(tr.doc, review) };
  return { review, decorations: redecorate(prev, review, stale, tr) };
}

/**
 * Review: the current document shown against an earlier one, block by block. Start one with
 * `showReview(before)`; each block's change is a `Change` of `source: "diff"` (`changesOf`), kept or
 * put back with `acceptChange` and `rejectChange`. Inserted and changed blocks get `data-review`, added words
 * `data-review-text="inserted"`; removed blocks and words are shown in place as widgets that
 * can't be edited. Every node gets `data-review-id` with its change's id. While a review is open, an
 * edit diffs and draws again only the blocks it touched.
 */
export function defineReview(): Extension {
  return definePlugin(
    new Plugin<Shown | null>({
      key,
      state: { init: () => null, apply: (tr, prev, _old, state) => applyTransaction(tr, prev, state) },
      props: { decorations: (state) => key.getState(state)?.decorations ?? null },
    }),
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

/** Reject a block's change: put it, or its text, back as it was in the base. One undoable step. */
export function rejectDiff(id: string): Command {
  return (state, dispatch) => {
    const found = diffChangeById(state, id);
    if (!found) return false;
    const { review, change } = found;
    dispatch?.(state.tr.replace(change.after.from, change.after.to, review.base.slice(change.before.from, change.before.to)));
    return true;
  };
}

/** Accept a block's change: take it into the base, so it no longer shows. The document doesn't change. */
export function acceptDiff(id: string): Command {
  return (state, dispatch) => {
    const found = diffChangeById(state, id);
    if (!found) return false;
    const { review, change } = found;
    const base = review.base.replace(change.before.from, change.before.to, state.doc.slice(change.after.from, change.after.to));
    dispatch?.(addEffects(state.tr, setBase.of(base)));
    return true;
  };
}

/** Reject every block's change, as one undoable step. */
export const rejectDiffs: Command = (state, dispatch) => {
  const review = reviewOf(state);
  if (!review?.changes.length) return false;
  if (dispatch) {
    const tr = state.tr;
    // From the end, so the positions of the changes before each are untouched.
    for (const change of [...review.changes].reverse()) {
      tr.replace(change.after.from, change.after.to, review.base.slice(change.before.from, change.before.to));
    }
    dispatch(tr);
  }
  return true;
};

/** Accept every block's change: the current document becomes the base. */
export const acceptDiffs: Command = (state, dispatch) => {
  const review = reviewOf(state);
  if (!review?.changes.length) return false;
  dispatch?.(addEffects(state.tr, setBase.of(state.doc)));
  return true;
};
