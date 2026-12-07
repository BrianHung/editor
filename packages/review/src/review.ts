import { addEffects, type Content, defineEffect, definePlugin, effectOf, type Extension, isRemoteTransaction, parseContent } from "@editor-components/core";
import { DOMSerializer, type Node } from "prosemirror-model";
import { type Command, type EditorState, Plugin, PluginKey, Selection, type Transaction } from "prosemirror-state";
import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";
import { diffBlocks, type ReviewChange, type ReviewRange } from "./diff";

/** A review in progress: the document it compares against, and what changed since. */
export interface Review {
  /** The document as it was: the side a rejected change goes back to. */
  base: Node;
  /** The changes from `base` to the current document, in document order. */
  changes: readonly ReviewChange[];
  /** The change last moved to with `selectChange`, or the one the cursor is in. */
  current: string | null;
}

/** Compare against this document, or stop the review (null). */
const setBase = defineEffect<Node | null>();
/** Make a change current, by id, or none (null). */
const setCurrent = defineEffect<string | null>();

const key = new PluginKey<Shown | null>("review");

/** The review shown in `state`, or null when there is none. */
export function reviewState(state: EditorState): Review | null {
  return key.getState(state)?.review ?? null;
}

const contains = (change: ReviewChange, pos: number) => pos >= change.after.from && pos <= change.after.to;

function next(prev: Review | null, tr: Transaction, state: EditorState): Review | null {
  const base = effectOf(tr, setBase);
  if (base !== undefined) return base ? { base, changes: diffBlocks(base, tr.doc), current: null } : null;
  if (!prev) return null;
  const changes = tr.docChanged ? diffBlocks(prev.base, tr.doc) : prev.changes;
  const chosen = effectOf(tr, setCurrent);
  let current = chosen === undefined ? prev.current : chosen;
  // The cursor moved here into a change makes it current; another peer's edit only maps the cursor.
  if (chosen === undefined && tr.selectionSet && !isRemoteTransaction(tr, state)) current = changes.find((c) => contains(c, tr.selection.head))?.id ?? null;
  if (current && !changes.some((c) => c.id === current)) current = null;
  return changes === prev.changes && current === prev.current ? prev : { base: prev.base, changes, current };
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
 * The decorations after an edit: mapped, with those of the changes it made or altered drawn again. A
 * change is the same when it has the same id, kind and base range, sits where the edit mapped it, and
 * is the same block node; then its decorations map as they are.
 */
function redecorate(prev: Shown, review: Review, tr: Transaction): DecorationSet {
  const set = prev.decorations.map(tr.mapping, tr.doc);
  const before = tr.before;
  const old = new Map(prev.review.changes.map((change) => [change.id, change]));
  const stale: Decoration[] = [];
  const add: Decoration[] = [];
  const kept = new Set<string>();
  for (const change of review.changes) {
    const was = old.get(change.id);
    const from = was && tr.mapping.map(was.after.from, -1);
    const to = was && tr.mapping.map(was.after.to, 1);
    if (
      was &&
      was.kind === change.kind &&
      was.before.from === change.before.from &&
      was.before.to === change.before.to &&
      from === change.after.from &&
      to === change.after.to &&
      (change.kind === "deleted" || before.nodeAt(was.after.from) === tr.doc.nodeAt(change.after.from))
    )
      kept.add(change.id);
    else add.push(...decorate(review, change));
  }
  for (const change of prev.review.changes) {
    if (kept.has(change.id)) continue;
    const from = tr.mapping.map(change.after.from, -1);
    const to = tr.mapping.map(change.after.to, 1);
    stale.push(...set.find(from, to, (spec) => spec.change === change.id));
  }
  return set.remove(stale).add(tr.doc, add);
}

function apply(tr: Transaction, prev: Shown | null, state: EditorState): Shown | null {
  const review = next(prev?.review ?? null, tr, state);
  if (!review) return null;
  if (review === prev?.review) return prev;
  if (!prev || review.base !== prev.review.base) return { review, decorations: decorateAll(tr.doc, review) };
  return { review, decorations: review.changes === prev.review.changes && !tr.docChanged ? prev.decorations : redecorate(prev, review, tr) };
}

/**
 * Review: the current document shown against an earlier one, block by block. Start one with
 * `showReview(before)`. Inserted and changed blocks get `data-review`, added words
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
export function hideReview(): Command {
  return (state, dispatch) => {
    if (!reviewState(state)) return false;
    dispatch?.(addEffects(state.tr, setBase.of(null)));
    return true;
  };
}

const find = (state: EditorState, id: string) => {
  const review = reviewState(state);
  const change = review?.changes.find((c) => c.id === id);
  return review && change ? { review, change } : null;
};

/** Undo a change: put the block, or the block's text, back as it was in the base. One undoable step. */
export function rejectChange(id: string): Command {
  return (state, dispatch) => {
    const found = find(state, id);
    if (!found) return false;
    const { review, change } = found;
    dispatch?.(state.tr.replace(change.after.from, change.after.to, review.base.slice(change.before.from, change.before.to)));
    return true;
  };
}

/** Keep a change: take it into the base, so it no longer shows. The document doesn't change. */
export function acceptChange(id: string): Command {
  return (state, dispatch) => {
    const found = find(state, id);
    if (!found) return false;
    const { review, change } = found;
    const base = review.base.replace(change.before.from, change.before.to, state.doc.slice(change.after.from, change.after.to));
    dispatch?.(addEffects(state.tr, setBase.of(base)));
    return true;
  };
}

/** Undo every change, as one undoable step. */
export function rejectAll(): Command {
  return (state, dispatch) => {
    const review = reviewState(state);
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
}

/** Keep every change: the current document becomes the base. */
export function acceptAll(): Command {
  return (state, dispatch) => {
    const review = reviewState(state);
    if (!review?.changes.length) return false;
    dispatch?.(addEffects(state.tr, setBase.of(state.doc)));
    return true;
  };
}

/**
 * Make a change the current one, with the cursor at its start, scrolled into view: the change with
 * that id, or the next (`1`) or previous (`-1`) from the current one or the cursor, wrapping around.
 */
export function selectChange(target: string | -1 | 1): Command {
  return (state, dispatch) => {
    const review = reviewState(state);
    const changes = review?.changes ?? [];
    let change: ReviewChange | undefined;
    if (typeof target === "string") change = changes.find((c) => c.id === target);
    else if (changes.length) {
      const at = changes.findIndex((c) => c.id === review!.current);
      const head = state.selection.head;
      let to = at;
      if (at < 0) {
        // From the cursor: the first change after it, or the last before it.
        to = target > 0 ? changes.findIndex((c) => c.after.from > head) : changes.map((c) => c.after.to < head).lastIndexOf(true);
        if (to < 0) to = target > 0 ? 0 : changes.length - 1;
      } else to = (at + target + changes.length) % changes.length;
      change = changes[to];
    }
    if (!change) return false;
    if (dispatch) {
      const at = Selection.near(state.doc.resolve(change.after.from));
      dispatch(addEffects(state.tr.setSelection(at), setCurrent.of(change.id)).scrollIntoView());
    }
    return true;
  };
}
