import type { Transaction } from "prosemirror-state";
import { type Mappable, Mapping, ReplaceStep, type Step, StepMap } from "prosemirror-transform";
import { Fragment, type Node } from "prosemirror-model";

// What a transaction changed: its mapping with whole-document replaces narrowed, and the ranges it wrote.

/**
 * A step map from `before` to `after` with one range for each place they differ. Children the two
 * share by identity bound the places, so two changes far apart are two ranges.
 */
function diffMap(before: Node, after: Node): StepMap {
  const ranges: number[] = [];
  diffContent(before.content, after.content, 0, ranges);
  return ranges.length ? new StepMap(ranges) : StepMap.empty;
}

/** Add the ranges where `a` and `b` differ, `a` starting at `pos` in the old document. */
function diffContent(a: Fragment, b: Fragment, pos: number, ranges: number[]) {
  let index = 0;
  for (const [fromA, toA, fromB, toB] of runs(a, b)) {
    for (; index < fromA; index++) pos += a.child(index).nodeSize;
    diffRun(Fragment.from(a.content.slice(fromA, toA)), Fragment.from(b.content.slice(fromB, toB)), pos, ranges);
  }
}

/**
 * The runs of children between those `a` and `b` share, as child indices `[fromA, toA, fromB, toB]`.
 * A shared child is the same object in both, in the same order.
 */
function runs(a: Fragment, b: Fragment): [number, number, number, number][] {
  let start = 0;
  while (start < a.childCount && start < b.childCount && a.child(start) === b.child(start)) start++;
  let endA = a.childCount;
  let endB = b.childCount;
  while (endA > start && endB > start && a.child(endA - 1) === b.child(endB - 1)) endA--, endB--;
  const result: [number, number, number, number][] = [];
  let fromA = start;
  let fromB = start;
  const ends: [number, number] = [endA, endB];
  for (const [i, j] of [...shared(a, b, start, endA, endB), ends]) {
    if (i > fromA || j > fromB) result.push([fromA, i, fromB, j]);
    fromA = i + 1;
    fromB = j + 1;
  }
  return result;
}

/** The pairs of indices of children both have, between `start` and the ends, in order in both. */
function shared(a: Fragment, b: Fragment, start: number, endA: number, endB: number): [number, number][] {
  const inB = new Map<Node, number>();
  for (let j = start; j < endB; j++) inB.set(b.child(j), j);
  const pairs: [number, number][] = [];
  for (let i = start, after = start; i < endA; i++) {
    const j = inB.get(a.child(i));
    if (j === undefined || j < after) continue;
    pairs.push([i, j]);
    after = j + 1;
  }
  return pairs;
}

/** Add the ranges where two runs of children with nothing shared differ, `a` starting at `pos`. */
function diffRun(a: Fragment, b: Fragment, pos: number, ranges: number[]) {
  const nodeA = a.childCount === 1 ? a.firstChild : null;
  const nodeB = b.childCount === 1 ? b.firstChild : null;
  if (nodeA && nodeB && !nodeA.isText && !nodeA.isLeaf && nodeA.sameMarkup(nodeB)) return diffContent(nodeA.content, nodeB.content, pos + 1, ranges);
  const start = a.findDiffStart(b);
  const end = a.findDiffEnd(b);
  if (start == null || !end) return;
  // Where the change repeats what is beside it ("aa" to "aaa"), the two ends overlap the start:
  // move both on by as much, which keeps what the change adds or removes.
  const overlap = Math.max(0, start - Math.min(end.a, end.b));
  ranges.push(pos + start, end.a + overlap - start, end.b + overlap - start);
}

const narrowed = new WeakMap<Transaction, { steps: number; mapping: Mapping }>();

/** @internal `tr.mapping`, with each step that replaces the whole document narrowed to where it differs. */
export function changedMapping(tr: Transaction): Mapping {
  const known = narrowed.get(tr);
  if (known?.steps === tr.steps.length) return known.mapping;
  const whole = (step: Step, i: number) => {
    const before = tr.docs[i];
    return !!before && step instanceof ReplaceStep && step.from === 0 && step.to === before.content.size;
  };
  // Without a whole-document step it is the transaction's own, which knows which steps mirror which (a rebase's).
  const mapping = new Mapping();
  if (!tr.steps.some(whole)) mapping.appendMapping(tr.mapping);
  else
    tr.steps.forEach((step, i) => {
      mapping.appendMap(whole(step, i) ? diffMap(tr.docs[i] ?? tr.doc, tr.docs[i + 1] ?? tr.doc) : step.getMap());
    });
  narrowed.set(tr, { steps: tr.steps.length, mapping });
  return mapping;
}

/**
 * @internal Where `pos` is after `mapping`, or undefined once the content after it is deleted: how a position
 * kept across edits (an open menu's block, an effect's target) follows the node it points at.
 * Pass it as `StateEffect.define`'s `map`.
 */
export function mapPos(pos: number, mapping: Mappable): number | undefined {
  const moved = mapping.mapResult(pos, 1);
  return moved.deletedAfter ? undefined : moved.pos;
}

/** @internal `mapPos` for a position that may be null (nothing open), which stays null. */
export const mapPosOrNull = (pos: number | null, mapping: Mappable): number | null | undefined => (pos === null ? null : mapPos(pos, mapping));

/** Whether a step map moves or replaces anything. */
function maps(map: StepMap): boolean {
  let any = false;
  map.forEach(() => void (any = true));
  return any;
}

/**
 * @internal The ranges of the last document that `transactions` wrote. With `include`, only the transactions
 * it passes write; the rest still move the ranges.
 *
 * What a step wrote is its step map, as prosemirror-changeset reads it. A step that changes content
 * in place has an empty map (a mark, a node's attributes, and the unexported step that inverts a
 * mark over a mark), so what it wrote is where the documents before and after it differ.
 */
export function changedRanges(transactions: readonly Transaction[], include?: (tr: Transaction) => boolean): readonly Range[] {
  // Each `appendTransaction` and plugin asks of the same transactions as they apply: worked out once for them.
  if (include) return rangesOf(transactions, include);
  const [only] = transactions;
  if (only && transactions.length === 1) {
    const known = rangesOfOne.get(only);
    if (known?.steps === only.steps.length) return known.ranges;
    const ranges = rangesOf(transactions);
    rangesOfOne.set(only, { steps: only.steps.length, ranges });
    return ranges;
  }
  let known = rangesOfMany.get(transactions);
  if (!known || transactions.some((tr, i) => known?.steps[i] !== tr.steps.length)) {
    known = { steps: transactions.map((tr) => tr.steps.length), ranges: rangesOf(transactions) };
    rangesOfMany.set(transactions, known);
  }
  return known.ranges;
}

type Range = { readonly from: number; readonly to: number };
const rangesOfOne = new WeakMap<Transaction, { steps: number; ranges: readonly Range[] }>();
const rangesOfMany = new WeakMap<readonly Transaction[], { steps: readonly number[]; ranges: readonly Range[] }>();

function rangesOf(transactions: readonly Transaction[], include?: (tr: Transaction) => boolean): readonly Range[] {
  let ranges: Range[] = [];
  for (const tr of transactions) {
    const writes = !include || include(tr);
    changedMapping(tr).maps.forEach((map, i) => {
      ranges = ranges.map(({ from, to }) => ({ from: map.map(from, -1), to: map.map(to, 1) }));
      if (!writes) return;
      const written = maps(map) ? map : diffMap(tr.docs[i] ?? tr.doc, tr.docs[i + 1] ?? tr.doc);
      written.forEach((_oldFrom, _oldTo, from, to) => {
        ranges.push({ from, to });
      });
    });
  }
  return ranges;
}

/**
 * @internal The nodes `test` picks in `ranges` of `doc` (`changedRanges`) or just beside them, each once: the
 * nodes a change can have made, moved or touched, for a plugin that looks only at those.
 */
export function changedNodes(doc: Node, ranges: readonly { from: number; to: number }[], test: (node: Node) => boolean): { node: Node; pos: number }[] {
  const seen = new Set<number>();
  const found: { node: Node; pos: number }[] = [];
  for (const { from, to } of ranges)
    doc.nodesBetween(Math.max(0, from - 1), Math.min(doc.content.size, to + 1), (node, pos) => {
      if (seen.has(pos) || !test(node)) return;
      seen.add(pos);
      found.push({ node, pos });
    });
  return found;
}
