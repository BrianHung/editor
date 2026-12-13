import { sequence } from "@editor-components/core";
import { Fragment, type Node, NodeRange, type NodeType, type ResolvedPos, Slice } from "prosemirror-model";
import { type Command, type EditorState, TextSelection, type Transaction } from "prosemirror-state";
import { canJoin, findWrapping, liftTarget, ReplaceAroundStep } from "prosemirror-transform";
import type { EditorView } from "prosemirror-view";
import { holdsItems } from "../utils/list";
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

/** A span of text positions, from the start of one textblock to the end of another. */
interface Span {
  from: number;
  to: number;
}

/** What a selection holds, for `turnInto`. */
interface Selected {
  /** The blocks to lift out of their wrappers. */
  ranges: NodeRange[];
  /** The selected blocks in no wrapper (the document's own, or a column's), from before each to after it. */
  loose: Span[];
  /** The selected blocks not in an `into` already, a span for each run of them; `kept` says whether any is. */
  runs: Span[];
  kept: boolean;
  /** Whether the selected blocks are in more than one box (`boxOf`): more than one column. */
  split: boolean;
}

/**
 * The node `$pos` is in that blocks can't leave: the nearest isolating one (a column), or the
 * document. Blocks in different ones are never wrapped together.
 */
function boxOf($pos: ResolvedPos): Node {
  for (let d = $pos.depth; d > 0; d--) if ($pos.node(d).type.spec.isolating) return $pos.node(d);
  return $pos.node(0);
}

/** Whether `type` is a plain wrapper, toggled with `toggleWrap`: neither a list nor titled. */
function isWrap(type: NodeType): boolean {
  const sample = type.createAndFill();
  return !!sample && !holdsItems(sample) && !titled(sample);
}

/**
 * Whether `$pos` is in an `into` node already, as the command that makes one reads it. A wrapper
 * toggled with `toggleWrap` (a quote, a callout) counts at any depth, as `toggleWrap` lifts out of
 * the nearest one however far up. A list or a titled node (a toggle heading) counts up through the
 * items `$pos` is the title of, but not past an item it is a child of, where it is a level of its
 * own, nor out of its box (`boxOf`), as the list commands read the nearest list. `wrap` says which
 * `into` is (`isWrap`).
 */
function inside($pos: ResolvedPos, into: NodeType, wrap: boolean): boolean {
  for (let d = $pos.depth; d > 0; d--) {
    const node = $pos.node(d);
    if (node.type === into) return true;
    if (!wrap && (node.type.spec.isolating || (titled(node) && $pos.index(d) !== 0))) return false;
  }
  return false;
}

/**
 * The blocks to lift for the selection: a textblock that is a list item's or toggle heading's title
 * brings the whole item, so its children follow it out; one in a quote or callout comes out alone,
 * with the selected blocks next to it. A block further down an item is its child and stays, and so
 * does one in an `into` node already (`inside`). Columns are isolating, so they keep their blocks,
 * and a run of blocks ends at a column's edge.
 */
function selected(doc: Node, from: number, to: number, into?: string): Selected {
  const ranges: NodeRange[] = [];
  const runs: Span[] = [];
  const loose: Span[] = [];
  let kept = false;
  // The box (`boxOf`) of the run being added to, or null when the last block ended it.
  let runBox: Node | null = null;
  let firstBox: Node | null = null;
  let split = false;
  const type = into ? doc.type.schema.nodes[into] : undefined;
  const wrap = !!type && isWrap(type);
  doc.nodesBetween(from, to, (node, pos, parent, index) => {
    if (!node.isTextblock || !parent) return true;
    const $pos = doc.resolve(pos);
    const box = boxOf($pos);
    firstBox ??= box;
    if (box !== firstBox) split = true;
    if (type && inside($pos, type, wrap)) {
      kept = true;
      runBox = null;
      return false;
    }
    const item = titled(parent);
    if (item && index !== 0) return false;
    const run = runs.at(-1);
    if (runBox === box && run) run.to = pos + node.nodeSize - 1;
    else runs.push({ from: pos + 1, to: pos + node.nodeSize - 1 });
    runBox = box;
    if (parent === doc || parent.type.spec.isolating) {
      loose.push({ from: pos, to: pos + node.nodeSize });
      return false;
    }
    const [start, end] = item ? [$pos.start(), $pos.end()] : [pos, pos + node.nodeSize];
    const last = ranges.at(-1);
    // Inside an item already lifted: one of its children.
    if (last && start < last.end) return false;
    // The next block in the same quote joins the blocks lifted with it.
    if (!item && last?.end === start && last.parent === parent) ranges[ranges.length - 1] = new NodeRange(last.$from, doc.resolve(end), last.depth);
    else ranges.push(new NodeRange(doc.resolve(start), doc.resolve(end), $pos.depth));
    return false;
  });
  return { ranges, loose, runs, kept, split };
}

/**
 * Whether blocks lifted to `depth` of `$pos` stop there: at the top, in a column, in an item as its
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
function leave(tr: Transaction, range: NodeRange, into?: string): Span {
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
interface Bound {
  pos: number;
  depth: number;
}

/**
 * Lift the selection's blocks out of their wrappers, the last first so earlier positions hold; with
 * `children`, select what came out with them too, so the command after it wraps them along with the
 * blocks. Returns, with `children`, where each item's title ends and each of its children after the
 * first: the places `joinChildren` looks.
 */
function leaveAll(tr: Transaction, ranges: readonly NodeRange[], into: string | undefined, children: boolean): Bound[] {
  const bounds: { pos: number; steps: number }[] = [];
  for (const range of [...ranges].reverse()) {
    const { from, to } = leave(tr, range, into);
    if (!children || !titled(range.parent)) continue;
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
function joinChildren(tr: Transaction, bounds: readonly Bound[], steps: number) {
  const map = tr.mapping.slice(steps);
  for (const { pos, depth } of [...bounds].reverse()) {
    const $end = tr.doc.resolve(map.map(pos, -1));
    const title = $end.parent;
    if ($end.depth <= depth || $end.pos !== $end.end() || !titled(title)) continue;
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

/** A run of one list's items: the list, by its position, and the items' span in it, `start` to `end`. */
interface ListRun {
  pos: number;
  list: Node;
  start: number;
  end: number;
}

/**
 * The runs of items the ranges select, when `type` is a list of items and every range is an item of
 * a list that can hold them as one of `type`: a bulleted list numbered, or a toggle list bulleted.
 * Null when any isn't, as a toggle heading's title or a flat list's item isn't.
 */
function listRuns(ranges: readonly NodeRange[], type: NodeType): ListRun[] | null {
  if (type.contentMatch.defaultType !== type.schema.nodes.list_item) return null;
  const runs: ListRun[] = [];
  for (const { $from, depth } of ranges) {
    if (depth < 2 || !holdsItems($from.node(depth - 1))) return null;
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
 * Join each two `type` nodes side by side from `from` to `to`, as a list or a quote that blocks went
 * into joins the one beside them. A titled one (a toggle heading) isn't joined: the second's title
 * would become the first's child.
 */
function joinAdjacent(tr: Transaction, type: NodeType, from: number, to: number) {
  const joins: number[] = [];
  tr.doc.nodesBetween(from, to, (node, pos, parent, index) => {
    if (node.type !== type) return true;
    if (titled(node)) return false;
    if (index > 0 && pos > from && parent?.child(index - 1).type === type && canJoin(tr.doc, pos)) joins.push(pos);
    return false;
  });
  for (const pos of joins.reverse()) tr.join(pos);
}

/**
 * Wrap each run's blocks in `type`, in `tr`, where they are once they have left their wrappers: each
 * stretch of siblings on its own, so no block outside the run is taken in, and none is lifted out of
 * a wrapper made for an earlier one, as running `toggleWrap` again would. The last first, so the
 * positions before it hold. False when a stretch can't be wrapped.
 */
function wrapRuns(tr: Transaction, runs: readonly Span[], type: NodeType): boolean {
  for (const run of [...runs].reverse()) {
    const { ranges, loose } = selected(tr.doc, run.from, run.to, type.name);
    const stretches = [...ranges, ...loose].sort((a, b) => ("start" in b ? b.start : b.from) - ("start" in a ? a.start : a.from));
    for (const stretch of stretches) {
      const { from, to } = "start" in stretch ? leave(tr, stretch, type.name) : stretch;
      const range = tr.doc.resolve(from).blockRange(tr.doc.resolve(to));
      const wrapping = range && findWrapping(range, type);
      if (!wrapping) return false;
      tr.wrap(range, wrapping);
    }
  }
  return true;
}

/** The transaction `commands` make run in turn (`sequence`), not dispatched; null when one fails. */
function made(state: EditorState, view: EditorView | undefined, ...commands: Command[]): Transaction | null {
  let tr: Transaction | null = null;
  sequence(...commands)(state, (t) => void (tr = t), view);
  return tr;
}

/** Select `span` of the state the command is given. */
const select =
  ({ from, to }: Span): Command =>
  (state, dispatch) => {
    dispatch?.(state.tr.setSelection(TextSelection.create(state.doc, from, to)));
    return true;
  };

/**
 * Make `command` work from any block, as "Turn into" does: the selected blocks leave a list item,
 * quote, callout or toggle heading, then `command` runs on them where they are. A title's children
 * follow it one level out or, with `children`, go inside what the command makes. When the command
 * doesn't apply there, as Text doesn't to a paragraph, the blocks only leave.
 *
 * With `into` and `children`:
 * - Items all turned into another list (bulleted to numbered, or to a toggle list) stay where they
 *   are, their list changed around them (`changeLists`), so they and their ids are kept.
 * - A selection with blocks in an `into` already and others (a bullet and the paragraph after it,
 *   made bulleted) leaves the first as they are and makes the others `into` beside them, joined to
 *   them unless `into` is a titled one (a toggle heading). A flat list's own command does this. A
 *   quote or callout wraps each stretch directly (`wrapRuns`); a list runs its command on each.
 * - Blocks in different columns are made `into` each in their own column, so the row stays.
 * - Anything else leaves and is wrapped again, and where a list command made each block an item of
 *   its own, `joinChildren` puts the children back in their item. The blocks leave only when the
 *   command can then take them in; when it can't, it fails and nothing changes.
 *
 * Asked without `dispatch`, it answers what the run does. Without `children` the blocks always
 * leave, so that is true, or, for blocks in no wrapper, the command's own answer. With `children`,
 * what it does depends on what the command makes of the blocks once they have left, so it makes the
 * transaction it would dispatch and answers whether that changes the document.
 */
export const turnInto =
  (command: Command, options: TurnIntoOptions = {}): Command =>
  (state, dispatch, view) => {
    const { from, to } = state.selection;
    const blocks = selected(state.doc, from, to, options.into);
    if (!options.children) {
      if (!blocks.ranges.length) return command(state, dispatch, view);
      if (blocks.ranges.some((range) => liftTarget(range) === null)) return false;
      if (!dispatch) return true;
    }
    const tr = turned(state, view, command, options, blocks);
    if (!tr?.docChanged) return false;
    dispatch?.(tr.scrollIntoView());
    return true;
  };

/** The transaction `turnInto` dispatches for `blocks`, the selection's, or null when it can't. */
function turned(
  state: EditorState,
  view: EditorView | undefined,
  command: Command,
  { into, children = false }: TurnIntoOptions,
  blocks: Selected,
): Transaction | null {
  const { from, to } = state.selection;
  const type = children && into ? state.schema.nodes[into] : undefined;
  const { ranges, loose, runs, kept, split } = blocks;
  const lists = type && !loose.length ? listRuns(ranges, type) : null;
  let tr: Transaction | null;
  // Runs apart (blocks already `into` between them, or in different columns) go one at a time.
  if (type && (kept || split) && runs.length && !type.isInGroup("flatList")) {
    if (isWrap(type)) {
      tr = state.tr;
      if (!wrapRuns(tr, runs, type)) return null;
    } else {
      // From the last run, so the runs before it stay where they are.
      const self = turnInto(command, { into, children });
      tr = made(state, view, ...[...runs].reverse().map((run) => sequence(select(run), self)));
    }
    if (tr) joinAdjacent(tr, type, tr.mapping.map(from), tr.mapping.map(to));
  } else if (!ranges.length) {
    // A wrapper over blocks in several columns would take the row in.
    return type && split && isWrap(type) ? null : made(state, view, command);
  } else if (ranges.some((range) => liftTarget(range) === null)) {
    return null;
  } else if (type && lists) {
    tr = state.tr;
    changeLists(tr, lists, type);
  } else {
    let bounds: Bound[] = [];
    let steps = 0;
    const leaving: Command = (state, dispatch) => {
      const tr = state.tr;
      bounds = leaveAll(tr, ranges, into, children);
      steps = tr.steps.length;
      dispatch?.(tr);
      return true;
    };
    // Without `children`, the blocks leave whether or not the command applies.
    tr = made(state, view, leaving, children ? command : (state, dispatch, view) => command(state, dispatch, view) || true);
    if (tr && children) joinChildren(tr, bounds, steps);
  }
  // Back to where the selection was, once the command has wrapped the wider one.
  if (tr && children) tr.setSelection(state.selection.getBookmark().map(tr.mapping).resolve(tr.doc));
  return tr;
}
