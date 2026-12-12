import type { Node, ResolvedPos } from "prosemirror-model";
import { type Command, Selection, TextSelection } from "prosemirror-state";
import { removeBlocks } from "./commands";

type Dir = "up" | "down" | "left" | "right";

/** The depth of the innermost column around a position, or 0. */
function columnDepth($pos: ResolvedPos): number {
  for (let d = $pos.depth; d > 0; d--) if ($pos.node(d).type.name === "column") return d;
  return 0;
}

/**
 * Arrows go through columns in reading order: past the end of a column's last line to the start
 * of the next column, and back before its first line to the end of the one before, rather than
 * out of the row by where the lines sit on screen.
 */
const arrow =
  (dir: Dir): Command =>
  (state, dispatch, view) => {
    const $cursor = state.selection instanceof TextSelection ? state.selection.$cursor : null;
    if (!$cursor) return false;
    const depth = columnDepth($cursor);
    if (!depth) return false;
    const forward = dir === "down" || dir === "right";
    const atEdge = forward ? $cursor.parentOffset === $cursor.parent.content.size : $cursor.parentOffset === 0;
    if (view ? !view.endOfTextblock(dir, state) : !atEdge) return false;
    // Another line in this column, in that direction: the browser goes there itself.
    const line = forward ? $cursor.after() : $cursor.before();
    const next = Selection.findFrom(state.doc.resolve(line), forward ? 1 : -1, true);
    if (next && next.from > $cursor.start(depth) && next.to < $cursor.end(depth)) return false;
    const out = Selection.findFrom(state.doc.resolve(forward ? $cursor.after(depth) : $cursor.before(depth)), forward ? 1 : -1, true);
    if (!out) return false;
    dispatch?.(state.tr.setSelection(out).scrollIntoView());
    return true;
  };

/** Whether `line` is plain text this Backspace joins: a paragraph or a heading. */
const joins = (line: Node) => line.type === line.type.schema.nodes.paragraph || line.type === line.type.schema.nodes.heading;

/**
 * Whether `wrapper` only wraps blocks, as a quote or callout does: not a list, nor a node whose first
 * block is its title (a list item, a toggle heading), which its own Backspace takes apart.
 */
function wraps(wrapper: Node): boolean {
  if (wrapper.type.isInGroup("flatList")) return false;
  const first = wrapper.firstChild;
  const after = first && wrapper.type.contentMatch.matchType(first.type);
  if (!after) return false;
  // Titled: what may follow the first block isn't what may start it.
  for (let i = 0; i < after.edgeCount; i++) if (!wrapper.type.contentMatch.matchType(after.edge(i).type)) return false;
  return true;
}

/**
 * Backspace at the start of a column's first line joins the line to the end of the column before,
 * as it would join two lines on the page. A column it leaves empty goes; a row left with one
 * column gives way to its blocks. Only a paragraph or heading, alone or in quotes and callouts,
 * joins: a list item, a to-do or a toggle heading is its own block's, whose Backspace makes it text
 * where it is, as it does anywhere else.
 */
const backspace: Command = (state, dispatch) => {
  const $cursor = state.selection instanceof TextSelection ? state.selection.$cursor : null;
  if (!$cursor || $cursor.parentOffset > 0) return false;
  const depth = columnDepth($cursor);
  if (!depth || $cursor.index(depth - 1) === 0) return false;
  if (!joins($cursor.parent)) return false;
  for (let d = depth; d < $cursor.depth; d++) if ($cursor.index(d) > 0 || (d > depth && !wraps($cursor.node(d)))) return false;
  // The line goes with each wrapper it is all of. Where that would leave the next one up without
  // the block it must start with (a list item's title, with lines under it), its own Backspace runs.
  let d = $cursor.depth - 1;
  while (d > depth && $cursor.node(d).childCount === 1) d--;
  const wrapper = $cursor.node(d);
  if (d > depth && !wrapper.type.validContent(wrapper.content.cut(wrapper.child(0).nodeSize))) return false;
  const prev = Selection.findFrom(state.doc.resolve($cursor.before(depth)), -1, true);
  const line = $cursor.parent;
  if (!(prev instanceof TextSelection) || !prev.$from.parent.type.compatibleContent(line.type)) return false;
  if (dispatch) {
    const end = prev.from;
    // The line goes first (it is after `end`, so `end` holds), then its words go on the line before.
    const tr = removeBlocks(state.tr, $cursor.before(), $cursor.after());
    tr.insert(end, line.content);
    dispatch(tr.setSelection(TextSelection.create(tr.doc, end)).scrollIntoView());
  }
  return true;
};

/** The arrows in columns, in reading order. */
export const columnKeys: Record<string, Command> = {
  ArrowUp: arrow("up"),
  ArrowLeft: arrow("left"),
  ArrowDown: arrow("down"),
  ArrowRight: arrow("right"),
};

/** Backspace across a column's start, as a handler of core's `deleteBackward`. */
export const columnBackspace: Command = backspace;
