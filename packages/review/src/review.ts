import {
  addEffects,
  type Content,
  changedMapping,
  changedRanges,
  defineEffect,
  definePlugin,
  effectOf,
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

/**
 * The changes after an edit, diffing again only the top-level blocks it wrote, widened to the
 * changes it touched: the blocks before them are the same, and the ones after only moved. Where
 * the edit is is `changedRanges`, so a binding that replaces the whole document (y-prosemirror) is
 * narrowed to what it changed rather than diffed whole.
 */
function rediff(prev: Review, tr: Transaction): Rediffed {
  const ranges = changedRanges([tr]);
  const { doc, before } = tr;
  if (!ranges.length) return { changes: prev.changes, stale: new Set() };
  const delta = doc.content.size - before.content.size;
  // The blocks around the edit, in the new document; their start is where it is in the old one too.
  const $from = doc.resolve(Math.min(...ranges.map((r) => r.from)));
  const $to = doc.resolve(Math.max(...ranges.map((r) => r.to)));
  let start = $from.posAtIndex($from.index(0), 0);
  let end = $to.posAtIndex($to.indexAfter(0), 0) - delta;
  // Widened, in the old document, to every change it touches: a deleted block beside it may pair with a block it added.
  const touches = (c: ReviewChange) => c.after.from <= end && c.after.to >= start;
  for (let widened = true; widened; ) {
    widened = false;
    for (const c of prev.changes) {
      if (!touches(c) || (c.after.from >= start && c.after.to <= end)) continue;
      start = Math.min(start, c.after.from);
      end = Math.max(end, c.after.to);
      widened = true;
    }
  }
  const head: IndexedChange[] = [];
  const tail: IndexedChange[] = [];
  const stale = new Set<string>();
  // How far the base is ahead of the old document, at `start` and at `end`.
  let shiftStart = 0;
  let shiftEnd = 0;
  for (const c of prev.changes) {
    const shift = c.before.to - c.before.from - (c.after.to - c.after.from);
    if (touches(c)) {
      stale.add(c.id);
      shiftEnd += shift;
    } else if (c.after.to < start) {
      head.push(c);
      shiftStart += shift;
      shiftEnd += shift;
    } else tail.push(c);
  }
  const { base } = prev;
  const $baseStart = base.resolve(start + shiftStart);
  const $baseEnd = base.resolve(end + shiftEnd);
  const $start = doc.resolve(start);
  const $end = doc.resolve(end + delta);
  const region = diffRegion(base, doc, {
    a: [$baseStart.index(0), $baseEnd.index(0)],
    b: [$start.index(0), $end.index(0)],
    aPos: start + shiftStart,
    bPos: start,
  });
  // The changes after the edit only moved; one named by its index moves on by the blocks the edit added or took away.
  const added = doc.childCount - before.childCount;
  const moved = tail.map((c): IndexedChange => {
    const index = c.index && ([c.index[0], c.index[1] + added] as const);
    const id = index ? changeId(c.kind, null, index) : c.id;
    if (id !== c.id) stale.add(c.id);
    const after = { from: c.after.from + delta, to: c.after.to + delta };
    const text = c.text.map((t) => ({ ...t, after: { from: t.after.from + delta, to: t.after.to + delta } }));
    return { ...c, id, index, after, text };
  });
  return { changes: [...head, ...region, ...moved], stale };
}

function next(prev: Review | null, tr: Transaction, state: EditorState): { review: Review | null; stale: ReadonlySet<string> | null } {
  const base = effectOf(tr, setBase);
  if (base !== undefined) return { review: base ? { base, changes: diffAll(base, tr.doc), current: null } : null, stale: null };
  if (!prev) return { review: null, stale: null };
  const { changes, stale } = tr.docChanged ? rediff(prev, tr) : { changes: prev.changes, stale: new Set<string>() };
  const chosen = effectOf(tr, setCurrent);
  let current = chosen === undefined ? prev.current : chosen;
  // The cursor moved here into a change makes it current; another peer's edit only maps the cursor.
  if (chosen === undefined && tr.selectionSet && !isRemoteTransaction(tr, state)) current = changes.find((c) => contains(c, tr.selection.head))?.id ?? null;
  if (current && !changes.some((c) => c.id === current)) current = null;
  const review = changes === prev.changes && current === prev.current ? prev : { base: prev.base, changes, current };
  return { review, stale };
}

/** Removed blocks and words, drawn from the base document with its schema, and not editable. */
function removed(review: Review, change: { before: ReviewRange }, inline: boolean) {
  return (view: EditorView) => {
    const { from, to } = change.before;
    // The view's own document, so it works in an iframe.
    const document = view.dom.ownerDocument;
    const el = document.createElement(inline ? "span" : "div");
    const content = review.base.slice(from, to).content;
    el.append(DOMSerializer.fromSchema(review.base.type.schema).serializeFragment(content, { document }));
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

function apply(tr: Transaction, prev: Shown | null, state: EditorState): Shown | null {
  const { review, stale } = next(prev?.review ?? null, tr, state);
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
      state: { init: () => null, apply: (tr, prev, _old, state) => apply(tr, prev, state) },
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

const find = (state: EditorState, id: string) => {
  const review = reviewOf(state);
  const change = review?.changes.find((c) => c.id === id);
  return review && change ? { review, change } : null;
};

/** Reject a block's change: put it, or its text, back as it was in the base. One undoable step. */
export function rejectDiff(id: string): Command {
  return (state, dispatch) => {
    const found = find(state, id);
    if (!found) return false;
    const { review, change } = found;
    dispatch?.(state.tr.replace(change.after.from, change.after.to, review.base.slice(change.before.from, change.before.to)));
    return true;
  };
}

/** Accept a block's change: take it into the base, so it no longer shows. The document doesn't change. */
export function acceptDiff(id: string): Command {
  return (state, dispatch) => {
    const found = find(state, id);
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
