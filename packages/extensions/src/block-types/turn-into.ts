import { sequence } from "@editor-components/core";
import { type Node, NodeRange, type ResolvedPos } from "prosemirror-model";
import { type Command, type EditorState, TextSelection, type Transaction } from "prosemirror-state";
import { liftTarget } from "prosemirror-transform";
import { titled } from "../utils/titled";

/** Options for `turnInto`. */
export interface TurnIntoOptions {
  /**
   * The wrapper the command makes, by node name (`bullet_list`, `blockquote`, `toggle_heading`): a
   * block already in one stays in it, so the command can toggle it or change its level.
   */
  into?: string;
  /**
   * Whether the block's children go with it into what the command makes, as a list or quote takes
   * them in. Without it they follow the block, one level out.
   */
  children?: boolean;
}

/**
 * The blocks to lift for the selection: a textblock that is a list item's or toggle heading's title
 * brings the whole item, so its children follow it out; one in a quote or callout comes out alone,
 * with the selected blocks next to it. A block further down an item is its child and stays, and so
 * does one in an `into` node already. Tables and columns are isolating, so their cells keep their
 * blocks.
 */
function rangesOf(doc: Node, from: number, to: number, into?: string): NodeRange[] {
  const found: NodeRange[] = [];
  doc.nodesBetween(from, to, (node, pos, parent, index) => {
    if (!node.isTextblock) return true;
    if (!parent || parent === doc || parent.type.spec.isolating) return false;
    const $pos = doc.resolve(pos);
    if (into && (parent.type.name === into || $pos.node(-1).type.name === into)) return false;
    const item = titled(parent);
    if (item && index !== 0) return false;
    const [start, end] = item ? [$pos.start(), $pos.end()] : [pos, pos + node.nodeSize];
    const last = found.at(-1);
    // Inside an item already lifted: one of its children.
    if (last && start < last.end) return false;
    // The next block in the same quote joins the blocks lifted with it.
    if (!item && last?.end === start && last.parent === parent) found[found.length - 1] = new NodeRange(last.$from, doc.resolve(end), last.depth);
    else found.push(new NodeRange(doc.resolve(start), doc.resolve(end), $pos.depth));
    return false;
  });
  return found;
}

/**
 * Whether blocks lifted to `depth` of `$pos` stop there: at the top, in a cell, in an item as its
 * child, or in `into`.
 */
function stops($pos: ResolvedPos, depth: number, into?: string): boolean {
  const node = $pos.node(depth);
  if (depth === 0 || node.type.spec.isolating || titled(node)) return true;
  return !!into && (node.type.name === into || $pos.node(depth - 1).type.name === into);
}

/**
 * Lift `range` out of a quote or callout and on out of the next, one `liftTarget` at a time, until
 * it stops (`stops`). `liftTarget` gives the nearest depth the blocks fit; the loop is how they go
 * further.
 */
function leave(tr: Transaction, range: NodeRange, into?: string) {
  let { start, end, depth } = range;
  for (;;) {
    const here = new NodeRange(tr.doc.resolve(start), tr.doc.resolve(end), depth);
    const target = liftTarget(here);
    if (target === null) return;
    const steps = tr.steps.length;
    tr.lift(here, target);
    const map = tr.mapping.slice(steps);
    start = map.map(start, 1);
    end = map.map(end, -1);
    depth = target;
    if (stops(tr.doc.resolve(start), depth, into)) return;
  }
}

/**
 * Lift the selection's blocks out of their wrappers, the last first so earlier positions hold; with
 * `children`, select what came out with them too, so the command after it wraps them along with the
 * blocks.
 */
const leaveAll =
  (ranges: NodeRange[], into: string | undefined, children: boolean): Command =>
  (state, dispatch) => {
    const tr = state.tr;
    // Each is read again where the ranges after it have left: what follows it may have gone.
    for (const range of [...ranges].reverse()) leave(tr, range, into);
    const last = ranges.at(-1);
    if (children && last) {
      const { from, to } = tr.selection;
      tr.setSelection(TextSelection.between(tr.doc.resolve(from), tr.doc.resolve(Math.max(to, tr.mapping.map(last.end, -1)))));
    }
    dispatch?.(tr);
    return true;
  };

/**
 * `command`, or nothing to do when the selection already is what it makes (`is`): for a block type
 * whose command fails on its own kind, so "Turn into Text" on a quote's paragraph only leaves the
 * quote.
 */
export const orAlready =
  (command: Command, is: (state: EditorState) => boolean): Command =>
  (state, dispatch, view) =>
    command(state, dispatch, view) || is(state);

/**
 * Make `command` work from any block, as "Turn into" does: the block leaves a list item, quote,
 * callout or toggle heading first, its children following it or, with `children`, going inside.
 * The command is then asked of the state the leaving made; when it fails, nothing changes.
 *
 * Asked without `dispatch`, it answers whether the blocks can leave and, for a block in no wrapper,
 * the command's own answer. The command can't be asked of the state the leaving makes until the
 * leaving is made, so, as with `sequence`, a command that fails only there answers yes and then
 * doesn't run.
 */
export const turnInto =
  (command: Command, { into, children = false }: TurnIntoOptions = {}): Command =>
  (state, dispatch, view) => {
    const ranges = rangesOf(state.doc, state.selection.from, state.selection.to, into);
    // A block in no wrapper is up to the command.
    if (!ranges.length) return command(state, dispatch, view);
    if (ranges.some((range) => liftTarget(range) === null)) return false;
    if (!dispatch) return true;
    const original = state.selection.getBookmark();
    // Back to where the selection was, once the command has wrapped the wider one.
    const restore = (tr: Transaction) => dispatch(children ? tr.setSelection(original.map(tr.mapping).resolve(tr.doc)) : tr);
    return sequence(leaveAll(ranges, into, children), command)(state, restore, view);
  };
