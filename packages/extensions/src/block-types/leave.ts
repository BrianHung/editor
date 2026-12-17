import { Fragment, NodeRange, type ResolvedPos, Slice } from "prosemirror-model";
import { TextSelection, type Transaction } from "prosemirror-state";
import { canJoin, liftTarget, ReplaceAroundStep } from "prosemirror-transform";
import { hasTitle } from "../utils/titled";
import type { Span } from "./selected";

/**
 * Whether blocks lifted to `depth` of `$pos` stop there: at the top, in a column, in an item as its
 * child, or in `into`.
 */
function stops($pos: ResolvedPos, depth: number, into?: string): boolean {
  const node = $pos.node(depth);
  if (depth === 0 || node.type.spec.isolating || hasTitle(node)) return true;
  return !!into && (node.type.name === into || $pos.node(depth - 1).type.name === into);
}

/**
 * Lift `range` out of a quote or callout and on out of the next, one `liftTarget` at a time, until
 * it stops (`stops`). `liftTarget` gives the nearest depth the blocks fit; the loop is how they go
 * further. Returns where the blocks are now.
 */
export function leave(tr: Transaction, range: NodeRange, into?: string): Span {
  let { start, end, depth } = range;
  for (;;) {
    const here = new NodeRange(tr.doc.resolve(start), tr.doc.resolve(end), depth);
    const target = liftTarget(here);
    if (target === null) return { from: start, to: end };
    const steps = tr.steps.length;
    tr.lift(here, target);
    const map = tr.mapping.slice(steps);
    start = map.map(start, 1);
    end = map.map(end, -1);
    depth = target;
    if (stops(tr.doc.resolve(start), depth, into)) return { from: start, to: end };
  }
}

/** Where a title's child starts once the title has left: the position, and the depth of the node holding both. */
export interface Bound {
  pos: number;
  depth: number;
}

/**
 * Lift the selection's blocks out of their wrappers, the last first so earlier positions hold; with
 * `children`, select what came out with them too, so the command after it wraps them along with the
 * blocks. Returns, with `children`, where each item's title ends and each of its children after the
 * first: the places `joinChildren` looks.
 */
export function leaveAll(tr: Transaction, ranges: readonly NodeRange[], into: string | undefined, children: boolean): Bound[] {
  const bounds: { pos: number; steps: number }[] = [];
  for (const range of [...ranges].reverse()) {
    const { from, to } = leave(tr, range, into);
    if (!children || !hasTitle(range.parent)) continue;
    // Read again where the ranges after it have left: what follows it may have gone.
    const $from = tr.doc.resolve(from);
    for (let i = $from.index(), pos = from + $from.parent.child(i).nodeSize; pos < to; pos += $from.parent.child(++i).nodeSize) {
      bounds.push({ pos, steps: tr.steps.length });
    }
  }
  const last = ranges.at(-1);
  if (children && last) {
    const { from, to } = tr.selection;
    tr.setSelection(TextSelection.between(tr.doc.resolve(from), tr.doc.resolve(Math.max(to, tr.mapping.map(last.end, -1)))));
  }
  return bounds
    .map(({ pos, steps }) => tr.mapping.slice(steps).map(pos, -1))
    .sort((a, b) => a - b)
    .map((pos) => ({ pos, depth: tr.doc.resolve(pos).depth }));
}

/**
 * Put each of a title's children back in what the command made of the title. Where a list command
 * made each block it wrapped an item of its own (prosemirror-schema-list's `wrapRangeInList` splits
 * between them), the item joins the one before. Where the command left a child out (a divider,
 * which a text selection can't end in), the child moves in, out of no node but those the command
 * made. `bounds` are `leaveAll`'s, `steps` the steps before the command.
 */
export function joinChildren(tr: Transaction, bounds: readonly Bound[], steps: number) {
  const map = tr.mapping.slice(steps);
  for (const { pos, depth } of [...bounds].reverse()) {
    const $end = tr.doc.resolve(map.map(pos, -1));
    const title = $end.parent;
    if ($end.depth <= depth || $end.pos !== $end.end() || !hasTitle(title)) continue;
    // The innermost node, from the title out to where the child was, with a block after the one it holds.
    let d = $end.depth - 1;
    while (d > depth && $end.after(d + 1) === $end.end(d)) d--;
    const after = $end.after(d + 1);
    const next = tr.doc.nodeAt(after);
    if (!next) continue;
    if (d + 1 === $end.depth && next.type === title.type && canJoin(tr.doc, after)) tr.join(after);
    else if (title.canReplace(title.childCount, title.childCount, Fragment.from(next))) {
      // The nodes from the title out close after `next` rather than before it.
      let closing = Fragment.empty;
      for (let k = $end.depth; k > d; k--) closing = Fragment.from($end.node(k).copy(closing));
      const end = after + next.nodeSize;
      tr.step(new ReplaceAroundStep($end.pos, end, after, end, new Slice(closing, $end.depth - d, 0), 0, true));
    }
  }
}
