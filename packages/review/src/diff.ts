import { ChangeSet, simplifyChanges, type TokenEncoder } from "prosemirror-changeset";
import type { Node } from "prosemirror-model";
import { StepMap } from "prosemirror-transform";

/** A span of a document, as positions. Empty where the change has nothing on that side. */
export interface ReviewRange {
  from: number;
  to: number;
}

/** Text added to or removed from a changed textblock. */
export interface TextChange {
  kind: "inserted" | "deleted";
  /** Where it is in `before`: the removed text, or the point the added text goes. */
  before: ReviewRange;
  /** Where it is in `after`: the added text, or the point the removed text was. */
  after: ReviewRange;
}

/** One block added, removed or edited between two documents. */
export interface ReviewChange {
  /**
   * Names the change among the review's others, for `review.accept(id)` and the like. Made from the
   * block's `id` attribute when the documents have one, it stays the same while that block is
   * changed. Otherwise it is made from the block's index: a removed block's in the base, an added
   * block's in the document, a changed block's in both. It holds only while those do: a block before
   * it added to or removed from the base (accepting a change there) renames a removed or changed
   * block's, and one added to or removed from the document (an edit, or rejecting a change there)
   * an added or changed block's. Its old id may then name another change; UI keyed on it is drawn
   * again then.
   */
  id: string;
  kind: "inserted" | "deleted" | "changed";
  /** The block in `before`, or the point an inserted block would go there. */
  before: ReviewRange;
  /** The block in `after`, or the point a deleted block was. */
  after: ReviewRange;
  /** For a changed textblock: the text added and removed, in whole words where a word was partly replaced. Empty otherwise. */
  text: readonly TextChange[];
}

const blockId = (node: Node): string | null => {
  const id = node.attrs.id;
  return typeof id === "string" || typeof id === "number" ? String(id) : null;
};

/** Past this many insertions and deletions, two runs are taken as replaced outright rather than diffed. */
const MAX_EDITS = 1000;

/**
 * Which items of `a` and `b` are kept, in order: a shortest edit script by `same` (Myers' diff),
 * after trimming the common start and end, so an edit in one block of a long document costs
 * nothing. Returns the kept pairs as `[indexInA, indexInB]`.
 */
function align<T>(a: readonly T[], b: readonly T[], same: (x: T, y: T) => boolean): [number, number][] {
  const sameAt = (i: number, j: number) => {
    const x = a[i];
    const y = b[j];
    return x !== undefined && y !== undefined && same(x, y);
  };
  let start = 0;
  while (start < a.length && start < b.length && sameAt(start, start)) start++;
  let endA = a.length;
  let endB = b.length;
  while (endA > start && endB > start && sameAt(endA - 1, endB - 1)) endA--, endB--;
  const pairs: [number, number][] = [];
  for (let k = 0; k < start; k++) pairs.push([k, k]);
  for (const [i, j] of myers(a.slice(start, endA), b.slice(start, endB), same)) pairs.push([start + i, start + j]);
  for (let k = 0; k < a.length - endA; k++) pairs.push([endA + k, endB + k]);
  return pairs;
}

/**
 * Myers' O((n + m) d) diff: the pairs of a longest common subsequence, or none when it takes more
 * than `MAX_EDITS` edits. Each round keeps only the furthest point on its diagonals, so the memory
 * is O(d²).
 */
function myers<T>(a: readonly T[], b: readonly T[], same: (x: T, y: T) => boolean): [number, number][] {
  const n = a.length;
  const m = b.length;
  const offset = n + m + 1;
  // v[offset + k]: how far along `a` the furthest path on diagonal k (x - y) has reached.
  const v = new Int32Array(2 * offset + 1);
  const reached = (k: number) => v[offset + k] ?? 0;
  const sameAt = (x: number, y: number) => {
    const p = a[x];
    const q = b[y];
    return p !== undefined && q !== undefined && same(p, q);
  };
  const trace: Int32Array[] = [];
  for (let d = 0; d <= Math.min(n + m, MAX_EDITS); d++) {
    trace.push(v.slice(offset - d - 1, offset + d + 2));
    for (let k = -d; k <= d; k += 2) {
      let x = k === -d || (k !== d && reached(k - 1) < reached(k + 1)) ? reached(k + 1) : reached(k - 1) + 1;
      let y = x - k;
      while (x < n && y < m && sameAt(x, y)) x++, y++;
      v[offset + k] = x;
      if (x >= n && y >= m) return backtrack(trace, n, m);
    }
  }
  return [];
}

/** Walk the rounds back from the end, collecting the diagonal (kept) steps. */
function backtrack(trace: readonly Int32Array[], n: number, m: number): [number, number][] {
  const pairs: [number, number][] = [];
  let x = n;
  let y = m;
  for (let d = trace.length - 1; d >= 0; d--) {
    const before = trace[d];
    const at = (k: number) => before?.[k + d + 1] ?? 0;
    const k = x - y;
    const prevK = k === -d || (k !== d && at(k - 1) < at(k + 1)) ? k + 1 : k - 1;
    const prevX = at(prevK);
    const prevY = prevX - prevK;
    while (x > prevX && y > prevY) pairs.push([--x, --y]);
    x = prevX;
    y = prevY;
  }
  return pairs.reverse();
}

/** Inline nodes compare by their attributes as well as their type, so a mention of someone else is a change. */
const encoder: TokenEncoder<number | string> = {
  encodeCharacter: (char) => char,
  encodeNodeStart: (node) => (node.isLeaf ? JSON.stringify(node.toJSON()) : node.type.name),
  encodeNodeEnd: (node) => `/${node.type.name}`,
  compareTokens: (a, b) => a === b,
};

/**
 * What is known of a block of the base and a block of the current document, kept per pair of nodes:
 * an edit leaves every block it didn't touch the same node, so the next diff compares and diffs
 * only the blocks it did.
 */
interface Pair {
  equal?: boolean | undefined;
  /** The text changes, as positions in each block's content. */
  text?: readonly TextChange[] | undefined;
}
const pairs = new WeakMap<Node, WeakMap<Node, Pair>>();

function pair(x: Node, y: Node): Pair {
  let ofX = pairs.get(x);
  if (!ofX) pairs.set(x, (ofX = new WeakMap()));
  let known = ofX.get(y);
  if (!known) ofX.set(y, (known = {}));
  return known;
}

const equal = (x: Node, y: Node): boolean => {
  if (x === y) return true;
  const known = pair(x, y);
  known.equal ??= x.eq(y);
  return known.equal;
};

const shift = ({ from, to }: ReviewRange, by: number): ReviewRange => ({ from: from + by, to: to + by });

/** The text added and removed between two textblocks, as document ranges (`a` at `aStart`, `b` at `bStart`). */
function diffText(a: Node, aStart: number, b: Node, bStart: number): TextChange[] {
  const known = pair(a, b);
  known.text ??= diffContent(a, b);
  return known.text.map((change) => ({ kind: change.kind, before: shift(change.before, aStart), after: shift(change.after, bStart) }));
}

/**
 * `diffText` for blocks at 0: prosemirror-changeset's diff of the one replaced by the other, widened
 * to whole words where a word was partly replaced (`simplifyChanges`).
 */
function diffContent(a: Node, b: Node): TextChange[] {
  const replaced = new StepMap([0, a.content.size, b.content.size]);
  const { changes } = ChangeSet.create(a, undefined, encoder).addSteps(b, [replaced], null);
  return simplifyChanges(changes, b).flatMap(({ fromA, toA, fromB, toB }) => {
    const out: TextChange[] = [];
    if (toA > fromA) out.push({ kind: "deleted", before: { from: fromA, to: toA }, after: { from: fromB, to: fromB } });
    if (toB > fromB) out.push({ kind: "inserted", before: { from: toA, to: toA }, after: { from: fromB, to: toB } });
    return out;
  });
}

/** Whether two blocks of one type are one block edited: containers always, textblocks when one is empty or they share a word. */
function alike(x: Node, y: Node): boolean {
  if (x.type !== y.type) return false;
  if (!x.isTextblock || x.content.size === 0 || y.content.size === 0) return true;
  const words = (node: Node) => node.textContent.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const seen = new Set(words(x));
  return words(y).some((word) => seen.has(word));
}

/** A block's change, with the indices its id was made from when the blocks have no `id` attribute. */
export interface IndexedChange extends ReviewChange {
  /** The block's index in `before` and in `after`, when its id was made from them; null when made from the block's `id`. */
  readonly index: readonly [number, number] | null;
}

/** The top-level children of `before` and `after` to compare: `[from, to)` indices in each, and where the first starts. */
export interface BlockRegion {
  a: readonly [number, number];
  b: readonly [number, number];
  /** The position of `before`'s child `a[0]`, and of `after`'s child `b[0]`. */
  aPos: number;
  bPos: number;
}

/** A change's id, made from its block's `id`, or else from its indices. */
export const changeId = (kind: ReviewChange["kind"], id: string | null, [i, j]: readonly [number, number]) =>
  `${kind}:${id ?? (kind === "changed" ? `${i}:${j}` : kind === "deleted" ? `${i}` : `${j}`)}`;

/**
 * The changes between a region of `before`'s blocks and a region of `after`'s, which the caller
 * knows to correspond: everything before them is the same, and so is everything after.
 */
export function diffRegion(before: Node, after: Node, { a: [a0, a1], b: [b0, b1], aPos, bPos }: BlockRegion): IndexedChange[] {
  const a: Node[] = [];
  for (let k = a0; k < a1; k++) a.push(before.child(k));
  const b: Node[] = [];
  for (let k = b0; k < b1; k++) b.push(after.child(k));
  // By id where both blocks have one; by content where neither does; never one with the other.
  const kept = align(a, b, (x, y) => {
    const id = blockId(x);
    return id !== null || blockId(y) !== null ? id === blockId(y) : equal(x, y);
  });

  const out: IndexedChange[] = [];
  let i = 0;
  let j = 0;
  let beforePos = aPos;
  let afterPos = bPos;
  const push = (kind: ReviewChange["kind"], node: Node, change: Omit<ReviewChange, "id" | "kind">) => {
    const id = blockId(node);
    const index: [number, number] = [a0 + i, b0 + j];
    out.push({ id: changeId(kind, id, index), kind, ...change, index: id === null ? index : null });
  };

  const changed = (x: Node, y: Node) => {
    const before = { from: beforePos, to: beforePos + x.nodeSize };
    const after = { from: afterPos, to: afterPos + y.nodeSize };
    push("changed", y, { before, after, text: x.isTextblock && y.isTextblock ? diffText(x, beforePos + 1, y, afterPos + 1) : [] });
  };
  const deleted = (x: Node) =>
    push("deleted", x, { before: { from: beforePos, to: beforePos + x.nodeSize }, after: { from: afterPos, to: afterPos }, text: [] });
  const inserted = (y: Node) =>
    push("inserted", y, { before: { from: beforePos, to: beforePos }, after: { from: afterPos, to: afterPos + y.nodeSize }, text: [] });

  const end: [number, number] = [a.length, b.length];
  for (const [ki, kj] of [...kept, end]) {
    // The gap before the next kept pair: pair removed and added blocks of one type, in order.
    while (i < ki || j < kj) {
      const x = i < ki ? (a[i] ?? null) : null;
      const y = j < kj ? (b[j] ?? null) : null;
      if (x && y && blockId(x) === null && blockId(y) === null && alike(x, y)) {
        changed(x, y);
        beforePos += x.nodeSize;
        afterPos += y.nodeSize;
        i++;
        j++;
        continue;
      }
      if (x) {
        deleted(x);
        beforePos += x.nodeSize;
        i++;
      }
      if (y) {
        inserted(y);
        afterPos += y.nodeSize;
        j++;
      }
    }
    const x = a[ki];
    const y = b[kj];
    if (!x || !y) break;
    if (!equal(x, y)) changed(x, y);
    beforePos += x.nodeSize;
    afterPos += y.nodeSize;
    i = ki + 1;
    j = kj + 1;
  }
  return out;
}

/**
 * The changes from `before` to `after`, block by block in document order, matching blocks by their
 * `id` and the rest by a sequence diff.
 */
export function diffBlocks(before: Node, after: Node): ReviewChange[] {
  return diffRegion(before, after, { a: [0, before.childCount], b: [0, after.childCount], aPos: 0, bPos: 0 }).map(({ index: _, ...change }) => change);
}
