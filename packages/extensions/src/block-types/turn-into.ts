import { sequence } from "@editor-components/core";
import { type Node, NodeRange, type NodeType, type ResolvedPos } from "prosemirror-model";
import { type Command, TextSelection, type Transaction } from "prosemirror-state";
import { canJoin, liftTarget } from "prosemirror-transform";
import { sharedAttrs } from "../utils/schema";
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
function rangesOf(doc: Node, from: number, to: number, into?: string): { ranges: NodeRange[]; loose: boolean } {
  const found: NodeRange[] = [];
  let loose = false;
  doc.nodesBetween(from, to, (node, pos, parent, index) => {
    if (!node.isTextblock) return true;
    if (!parent || parent === doc || parent.type.spec.isolating) {
      loose = true;
      return false;
    }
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
  return { ranges: found, loose };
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
 * further. Returns where the blocks are now.
 */
function leave(tr: Transaction, range: NodeRange, into?: string) {
  let { start, end, depth } = range;
  for (;;) {
    const here = new NodeRange(tr.doc.resolve(start), tr.doc.resolve(end), depth);
    const target = liftTarget(here);
    if (target === null) return { start, end };
    const steps = tr.steps.length;
    tr.lift(here, target);
    const map = tr.mapping.slice(steps);
    start = map.map(start, 1);
    end = map.map(end, -1);
    depth = target;
    if (stops(tr.doc.resolve(start), depth, into)) return { start, end };
  }
}

/**
 * Lift the selection's blocks out of their wrappers, the last first so earlier positions hold; with
 * `children`, select what came out with them too, so the command after it wraps them along with the
 * blocks. Returns, with `children`, where each item's title ends and each of its children after the
 * first: the places `joinChildren` looks.
 */
function leaveAll(tr: Transaction, ranges: NodeRange[], into: string | undefined, children: boolean): number[] {
  const bounds: { pos: number; steps: number }[] = [];
  // Each is read again where the ranges after it have left: what follows it may have gone.
  for (const range of [...ranges].reverse()) {
    const { start, end } = leave(tr, range, into);
    if (!children || !titled(range.parent)) continue;
    const $start = tr.doc.resolve(start);
    for (let i = $start.index(), pos = start + $start.parent.child(i).nodeSize; pos < end; pos += $start.parent.child(++i).nodeSize) {
      bounds.push({ pos, steps: tr.steps.length });
    }
  }
  const last = ranges.at(-1);
  if (children && last) {
    const { from, to } = tr.selection;
    tr.setSelection(TextSelection.between(tr.doc.resolve(from), tr.doc.resolve(Math.max(to, tr.mapping.map(last.end, -1)))));
  }
  return bounds.map(({ pos, steps }) => tr.mapping.slice(steps).map(pos, -1)).sort((a, b) => a - b);
}

/**
 * Where a list command made each block it wrapped an item of its own (prosemirror-schema-list's
 * `wrapRangeInList` splits between them), join each of an item's children back into the item it
 * came from, so they go inside it. `bounds` are `leaveAll`'s, `steps` the steps before the command.
 */
function joinChildren(tr: Transaction, bounds: number[], steps: number) {
  const map = tr.mapping.slice(steps);
  // The last first, so the positions before it hold.
  for (const bound of [...bounds].reverse()) {
    const $end = tr.doc.resolve(map.map(bound, -1));
    if ($end.depth && $end.pos === $end.end() && titled($end.parent) && canJoin(tr.doc, $end.after())) tr.join($end.after());
  }
}

/** A run of one list's items: the list, by its position, and the items' span in it, `start` to `end`. */
interface ListRun {
  pos: number;
  list: Node;
  start: number;
  end: number;
}

/**
 * The runs of items the ranges select, when every range is an item of a list that can hold them as
 * a list of `type`: a bulleted list numbered, or a toggle list bulleted. Null when any isn't, as a
 * toggle heading, a quote or an item turned into a quote isn't.
 */
function listRuns(ranges: readonly NodeRange[], type: NodeType): ListRun[] | null {
  const runs: ListRun[] = [];
  for (const { $from, depth, parent } of ranges) {
    // An item's list is its parent, never the document.
    if (depth < 2 || !titled(parent)) return null;
    const pos = $from.before(depth - 1);
    const start = $from.before(depth);
    const end = $from.after(depth);
    const last = runs.at(-1);
    if (last?.pos === pos && last.end === start) last.end = end;
    else runs.push({ pos, list: $from.node(depth - 1), start, end });
  }
  const fits = ({ pos, list, start, end }: ListRun) => list.type !== type && type.validContent(list.content.cut(start - pos - 1, end - pos - 1));
  return runs.every(fits) ? runs : null;
}

/**
 * Make each run's items a list of `type` where they are: the list split around them, and the piece
 * holding them given the type, as `toggleList` changes a whole list's. The items, their children and
 * their block ids stay as they were. The last run first, so the positions before it hold.
 */
function changeLists(tr: Transaction, runs: readonly ListRun[], type: NodeType) {
  for (const { pos, list, start, end } of [...runs].reverse()) {
    const first = start === pos + 1;
    if (end < pos + list.nodeSize - 1) tr.split(end);
    if (!first) tr.split(start);
    tr.setNodeMarkup(first ? pos : start + 1, type, sharedAttrs(list, type));
  }
}

/**
 * Make `command` work from any block, as "Turn into" does: the selected blocks leave a list item,
 * quote, callout or toggle heading, then `command` runs on them where they are. A title's children
 * follow it one level out or, with `children`, go inside what the command makes. When the command
 * doesn't apply there, as Text doesn't to a paragraph, the blocks only leave.
 *
 * When every selected block is an item, items turned into another list with `children` (bulleted
 * to numbered, or to a toggle list) stay where they are, their list changed around them
 * (`changeLists`), so they and their ids are kept.
 * Anything else leaves and is wrapped again, and where a list command made each block an item of
 * its own, `joinChildren` puts the children back in their item.
 *
 * With `children`, the blocks leave only when the command can then take them in; when it can't, it
 * fails and nothing changes.
 *
 * So, asked without `dispatch`, it answers what the run does: whether every block can leave
 * (`liftTarget`, as `lift` asks) and, with `children`, whether the command then applies; for
 * blocks in no wrapper, the command's own answer.
 */
export const turnInto =
  (command: Command, { into, children = false }: TurnIntoOptions = {}): Command =>
  (state, dispatch, view) => {
    const { ranges, loose } = rangesOf(state.doc, state.selection.from, state.selection.to, into);
    // A block in no wrapper is up to the command.
    if (!ranges.length) return command(state, dispatch, view);
    if (ranges.some((range) => liftTarget(range) === null)) return false;
    const type = children && into ? state.schema.nodes[into] : undefined;
    // In place only when every selected block is an item: a block in no wrapper is the command's to wrap.
    const runs = type && !loose ? listRuns(ranges, type) : null;
    if (type && runs) {
      if (dispatch) {
        const tr = state.tr;
        changeLists(tr, runs, type);
        dispatch(tr.scrollIntoView());
      }
      return true;
    }
    // With `children`, the blocks leave only to go into what the command makes: where it can't
    // (a range from inside an item out to the top), nothing happens, dry run and run alike.
    if (children) {
      const tr = state.tr;
      leaveAll(tr, ranges, into, children);
      if (!command(state.apply(tr), undefined, view)) return false;
    }
    if (!dispatch) return true;
    let bounds: number[] = [];
    let steps = 0;
    const leaving: Command = (state, dispatch) => {
      const tr = state.tr;
      bounds = leaveAll(tr, ranges, into, children);
      steps = tr.steps.length;
      dispatch?.(tr);
      return true;
    };
    const original = state.selection.getBookmark();
    return sequence(leaving, (state, dispatch, view) => command(state, dispatch, view) || true)(
      state,
      (tr) => {
        if (!children) return dispatch(tr);
        joinChildren(tr, bounds, steps);
        // Back to where the selection was, once the command has wrapped the wider one.
        dispatch(tr.setSelection(original.map(tr.mapping).resolve(tr.doc)));
      },
      view,
    );
  };
