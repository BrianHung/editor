import type { Node } from "prosemirror-model";
import type { EditorView } from "prosemirror-view";
import type { ColumnSide } from "./commands";

/** Where dragged blocks would go beside another block: what the drop indicator shows. */
export interface ColumnDrop {
  /** The block (or column) they go beside. */
  pos: number;
  side: ColumnSide;
}

/** How far past a block's left edge the pointer goes for a side drop; nearer, it drops above or below. */
const LEFT_EDGE = 40;
/** How far beside the editor a side drop still counts. */
const REACH = 160;

/** The screen box of the node drawn at `pos`. */
function rectAt(view: EditorView, pos: number): DOMRect | null {
  const dom = view.nodeDOM(pos);
  const window = view.dom.ownerDocument.defaultView;
  return window && dom instanceof window.Element ? dom.getBoundingClientRect() : null;
}

/** The position of child `index` of the node at `pos`. */
function childPos(node: Node, pos: number, index: number): number {
  let at = pos + 1;
  for (let i = 0; i < index; i++) at += node.child(i).nodeSize;
  return at;
}

/**
 * Where blocks dropped at a point go beside another: past a block's right edge, or well past its
 * left; in a row, into the gap beside a column, or past the row's ends. The block comes from
 * `posAtCoords`, and at most two blocks are measured.
 */
export function findColumnDrop(view: EditorView, x: number, y: number): ColumnDrop | null {
  const box = view.dom.getBoundingClientRect();
  if (y < box.top || y > box.bottom || x < box.left - REACH || x > box.right + REACH) return null;
  // The margin has no positions: look at the same height inside the editor.
  const hit = view.posAtCoords({ left: Math.min(Math.max(x, box.left + 1), box.right - 1), top: y });
  if (!hit) return null;
  const { doc } = view.state;
  const $at = doc.resolve(hit.inside >= 0 ? hit.inside : hit.pos);
  const block = doc.maybeChild($at.index(0));
  if (!block) return null;
  const pos = $at.posAtIndex($at.index(0), 0);
  if (block.type.name !== "column_list") {
    const rect = rectAt(view, pos);
    if (!rect || y < rect.top || y > rect.bottom) return null;
    return x > rect.right ? { pos, side: "right" } : x < rect.left - LEFT_EDGE ? { pos, side: "left" } : null;
  }

  // In a row: the column at the point, and the one across the gap the point is in, if any.
  const $hit = doc.resolve(hit.pos);
  const index = $hit.depth >= 2 && $hit.before(1) === pos ? $hit.index(1) : hit.pos <= pos + 1 ? 0 : block.childCount - 1;
  const column = childPos(block, pos, index);
  const rect = rectAt(view, column);
  if (!rect || y < rect.top || y > rect.bottom || (x >= rect.left && x <= rect.right)) return null;
  const right = x > rect.right;
  const across = index + (right ? 1 : -1);
  if (across < 0) return x < rect.left - LEFT_EDGE ? { pos: column, side: "left" } : null;
  if (across >= block.childCount) return { pos: column, side: "right" };
  const other = childPos(block, pos, across);
  const otherRect = rectAt(view, other);
  // The gap counts for the column before it.
  if (otherRect && (right ? x < otherRect.left : x > otherRect.right)) return { pos: right ? column : other, side: "right" };
  return null;
}
