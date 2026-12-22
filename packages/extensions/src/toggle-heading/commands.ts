import type { Command } from "@editor-components/core";
import { isInCode } from "@editor-components/core/internal";
import { Fragment, type Node, NodeRange } from "prosemirror-model";
import { type EditorState, NodeSelection, type Transaction } from "prosemirror-state";
import { sharedAttrs } from "../utils/schema";
import { headingAttrsOf } from "../heading/commands";

/** The toggle heading whose heading holds the cursor, if any. */
export function toggleHeadingAt(state: EditorState) {
  const { $from } = state.selection;
  if ($from.depth < 2 || $from.index(-1) !== 0 || $from.parent.type.name !== "heading") return null;
  const node = $from.node(-1);
  return node.type.name === "toggle_heading" ? { pos: $from.before(-1), node, heading: $from.parent } : null;
}

/** Whether the cursor is in a toggle heading's heading (of `level`, when given). */
export const isToggleHeading = (state: EditorState, level?: number) => {
  const at = toggleHeadingAt(state);
  return !!at && (level === undefined || headingAttrsOf(at.heading).level === level);
};

/** Where a toggle heading of `level` would go at `pos` (`wrapInToggleHeading`), or null where it can't. */
function toggleHeadingRange(doc: Node, pos: number, level: number, until = pos) {
  const { heading, toggle_heading: toggle } = doc.type.schema.nodes;
  if (!heading || !toggle) return null;
  const $pos = doc.resolve(pos);
  const block = $pos.parent;
  const parent = $pos.node(-1);
  const index = $pos.index(-1);
  let end = index + 1;
  if (block.type === heading) {
    for (; end < parent.childCount; end++) {
      const next = parent.child(end);
      const title = next.type === toggle ? next.firstChild : next;
      if (title?.type === heading && headingAttrsOf(title).level <= level) break;
    }
  }
  const $to = doc.resolve(until);
  if ($to.depth >= $pos.depth && $to.node($pos.depth - 1) === parent) end = Math.max(end, $to.indexAfter($pos.depth - 1));
  if (!parent.canReplaceWith(index, end, toggle)) return null;
  // The same block, so attributes both types have (a block id) are kept.
  const attrs = { ...sharedAttrs(block, heading), level };
  const blocks = [heading.create(attrs, block.content, block.marks)];
  for (let i = index + 1; i < end; i++) blocks.push(parent.child(i));
  if (!toggle.validContent(Fragment.from(blocks))) return null;
  return { heading, toggle, attrs, block, $pos, to: $pos.posAtIndex(end, -1) };
}

/**
 * Make the textblock at `pos` a heading of `level` inside a toggle heading. A heading takes its
 * section in with it: the blocks after it, up to the next heading of `level` or higher. Blocks up to
 * `until` (the selection's end) go in too.
 */
export function wrapInToggleHeading(tr: Transaction, pos: number, level: number, until = pos): boolean {
  const range = toggleHeadingRange(tr.doc, pos, level, until);
  if (!range) return false;
  const { heading, toggle, attrs, block, $pos, to } = range;
  const from = $pos.before();
  tr.setBlockType(from, from + block.nodeSize, heading, (node) => ({ ...sharedAttrs(node, heading), ...attrs }));
  tr.wrap(new NodeRange(tr.doc.resolve(from), tr.doc.resolve(to), $pos.depth - 1), [{ type: toggle }]);
  return true;
}

/**
 * Make the block at the cursor a toggle heading of `level`, or set the level of the toggle heading
 * it is already in, failing when it is that level. A heading keeps its section inside, and the other
 * blocks the selection covers go inside too.
 */
export const setToggleHeading =
  ({ level }: { level: number }): Command =>
  (state, dispatch) => {
    const at = toggleHeadingAt(state);
    if (at) {
      if (headingAttrsOf(at.heading).level === level) return false;
      dispatch?.(state.tr.setNodeMarkup(at.pos + 1, null, { ...at.heading.attrs, level }));
      return true;
    }
    // A textblock selected whole (by its handle) is turned as a cursor in it would be.
    const whole = state.selection instanceof NodeSelection && state.selection.node.isTextblock;
    const $from = whole ? state.doc.resolve(state.selection.from + 1) : state.selection.$from;
    const until = whole ? state.selection.to - 1 : state.selection.to;
    if (!$from.parent.isTextblock || isInCode($from) || $from.depth < 1) return false;
    if (!toggleHeadingRange(state.doc, $from.pos, level, until)) return false;
    if (dispatch) {
      const tr = state.tr;
      wrapInToggleHeading(tr, $from.pos, level, until);
      dispatch(tr.scrollIntoView());
    }
    return true;
  };
