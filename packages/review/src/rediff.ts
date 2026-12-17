import { changedRanges } from "@editor-components/core/internal";
import type { Transaction } from "prosemirror-state";
import { changeId, diffRegion, type IndexedChange, type ReviewChange } from "./diff";
import type { Review } from "./review";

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
export function rediff(prev: Review, tr: Transaction): Rediffed {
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
