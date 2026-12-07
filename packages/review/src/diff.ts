import type { Node } from "prosemirror-model";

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
   * Stable for a block and kind, so UI state can key on it: built from the block's `id` attribute
   * when the documents have one, otherwise from the block's index.
   */
  id: string;
  kind: "inserted" | "deleted" | "changed";
  /** The block in `before`, or the point an inserted block would go there. */
  before: ReviewRange;
  /** The block in `after`, or the point a deleted block was. */
  after: ReviewRange;
  /** For a changed textblock: the words added and removed. Empty otherwise. */
  text: readonly TextChange[];
}

const blockId = (node: Node): string | null => {
  const id = node.attrs.id;
  return typeof id === "string" || typeof id === "number" ? String(id) : null;
};

const children = (node: Node): Node[] => {
  const out: Node[] = [];
  node.forEach((child) => {
    out.push(child);
  });
  return out;
};

/** Past this many insertions and deletions, two runs are taken as replaced outright rather than diffed. */
const MAX_EDITS = 1000;

/**
 * Which items of `a` and `b` are kept, in order: a shortest edit script by `same` (Myers' diff),
 * after trimming the common start and end, so an edit in one block of a long document costs
 * nothing. Returns the kept pairs as `[indexInA, indexInB]`.
 */
function align<T>(a: readonly T[], b: readonly T[], same: (x: T, y: T) => boolean): [number, number][] {
  let start = 0;
  while (start < a.length && start < b.length && same(a[start]!, b[start]!)) start++;
  let endA = a.length;
  let endB = b.length;
  while (endA > start && endB > start && same(a[endA - 1]!, b[endB - 1]!)) endA--, endB--;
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
  const trace: Int32Array[] = [];
  for (let d = 0; d <= Math.min(n + m, MAX_EDITS); d++) {
    trace.push(v.slice(offset - d - 1, offset + d + 2));
    for (let k = -d; k <= d; k += 2) {
      let x = k === -d || (k !== d && v[offset + k - 1]! < v[offset + k + 1]!) ? v[offset + k + 1]! : v[offset + k - 1]! + 1;
      let y = x - k;
      while (x < n && y < m && same(a[x]!, b[y]!)) x++, y++;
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
    const before = trace[d]!;
    const at = (k: number) => before[k + d + 1]!;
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

/** A textblock's content as words, runs of spaces, and inline nodes, each with its offset. */
function tokens(block: Node): { key: string; from: number; to: number }[] {
  const out: { key: string; from: number; to: number }[] = [];
  block.forEach((child, offset) => {
    if (!child.isText) {
      out.push({ key: `\u0000${JSON.stringify(child.toJSON())}`, from: offset, to: offset + child.nodeSize });
      return;
    }
    for (const match of child.text!.matchAll(/\s+|[^\s]+/g)) {
      const from = offset + match.index;
      out.push({ key: match[0], from, to: from + match[0].length });
    }
  });
  return out;
}

/**
 * What is known of a block of the base and a block of the current document, kept per pair of nodes:
 * an edit leaves every block it didn't touch the same node, so the next diff compares and diffs
 * only the blocks it did.
 */
interface Pair {
  equal?: boolean;
  /** The text changes, as positions in each block's content. */
  text?: readonly TextChange[];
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

/** The words added and removed between two textblocks, as document ranges (`a` at `aStart`, `b` at `bStart`). */
function diffText(a: Node, aStart: number, b: Node, bStart: number): TextChange[] {
  const known = pair(a, b);
  known.text ??= diffContent(a, b);
  return known.text.map((change) => ({ kind: change.kind, before: shift(change.before, aStart), after: shift(change.after, bStart) }));
}

/** `diffText` for blocks at 0. */
function diffContent(a: Node, b: Node): TextChange[] {
  const ta = tokens(a);
  const tb = tokens(b);
  const kept = align(ta, tb, (x, y) => x.key === y.key);
  const out: TextChange[] = [];
  let i = 0;
  let j = 0;
  // Positions in each block's content where the next token starts.
  const at = (list: typeof ta, k: number, size: number) => (k < list.length ? list[k]!.from : size);
  for (const [ki, kj] of [...kept, [ta.length, tb.length] as [number, number]]) {
    const beforeAt = at(ta, i, a.content.size);
    const afterAt = at(tb, j, b.content.size);
    const beforeEnd = at(ta, ki, a.content.size);
    const afterEnd = at(tb, kj, b.content.size);
    if (ki > i) out.push({ kind: "deleted", before: { from: beforeAt, to: beforeEnd }, after: { from: afterAt, to: afterAt } });
    if (kj > j) out.push({ kind: "inserted", before: { from: beforeEnd, to: beforeEnd }, after: { from: afterAt, to: afterEnd } });
    i = ki + 1;
    j = kj + 1;
  }
  return out;
}

/** Whether two blocks of one type are one block edited: containers always, textblocks when one is empty or they share a word. */
function alike(x: Node, y: Node): boolean {
  if (x.type !== y.type) return false;
  if (!x.isTextblock || x.content.size === 0 || y.content.size === 0) return true;
  const words = (node: Node) => node.textContent.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const seen = new Set(words(x));
  return words(y).some((word) => seen.has(word));
}

/**
 * The changes from `before` to `after`, block by block (the documents' top-level children), in
 * document order.
 *
 * Blocks with an `id` attribute are matched by it: a block with the same id whose content or
 * attributes differ is `changed`. Blocks without one (a divider `block-ids` skips, say) are matched
 * by a sequence diff over their content, and a removed and an added one in the same place are
 * paired as `changed` when they are of one type and share a word (or one is empty). A block moved
 * elsewhere shows as deleted and inserted.
 * Changed textblocks carry the words added and removed in `text`.
 */
export function diffBlocks(before: Node, after: Node): ReviewChange[] {
  const a = children(before);
  const b = children(after);
  // By id where both blocks have one; by content where neither does; never one with the other.
  const kept = align(a, b, (x, y) => {
    const id = blockId(x);
    return id !== null || blockId(y) !== null ? id === blockId(y) : equal(x, y);
  });

  const out: ReviewChange[] = [];
  let i = 0;
  let j = 0;
  let beforePos = 0;
  let afterPos = 0;
  const name = (kind: ReviewChange["kind"], node: Node, index: string) => `${kind}:${blockId(node) ?? index}`;

  const changed = (x: Node, y: Node) => {
    const beforeRange = { from: beforePos, to: beforePos + x.nodeSize };
    const afterRange = { from: afterPos, to: afterPos + y.nodeSize };
    const text = x.isTextblock && y.isTextblock ? diffText(x, beforePos + 1, y, afterPos + 1) : [];
    out.push({ id: name("changed", y, `${i}:${j}`), kind: "changed", before: beforeRange, after: afterRange, text });
  };
  const deleted = (x: Node) => {
    out.push({
      id: name("deleted", x, `${i}`),
      kind: "deleted",
      before: { from: beforePos, to: beforePos + x.nodeSize },
      after: { from: afterPos, to: afterPos },
      text: [],
    });
  };
  const inserted = (y: Node) => {
    out.push({
      id: name("inserted", y, `${j}`),
      kind: "inserted",
      before: { from: beforePos, to: beforePos },
      after: { from: afterPos, to: afterPos + y.nodeSize },
      text: [],
    });
  };

  for (const [ki, kj] of [...kept, [a.length, b.length] as [number, number]]) {
    // The gap before the next kept pair: pair removed and added blocks of one type, in order.
    while (i < ki || j < kj) {
      const x = i < ki ? a[i]! : null;
      const y = j < kj ? b[j]! : null;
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
    if (ki === a.length) break;
    const x = a[ki]!;
    const y = b[kj]!;
    if (!equal(x, y)) changed(x, y);
    beforePos += x.nodeSize;
    afterPos += y.nodeSize;
    i = ki + 1;
    j = kj + 1;
  }
  return out;
}
