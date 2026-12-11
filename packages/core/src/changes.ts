import { Fragment, type Node } from "prosemirror-model";
import type { Transaction } from "prosemirror-state";
import { AddMarkStep, AddNodeMarkStep, AttrStep, Mapping, RemoveMarkStep, RemoveNodeMarkStep, ReplaceStep, StepMap } from "prosemirror-transform";

/*
 * What a transaction changed: its mapping with a whole-document replace narrowed to where the
 * document differs, and the ranges a group of transactions wrote.
 */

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

/**
 * `tr.mapping`, with each step that replaces the whole document narrowed to where the document
 * changed. A binding that rewrites the document rather than stepping through it (y-prosemirror, on
 * each change another peer makes) replaces it whole, so its own map says everything changed and
 * maps every position to an end of the document. This one moves a position before the change not
 * at all and one after it by what the change added or removed, as a step of that change would:
 * what a plugin maps its decorations or positions through to keep them across such a change. Changes
 * far apart in one replace (a binding that batches keystrokes, or syncs what a peer wrote offline)
 * are each a range of their own, so what lies between them stays put.
 */
export function changedMapping(tr: Transaction): Mapping {
  const known = narrowed.get(tr);
  if (known?.steps === tr.steps.length) return known.mapping;
  const mapping = new Mapping(
    tr.steps.map((step, i) => {
      const before = tr.docs[i];
      const whole = before && step instanceof ReplaceStep && step.from === 0 && step.to === before.content.size;
      return whole ? diffMap(before, tr.docs[i + 1] ?? tr.doc) : step.getMap();
    }),
  );
  narrowed.set(tr, { steps: tr.steps.length, mapping });
  return mapping;
}

/**
 * The ranges of the last transaction's document that a group of transactions wrote: what an
 * `appendTransaction` looks at to normalize only what changed. A node whose attributes or marks
 * changed (`setNodeAttribute`, `addNodeMark`, which move nothing) is written whole, and so is the
 * text a mark was added to or taken from. A step that replaces the whole
 * document writes only where it differs (`changedMapping`). With `include`, only the transactions
 * it passes count as writing; the rest still move the ranges.
 */
export function changedRanges(transactions: readonly Transaction[], include?: (tr: Transaction) => boolean): { from: number; to: number }[] {
  let ranges: { from: number; to: number }[] = [];
  for (const tr of transactions) {
    const writes = !include || include(tr);
    changedMapping(tr).maps.forEach((map, i) => {
      const step = tr.steps[i];
      ranges = ranges.map(({ from, to }) => ({ from: map.map(from, -1), to: map.map(to, 1) }));
      if (!writes) return;
      if (step instanceof AttrStep || step instanceof AddNodeMarkStep || step instanceof RemoveNodeMarkStep) {
        const node = (tr.docs[i + 1] ?? tr.doc).nodeAt(step.pos);
        if (node) ranges.push({ from: step.pos, to: step.pos + node.nodeSize });
      } else if (step instanceof AddMarkStep || step instanceof RemoveMarkStep) ranges.push({ from: step.from, to: step.to });
      else
        map.forEach((_oldFrom, _oldTo, from, to) => {
          ranges.push({ from, to });
        });
    });
  }
  return ranges;
}
