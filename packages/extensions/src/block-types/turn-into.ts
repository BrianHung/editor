import { sequence } from "@editor-components/core";
import { Fragment, type Node, NodeRange } from "prosemirror-model";
import { type Command, type EditorState, TextSelection, type Transaction } from "prosemirror-state";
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

/** prosemirror-transform's `canCut`: whether `node` stays valid with its children from `start` to `end` taken out. */
const canCut = (node: Node, start: number, end: number) =>
  (start === 0 || node.canReplace(start, node.childCount)) && (end === node.childCount || node.canReplace(0, end));

/**
 * The depth `range` leaves its wrappers to, as `liftTarget` finds it, but on past each wrapper that
 * can hold it until `stays` says it stops there; null when it can't leave.
 */
function leaveTarget(range: NodeRange, stays: (depth: number) => boolean): number | null {
  const blocks: Node[] = [];
  for (let i = range.startIndex; i < range.endIndex; i++) blocks.push(range.parent.child(i));
  const content = Fragment.from(blocks);
  let target: number | null = null;
  for (let depth = range.depth, before = 0, after = 0; ; depth--) {
    const node = range.$from.node(depth);
    const index = range.$from.index(depth) + before;
    const end = range.$to.indexAfter(depth) - after;
    if (depth < range.depth && node.canReplace(index, end, content)) {
      target = depth;
      if (stays(depth)) break;
    }
    if (depth === 0 || node.type.spec.isolating || !canCut(node, index, end)) break;
    if (index) before = 1;
    if (end < node.childCount) after = 1;
  }
  return target;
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

/** Where each range of the selection's blocks goes: out of a quote or callout, on out of the next, until it is at the top, in a cell, in an item as its child, or in `into`. */
function liftsOf(state: EditorState, into?: string) {
  return rangesOf(state.doc, state.selection.from, state.selection.to, into).map((range) => {
    const stays = (depth: number) => {
      const node = range.$from.node(depth);
      if (depth === 0 || node.type.spec.isolating || titled(node)) return true;
      return !!into && (node.type.name === into || range.$from.node(depth - 1).type.name === into);
    };
    return { range, target: leaveTarget(range, stays) };
  });
}

/**
 * Lift the selection's blocks out of their wrappers, the last first so earlier positions hold; with
 * `children`, select what came out with them too, so the command after it wraps them along with the
 * blocks.
 */
const leave =
  (lifts: { range: NodeRange; target: number }[], children: boolean): Command =>
  (state, dispatch) => {
    const tr = state.tr;
    for (const { range, target } of [...lifts].reverse()) {
      // Read again where the ranges after it have left: what follows it may have gone.
      tr.lift(new NodeRange(tr.doc.resolve(range.start), tr.doc.resolve(range.end), range.depth), target);
    }
    const last = lifts.at(-1);
    if (children && last) {
      const { from, to } = tr.selection;
      tr.setSelection(TextSelection.between(tr.doc.resolve(from), tr.doc.resolve(Math.max(to, tr.mapping.map(last.range.end, -1)))));
    }
    dispatch?.(tr);
    return true;
  };

/**
 * Make `command` work from any block, as "Turn into" does: the block leaves a list item, quote,
 * callout or toggle heading first, its children following it or, with `children`, going inside.
 */
export const turnInto =
  (command: Command, { into, children = false }: TurnIntoOptions = {}): Command =>
  (state, dispatch, view) => {
    const lifts = liftsOf(state, into);
    // A block in no wrapper is up to the command.
    if (!lifts.length) return command(state, dispatch, view);
    // Blocks that can leave their wrappers can be turned: one that already is the kind (a quote's
    // paragraph, turned into Text) only leaves.
    const ready = lifts.flatMap(({ range, target }) => (target === null ? [] : [{ range, target }]));
    if (ready.length < lifts.length) return false;
    if (!dispatch) return true;
    const original = state.selection.getBookmark();
    // The command is asked of the state the leaving makes, as `sequence` makes it.
    const turned: Command = (left, next) => (command(left, next, view), true);
    // Back to where the selection was, once the command has wrapped the wider one.
    const restore = (tr: Transaction) => dispatch(children ? tr.setSelection(original.map(tr.mapping).resolve(tr.doc)) : tr);
    return sequence(leave(ready, children), turned)(state, restore, view);
  };
