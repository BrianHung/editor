import { Fragment, type Node, type NodeRange, type NodeType, type ResolvedPos } from "prosemirror-model";
import { type EditorState, NodeSelection, Selection, TextSelection, type Transaction } from "prosemirror-state";
import { StepMap } from "prosemirror-transform";
import { columnWidthOf } from "./schema";
import type { Command } from "@editor-components/core";
import { editorError } from "@editor-components/core/internal";

/** Which side of a block, or of a column, dropped blocks go. */
export type ColumnSide = "left" | "right";

/** The least share of its row a column is dragged down to: 1/24. */
export const MIN_COLUMN_WIDTH = 1 / 24;

/** The schema's column types. */
interface Types {
  list: NodeType;
  column: NodeType;
  paragraph: NodeType | undefined;
}

function types(state: EditorState): Types | null {
  const { column_list: list, column, paragraph } = state.schema.nodes;
  return list && column ? { list, column, paragraph } : null;
}

/** Each column's share of the row, summing to 1: its `width`, or an equal share where it has none. */
export function columnWidthsOf(list: Node): number[] {
  const n = list.childCount;
  const raw: number[] = [];
  list.forEach((col) => {
    raw.push(columnWidthOf(col) ?? 1 / n);
  });
  const sum = raw.reduce((a, b) => a + b, 0) || 1;
  return raw.map((w) => w / sum);
}

/** The depth of the outermost `column_list` around a position, or 0 when it isn't in one. */
export function columnListDepth($pos: ResolvedPos): number {
  for (let d = 1; d <= $pos.depth; d++) if ($pos.node(d).type.name === "column_list") return d;
  return 0;
}

/**
 * Where a row of columns goes for the selection: the position of the empty line it replaces
 * (`replace`), or the position after the block it follows. Inside columns it goes after their row; columns never nest.
 */
function rowPlace(state: EditorState, list: NodeType): { pos: number; replace: boolean } | null {
  const { selection } = state;
  const { $from } = selection;
  const inList = columnListDepth($from);
  if (inList) return { pos: $from.after(inList), replace: false };
  // A block selected whole: $from is before it, in its parent.
  if (selection instanceof NodeSelection && $from.parent.canReplaceWith($from.index() + 1, $from.index() + 1, list))
    return { pos: selection.to, replace: false };
  // Checked where it goes: in an empty line's place, or after the block (a page's title takes nothing before it).
  for (let d = $from.depth; d >= 1; d--) {
    const parent = $from.node(d - 1);
    const index = $from.index(d - 1);
    const node = $from.node(d);
    if (node.isTextblock && !node.content.size && parent.canReplaceWith(index, index + 1, list)) return { pos: $from.before(d), replace: true };
    if (parent.canReplaceWith(index + 1, index + 1, list)) return { pos: $from.after(d), replace: false };
  }
  return null;
}

/**
 * A row of `count` empty columns, in place of an empty line or after the block the cursor is in,
 * with the cursor in the first: the `/` menu's "2 columns".
 */
export const insertColumns =
  (count: number): Command =>
  (state, dispatch) => {
    const t = types(state);
    const paragraph = t?.paragraph;
    if (!t || !paragraph || count < 2) return false;
    const place = rowPlace(state, t.list);
    if (!place) return false;
    if (dispatch) {
      const row = t.list.create(
        null,
        Array.from({ length: count }, () => t.column.create(null, paragraph.create())),
      );
      const { pos, replace } = place;
      const old = replace ? state.doc.nodeAt(pos) : null;
      const tr = old ? state.tr.replaceWith(pos, pos + old.nodeSize, row) : state.tr.insert(pos, row);
      dispatch(tr.setSelection(TextSelection.create(tr.doc, pos + 3)).scrollIntoView());
    }
    return true;
  };

/**
 * The blocks the selection is in, as the first of `count` columns, the others empty: "Turn into
 * 2 columns". Not inside columns.
 */
export const wrapInColumns =
  (count: number): Command =>
  (state, dispatch) => {
    const t = types(state);
    if (!t?.paragraph || count < 2) return false;
    const { $from, $to } = state.selection;
    if (columnListDepth($from) || columnListDepth($to)) return false;
    // The innermost range of whole blocks a row can stand in for, where it is (not only at the
    // start of its parent: a page's title comes before it).
    let range: NodeRange | null = null;
    for (let d = $from.sharedDepth($to.pos); d >= 0 && !range; d--) {
      const at = $from.blockRange($to, (node) => node === $from.node(d));
      if (at?.parent.canReplaceWith(at.startIndex, at.endIndex, t.list)) range = at;
    }
    if (!range) return false;
    const blocks = range.parent.content.cut(range.start - range.$from.start(range.depth), range.end - range.$from.start(range.depth));
    if (!holdsAsColumn(t, blocks)) return false;
    if (dispatch) {
      const columns = [t.column.create(null, blocks)];
      for (let i = 1; i < count; i++) columns.push(t.column.create(null, t.paragraph.create()));
      const tr = state.tr.replaceWith(range.start, range.end, t.list.create(null, columns));
      // The selection, of whatever kind, stays on the same blocks, two levels deeper.
      tr.setSelection(state.selection.map(tr.doc, new StepMap([range.start, 0, 2])));
      dispatch(tr.scrollIntoView());
    }
    return true;
  };

/** The row of columns at `pos`, or by default the innermost the selection is in or selects. */
export function rowAt(state: EditorState, pos?: number): { pos: number; node: Node } | null {
  if (pos !== undefined) {
    const node = state.doc.nodeAt(pos);
    return node?.type.name === "column_list" ? { pos, node } : null;
  }
  const { selection } = state;
  if (selection instanceof NodeSelection && selection.node.type.name === "column_list") return { pos: selection.from, node: selection.node };
  const { $from } = selection;
  for (let d = $from.depth; d > 0; d--) if ($from.node(d).type.name === "column_list") return { pos: $from.before(d), node: $from.node(d) };
  return null;
}

/**
 * Set the shares of the columns of the row at `pos`, the selection's by default, in order; they are
 * scaled to sum to 1. Fails when they are those already, or when one isn't a positive number that
 * scales to at least `MIN_COLUMN_WIDTH`.
 */
export const setColumnWidths =
  (widths: readonly number[], pos?: number): Command =>
  (state, dispatch) => {
    const row = rowAt(state, pos);
    if (!row) return false;
    const { pos: listPos, node: list } = row;
    if (widths.length !== list.childCount || !widths.every((w) => w > 0 && Number.isFinite(w))) return false;
    const sum = widths.reduce((a, b) => a + b, 0);
    const shares = widths.map((width) => round(width / sum));
    if (shares.some((share) => share < round(MIN_COLUMN_WIDTH))) return false;
    if (shares.every((share, i) => columnWidthOf(list.child(i)) === share)) return false;
    if (dispatch) {
      const tr = state.tr;
      let pos = listPos + 1;
      list.forEach((col, _, i) => {
        tr.setNodeAttribute(pos, "width", shares[i]);
        pos += col.nodeSize;
      });
      dispatch(tr);
    }
    return true;
  };

const round = (n: number) => Math.round(n * 1e4) / 1e4;

/**
 * Delete the blocks from `from` to `to`, taking their column too when they were all it held (a
 * column is isolating, so `deleteRange` would leave an empty line in it instead).
 */
export function removeBlocks(tr: Transaction, from: number, to: number): Transaction {
  let a = from;
  let b = to;
  for (let $a = tr.doc.resolve(a), d = $a.depth; d > 0 && $a.start(d) === a && $a.end(d) === b; d--) {
    if ($a.node(d).type.name === "column") return tr.delete($a.before(d), $a.after(d));
    a = $a.before(d);
    b = $a.after(d);
  }
  return tr.deleteRange(from, to);
}

/** Whether blocks can be a column's content: a column takes them, and they hold no row, as columns never nest. */
function holdsAsColumn(t: Types, content: Fragment): boolean {
  let nested = false;
  content.descendants((n) => {
    if (n.type === t.list) nested = true;
    return !nested;
  });
  return !nested && t.column.validContent(content);
}

/** Whether the blocks from `from` to `to` can go beside the block (or column) at `target`. */
function canPlace(state: EditorState, from: number, to: number, target: number): boolean {
  const t = types(state);
  const node = state.doc.nodeAt(target);
  if (!t || !node) return false;
  // Onto itself, or beside a block holding it, which goes when they leave it. A column holding them
  // stays while it holds more: they become a new column beside it.
  if (node.type !== t.column && target < to && target + node.nodeSize > from) return false;
  if (!holdsAsColumn(t, state.doc.slice(from, to).content)) return false;
  if (node.type === t.column) {
    // A column holding only what is dragged: it would go beside itself.
    return !(from === target + 1 && to === target + node.nodeSize - 1);
  }
  // The block becomes a row's column, the row taking its place, which its parent must hold: a code
  // figure holds its code block and caption, never a row.
  const $target = state.doc.resolve(target);
  const index = $target.index();
  return !columnListDepth($target) && t.column.validContent(Fragment.from(node)) && $target.parent.canReplaceWith(index, index + 1, t.list);
}

/** What `columns.placeBeside` moves, and where. */
export interface PlaceBesideOptions {
  /** The start of the blocks to move. */
  from: number;
  /** Their end. */
  to: number;
  /** The block or column they go beside. */
  target: number;
  side: ColumnSide;
}

/**
 * Move the blocks from `from` to `to` beside the block at `target`, on its `side`: the two become
 * a row of columns. When `target` is a column, the blocks become a new column beside it. A column
 * the blocks leave empty goes, and a row left with one column is unwrapped.
 */
export const placeBeside =
  ({ from, to, target, side }: PlaceBesideOptions): Command =>
  (state, dispatch) => {
    const t = types(state);
    if (!t || !canPlace(state, from, to, target)) return false;
    if (dispatch) dispatch(placeBesideTr(state, t, from, to, target, side).scrollIntoView());
    return true;
  };

/** `columns.placeBeside`'s change, which `canPlace` has said can be made. */
function placeBesideTr(state: EditorState, t: Types, from: number, to: number, target: number, side: ColumnSide): Transaction {
  const content = state.doc.slice(from, to).content;
  // Clear the blocks' old place first: their column goes with them if they were all it held. The
  // target lies outside what goes, so it stays.
  const tr = removeBlocks(state.tr, from, to);
  const at = tr.mapping.map(target, 1);
  const node = tr.doc.nodeAt(at);
  if (!node) throw editorError("columns/no-block", `No block at ${at} to place beside`, { kind: RangeError });
  let start: number;
  if (node.type === t.column) {
    const $at = tr.doc.resolve(at);
    const list = $at.parent;
    const n = list.childCount;
    const set = list.children.some((c) => columnWidthOf(c) !== null);
    // The new column takes an equal share; the others give it up in proportion.
    const widths = columnWidthsOf(list).map((w) => round((w * n) / (n + 1)));
    start = side === "left" ? at : at + node.nodeSize;
    tr.insert(start, t.column.create({ width: set ? round(1 / (n + 1)) : null }, content));
    if (set) {
      const $start = tr.doc.resolve(start);
      let pos = $start.start();
      let k = 0;
      $start.parent.forEach((col) => {
        if (pos !== start) tr.setNodeAttribute(pos, "width", widths[k++] ?? null);
        pos += col.nodeSize;
      });
    }
  } else {
    const kept = t.column.create(null, node);
    const added = t.column.create(null, content);
    tr.replaceWith(at, at + node.nodeSize, t.list.create(null, side === "left" ? [added, kept] : [kept, added]));
    start = side === "left" ? at + 1 : at + 1 + kept.nodeSize;
  }
  // Select what was dropped, as a drop does: the block itself when it is one.
  const dropped = tr.doc.nodeAt(start + 1);
  if (content.childCount === 1 && dropped && NodeSelection.isSelectable(dropped)) tr.setSelection(NodeSelection.create(tr.doc, start + 1));
  else tr.setSelection(Selection.near(tr.doc.resolve(start + 1)));
  return tr;
}
