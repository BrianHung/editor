import type { Fragment, Node } from "prosemirror-model";
import type { Transaction } from "prosemirror-state";
import { AddMarkStep, AddNodeMarkStep, AttrStep, Mapping, RemoveMarkStep, RemoveNodeMarkStep, ReplaceStep, StepMap } from "prosemirror-transform";

/*
 * What a transaction changed: its mapping with a whole-document replace narrowed to where the
 * document differs, and the ranges a group of transactions wrote.
 */

/**
 * Where two documents differ, as a step map from `before` to `after` with one range for each place
 * they differ: empty when they are equal. A binding that rebuilds the document from its own (y-prosemirror)
 * keeps each node it didn't change, the same object, so the children the two share are matched by
 * identity, and only the runs between them are looked into: a run of one node on each side with the
 * same markup by its content, any other by `findDiffStart` and `findDiffEnd` from either end. So two
 * changes far apart are two ranges, and what lies between them stays where it is.
 */
function diffMap(before: Node, after: Node): StepMap {
  const ranges: number[] = [];
  diffContent(before.content, after.content, 0, ranges);
  return ranges.length ? new StepMap(ranges) : StepMap.empty;
}

/** Add the ranges where `a` and `b` differ, `a` starting at `pos` in the old document. */
function diffContent(a: Fragment, b: Fragment, pos: number, ranges: number[]) {
  // The children the two share by identity, in order. Most changes touch one place, so first the
  // children both start and end with, then a lookup for those between.
  let first = 0;
  let offset = 0;
  while (first < a.childCount && first < b.childCount && a.child(first) === b.child(first)) offset += a.child(first++).nodeSize;
  let endA = a.childCount;
  let endB = b.childCount;
  while (endA > first && endB > first && a.child(endA - 1) === b.child(endB - 1)) endA--, endB--;
  const inB = new Map<Node, number>();
  for (let j = first; j < endB; j++) inB.set(b.child(j), j);
  // A run is `a`'s children from `runA` and `b`'s from `j` (at `runB`) up to the next pair they share.
  let runA = offset;
  let runB = offset;
  let i = first;
  let j = first;
  for (let k = first, atA = offset; k <= endA; k++) {
    const match = k < endA ? inB.get(a.child(k)) : endB;
    const size = k < endA ? a.child(k).nodeSize : 0;
    if (match === undefined || match < j) {
      atA += size;
      continue;
    }
    let atB = runB;
    for (let m = j; m < match; m++) atB += b.child(m).nodeSize;
    if (k > i || match > j) diffRun(a.cut(runA, atA), b.cut(runB, atB), pos + runA, ranges);
    atA += size;
    runA = atA;
    runB = atB + size;
    i = k + 1;
    j = match + 1;
  }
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
